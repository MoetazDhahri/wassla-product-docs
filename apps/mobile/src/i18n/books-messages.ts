/**
 * Copy for books, entries, inventory, customers and collections (SC-28 to SC-34).
 * Merged into `messages.ts`. English is the working source, French is a draft for
 * native review and every darija (ar-TN) string is [CONFIRM] until a native
 * Tunisian speaker reviews it. Keys are prefixed `books.`.
 */
export const booksEn = {};

export const booksFr: Record<keyof typeof booksEn, string> = {};

/** [CONFIRM] every string below needs native review. */
export const booksArTN: Record<keyof typeof booksEn, string> = {};
