import type { Conversion, WalletEntry } from './wallet-api';

/**
 * Wallet lines the app has already loaded, and conversions it has just made, kept for the
 * session so a receipt opens at once. The contract has no "get one wallet line" and no
 * "get one conversion" operation, so the receipt screen falls back to scanning the history.
 */
const entries = new Map<string, WalletEntry>();
const conversions = new Map<string, Conversion>();

export function rememberEntries(items: readonly WalletEntry[]): void {
  for (const item of items) entries.set(item.id, item);
}

export function recallEntry(id: string): WalletEntry | undefined {
  return entries.get(id);
}

export function rememberConversion(conversion: Conversion): void {
  conversions.set(conversion.id, conversion);
}

export function recallConversion(id: string): Conversion | undefined {
  return conversions.get(id);
}

export function clearReceiptCache(): void {
  entries.clear();
  conversions.clear();
}
