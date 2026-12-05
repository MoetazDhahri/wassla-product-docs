/**
 * Copy for virtual card and the assistant with voice (SC-25 to SC-27, SC-35 to SC-37).
 * Merged into `messages.ts`. English is the working source, French is a draft for
 * native review and every darija (ar-TN) string is [CONFIRM] until a native
 * Tunisian speaker reviews it. Keys are prefixed `cards.`.
 */
export const cardsEn = {};

export const cardsFr: Record<keyof typeof cardsEn, string> = {};

/** [CONFIRM] every string below needs native review. */
export const cardsArTN: Record<keyof typeof cardsEn, string> = {};
