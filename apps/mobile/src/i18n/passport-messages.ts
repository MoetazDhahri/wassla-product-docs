/**
 * Copy for passport, scores and partner consents (SC-38 to SC-42).
 * Merged into `messages.ts`. English is the working source, French is a draft for
 * native review and every darija (ar-TN) string is [CONFIRM] until a native
 * Tunisian speaker reviews it. Keys are prefixed `passport.`.
 */
export const passportEn = {};

export const passportFr: Record<keyof typeof passportEn, string> = {};

/** [CONFIRM] every string below needs native review. */
export const passportArTN: Record<keyof typeof passportEn, string> = {};
