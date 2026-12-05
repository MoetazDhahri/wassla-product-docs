/**
 * Copy for wallet, withdraw, top up, receipts and payout settings (SC-20 to SC-24, SC-46).
 * Merged into `messages.ts`. English is the working source, French is a draft for
 * native review and every darija (ar-TN) string is [CONFIRM] until a native
 * Tunisian speaker reviews it. Keys are prefixed `wallet.`.
 */
export const walletEn = {};

export const walletFr: Record<keyof typeof walletEn, string> = {};

/** [CONFIRM] every string below needs native review. */
export const walletArTN: Record<keyof typeof walletEn, string> = {};
