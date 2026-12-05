const REDACTED = '[redacted]';

/**
 * Keys whose values must never reach a log or an error report. Key matching is
 * normalised so `phone_number`, `phoneNumber` and `phone-number` behave alike.
 * Free-text values are also scanned for the obvious identifiers below.
 */
const SENSITIVE_KEYS = new Set([
  'accesstoken',
  'address',
  'apikey',
  'authorization',
  'buyercontact',
  'buyeremail',
  'buyername',
  'cardnumber',
  'codeotp',
  'cookie',
  'cvc',
  'cvv',
  'displayname',
  'documentnumber',
  'email',
  'firstname',
  'fullname',
  'holdername',
  'iban',
  'idnumber',
  'lastname',
  'name',
  'onetimecode',
  'otp',
  'otpcode',
  'pan',
  'passportnumber',
  'password',
  'passwd',
  'phone',
  'phonenumber',
  'postalcode',
  'refreshtoken',
  'rib',
  'secret',
  'sellername',
  'setcookie',
  'street',
  'token',
]);

const SENSITIVE_SUFFIXES = ['apikey', 'password', 'phonenumber', 'secret', 'token'];

function normaliseKey(key: string): string {
  return key.toLowerCase().replace(/[\s_-]/g, '');
}

export function isSensitiveKey(key: string): boolean {
  const normalised = normaliseKey(key);
  return (
    SENSITIVE_KEYS.has(normalised) ||
    SENSITIVE_SUFFIXES.some((suffix) => normalised.endsWith(suffix))
  );
}

const textPatterns: ReadonlyArray<RegExp> = [
  // Bearer tokens and basic auth values.
  /\b(?:Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi,
  // Email addresses.
  /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,
  // International phone numbers, including the Tunisian +216 form.
  /\+\d[\d\s().-]{7,}\d/g,
  // Card-like and document-like digit runs. Over-redaction is intentional.
  /\b(?:\d[ -]?){13,19}\b/g,
  // Eight or more consecutive digits (document numbers, RIBs, long IDs).
  /\b\d{8,}\b/g,
];

/** Redact identifiers from any free-text message. */
export function redactText(value: string): string {
  return textPatterns.reduce((text, pattern) => text.replace(pattern, REDACTED), value);
}

/**
 * Recursively redact a log/report context. Errors are reduced to a safe name and
 * a redacted message; stacks are dropped from application logs.
 */
export function sanitize(value: unknown, depth = 0): unknown {
  if (depth > 8) return '[depth-limit]';
  if (value === null || value === undefined) return value;

  if (typeof value === 'string') return redactText(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'symbol') return value.toString();
  if (typeof value === 'function') return '[function]';

  if (value instanceof Date) return value.toISOString();
  if (value instanceof Error) {
    return {
      name: value.name,
      message: redactText(value.message),
    };
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitize(item, depth + 1));
  }

  if (typeof value === 'object') {
    const source = value as Record<string, unknown>;
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(source)) {
      result[key] = isSensitiveKey(key) ? REDACTED : sanitize(entry, depth + 1);
    }
    return result;
  }

  return '[unknown]';
}

export function sanitizeRecord(value: Record<string, unknown>): Record<string, unknown> {
  const result = sanitize(value);
  return typeof result === 'object' && result !== null ? (result as Record<string, unknown>) : {};
}

export { REDACTED };
