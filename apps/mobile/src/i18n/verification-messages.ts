/**
 * Copy for profile basics, verification hub, ID and selfie capture, bank account, upgrade proof, business profile (SC-04 to SC-09, SC-45).
 * Merged into `messages.ts`. English is the working source, French is a draft for
 * native review and every darija (ar-TN) string is [CONFIRM] until a native
 * Tunisian speaker reviews it. Keys are prefixed `verification.`.
 */
export const verificationEn = {};

export const verificationFr: Record<keyof typeof verificationEn, string> = {};

/** [CONFIRM] every string below needs native review. */
export const verificationArTN: Record<keyof typeof verificationEn, string> = {};
