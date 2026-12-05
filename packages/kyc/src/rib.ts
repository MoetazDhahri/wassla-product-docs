export const RIB_MATCH_THRESHOLD = 0.9;
export const RIB_REVIEW_THRESHOLD = 0.75;

export type RibOwnershipDecision = 'MATCH' | 'REVIEW' | 'REJECT';
export type RibOwnershipReason =
  'rib_name_matches' | 'rib_name_review_required' | 'rib_name_mismatch';

export interface RibOwnershipCheck {
  readonly decision: RibOwnershipDecision;
  readonly reasonCode: RibOwnershipReason;
  readonly score: number;
  readonly verifiedNameNormalized: string;
  readonly holderNameNormalized: string;
}

const PARTICLES = new Set([
  'ben',
  'bent',
  'bin',
  'el',
  'ep',
  'ould',
  'bou',
  'de',
  'da',
  'al',
  'bn',
  'bnt',
]);

const ARABIC_TO_LATIN: Readonly<Record<string, string>> = {
  ا: 'a',
  أ: 'a',
  إ: 'i',
  آ: 'a',
  ب: 'b',
  ت: 't',
  ث: 'th',
  ج: 'j',
  ح: 'h',
  خ: 'kh',
  د: 'd',
  ذ: 'dh',
  ر: 'r',
  ز: 'z',
  س: 's',
  ش: 'ch',
  ص: 's',
  ض: 'd',
  ط: 't',
  ظ: 'dh',
  ع: 'a',
  غ: 'gh',
  ف: 'f',
  ق: 'q',
  ك: 'k',
  ل: 'l',
  م: 'm',
  ن: 'n',
  ه: 'h',
  و: 'w',
  ي: 'y',
  ى: 'a',
  ة: 'a',
  ء: '',
  ئ: '',
  ؤ: 'w',
};

/**
 * BR-KYC-07: lower case, strip accents and punctuation, transliterate Arabic
 * letters, ignore word order and particles (`ben`, `el`, ...).
 */
export function normalizePersonName(name: string): string {
  const latin = name
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[\u0621-\u064A]/g, (character) => ARABIC_TO_LATIN[character] ?? character)
    .toLowerCase()
    .replace(/[^\p{Letter}\s]/gu, ' ');

  return latin
    .split(/\s+/)
    .filter((token) => token.length > 0 && !PARTICLES.has(token))
    .sort()
    .join(' ');
}

function levenshtein(left: string, right: string): number {
  if (left === right) return 0;
  if (left.length === 0) return right.length;
  if (right.length === 0) return left.length;

  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let row = 1; row <= left.length; row += 1) {
    const current = [row];
    for (let column = 1; column <= right.length; column += 1) {
      const substitution =
        (previous[column - 1] ?? 0) + (left[row - 1] === right[column - 1] ? 0 : 1);
      const insertion = (current[column - 1] ?? 0) + 1;
      const deletion = (previous[column] ?? 0) + 1;
      current[column] = Math.min(substitution, insertion, deletion);
    }
    previous = current;
  }
  return previous[right.length] ?? 0;
}

/** 0..1 similarity on the normalized names. */
export function nameSimilarity(left: string, right: string): number {
  const a = normalizePersonName(left);
  const b = normalizePersonName(right);
  if (!a || !b) return 0;
  if (a === b) return 1;
  const distance = levenshtein(a, b);
  return Math.max(0, 1 - distance / Math.max(a.length, b.length));
}

/**
 * BR-KYC-02 / BR-KYC-07: the RIB holder must match the verified identity.
 * At or above 0.90 matches; 0.75 to below 0.90 goes to a human; below 0.75 is
 * rejected and the seller is asked for a document in their own name.
 */
export function checkRibOwnership(input: {
  verifiedName: string;
  ribHolderName: string;
}): RibOwnershipCheck {
  const score = nameSimilarity(input.verifiedName, input.ribHolderName);
  const decision: RibOwnershipDecision =
    score >= RIB_MATCH_THRESHOLD ? 'MATCH' : score >= RIB_REVIEW_THRESHOLD ? 'REVIEW' : 'REJECT';

  return {
    decision,
    reasonCode:
      decision === 'MATCH'
        ? 'rib_name_matches'
        : decision === 'REVIEW'
          ? 'rib_name_review_required'
          : 'rib_name_mismatch',
    score: Math.round(score * 1_000) / 1_000,
    verifiedNameNormalized: normalizePersonName(input.verifiedName),
    holderNameNormalized: normalizePersonName(input.ribHolderName),
  };
}
