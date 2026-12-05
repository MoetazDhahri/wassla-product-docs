import type { RedactionMatch, RedactionResult, RedactionType } from "./types.ts";

const CARD_CANDIDATE = /\b(?:\d[ -]?){12,18}\d\b/g;
const RIB_CANDIDATE = /\b(?:\d[ -]?){19}\d\b/g;
const OTP_CANDIDATE = /\b\d{6}\b/g;
const EMAIL_CANDIDATE = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/gi;
const PHONE_CANDIDATE = /(?:\+216|00216)[\s.-]?\d{2}[\s.-]?\d{3}[\s.-]?\d{3}\b/g;
const LOCAL_PHONE_CANDIDATE = /\b(?:2|4|5|9)\d{7}\b/g;
const PASSWORD_CANDIDATE =
  /(?:password|mot\s+de\s+passe|كلمة\s+السر)\s*[:=]\s*\S+/gi;

const counts = new Map<RedactionType, number>();

function record(type: RedactionType): void {
  counts.set(type, (counts.get(type) ?? 0) + 1);
}

function luhn(raw: string): boolean {
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 13 || digits.length > 19) return false;

  let sum = 0;
  let double = false;
  for (let index = digits.length - 1; index >= 0; index -= 1) {
    let value = Number(digits[index]);
    if (double) {
      value *= 2;
      if (value > 9) value -= 9;
    }
    sum += value;
    double = !double;
  }
  return sum % 10 === 0;
}

export function redact(input: string): RedactionResult {
  counts.clear();
  let text = input;

  text = text.replace(CARD_CANDIDATE, (match) =>
    luhn(match) ? (record("card"), "[redacted:card]") : match
  );

  text = text.replace(RIB_CANDIDATE, (match) => {
    const digits = match.replace(/\D/g, "");
    if (digits.length !== 20) return match;
    record("rib");
    return "[redacted:rib]";
  });

  text = text.replace(EMAIL_CANDIDATE, () => {
    record("email");
    return "[redacted:email]";
  });

  text = text.replace(PASSWORD_CANDIDATE, () => {
    record("password");
    return "[redacted:password]";
  });

  text = text.replace(PHONE_CANDIDATE, () => {
    record("phone");
    return "[redacted:phone]";
  });

  text = text.replace(LOCAL_PHONE_CANDIDATE, () => {
    record("phone");
    return "[redacted:phone]";
  });

  text = text.replace(OTP_CANDIDATE, () => {
    record("otp");
    return "[redacted:otp]";
  });

  const matches: RedactionMatch[] = [...counts.entries()]
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => a.type.localeCompare(b.type));

  return { text, matches, hadSecrets: matches.length > 0 };
}
