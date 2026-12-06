/** Digits and letters only, upper case. */
export function compactRib(text: string): string {
  return text.replace(/[^0-9a-z]/gi, '').toUpperCase();
}

/**
 * A Tunisian RIB has 20 digits; an IBAN is "TN" plus 22 digits. The exact rule per partner is
 * [CONFIRM], so only length and characters are checked here.
 */
export function isValidRib(text: string): boolean {
  const value = compactRib(text);
  return /^\d{20}$/.test(value) || /^TN\d{22}$/.test(value);
}

/** Groups for reading: "08 006 0123456789012 34" for a RIB, blocks of four for an IBAN. */
export function formatRib(text: string): string {
  const value = compactRib(text);
  if (/^\d{20}$/.test(value)) {
    return `${value.slice(0, 2)} ${value.slice(2, 5)} ${value.slice(5, 18)} ${value.slice(18)}`;
  }
  return value.replace(/(.{4})/g, '$1 ').trim();
}

const PARTICLES = ['ben', 'bent', 'el', 'ep', 'bin'];

function words(name: string): string[] {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9؀-ۿ\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => word !== '' && !PARTICLES.includes(word));
}

/**
 * An early hint, not a decision (BR-KYC-02 and BR-KYC-07 are decided by the server): true when
 * every word of the profile name appears in the account holder name, ignoring accents, order and
 * particles such as "ben".
 */
export function holderLooksLikeProfile(holder: string, profileName: string): boolean {
  const mine = words(profileName);
  if (mine.length === 0) return true;
  const theirs = new Set(words(holder));
  return mine.every((word) => theirs.has(word));
}
