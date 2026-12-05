/**
 * Turns what a seller types into the E.164 number the contract requires
 * (`^\+[1-9][0-9]{7,14}$`). A bare 8-digit Tunisian number gets +216.
 */
export type PhoneResult = { ok: true; e164: string } | { ok: false };

const E164 = /^\+[1-9][0-9]{7,14}$/;

/** Maps Arabic-Indic digits to Western so pasted numbers still work. */
function toWesternDigits(text: string): string {
  return text
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

export function normalizePhone(input: string): PhoneResult {
  const compact = toWesternDigits(input).replace(/[\s().-]/g, '');
  if (compact === '') return { ok: false };

  let candidate: string;
  if (compact.startsWith('+')) {
    candidate = compact;
  } else if (compact.startsWith('00')) {
    candidate = `+${compact.slice(2)}`;
  } else if (/^[0-9]{8}$/.test(compact)) {
    candidate = `+216${compact}`;
  } else {
    return { ok: false };
  }

  return E164.test(candidate) ? { ok: true, e164: candidate } : { ok: false };
}

/** A code is exactly six digits (`OtpVerify.code`). */
export function normalizeCode(input: string): string | null {
  const digits = toWesternDigits(input).replace(/\s/g, '');
  return /^[0-9]{6}$/.test(digits) ? digits : null;
}
