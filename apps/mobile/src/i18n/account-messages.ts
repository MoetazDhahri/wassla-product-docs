/**
 * Copy for notifications, security and devices, help, about (SC-43, SC-47 to SC-49).
 * Merged into `messages.ts`. English is the working source, French is a draft for
 * native review and every darija (ar-TN) string is [CONFIRM] until a native
 * Tunisian speaker reviews it. Keys are prefixed `account.`.
 */
export const accountEn = {};

export const accountFr: Record<keyof typeof accountEn, string> = {};

/** [CONFIRM] every string below needs native review. */
export const accountArTN: Record<keyof typeof accountEn, string> = {};
