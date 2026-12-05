/**
 * Copy for shipping details and the seller side of disputes (SC-17 to SC-19).
 * Merged into `messages.ts`. English is the working source, French is a draft for
 * native review and every darija (ar-TN) string is [CONFIRM] until a native
 * Tunisian speaker reviews it. Keys are prefixed `fulfilment.`.
 */
export const fulfilmentEn = {};

export const fulfilmentFr: Record<keyof typeof fulfilmentEn, string> = {};

/** [CONFIRM] every string below needs native review. */
export const fulfilmentArTN: Record<keyof typeof fulfilmentEn, string> = {};
