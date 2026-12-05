import type { Lang } from '@wassla/ui';

const tokens = new Map<string, string>();

/** Keeps an order's buyer token in memory for this visit only; it is never written to disk or a log. */
export function rememberBuyerToken(orderId: string, token: string): void {
  tokens.set(orderId, token);
}

/** The token from the emailed link wins; otherwise the one saved when the order was placed. */
export function buyerTokenFor(orderId: string, fromLink?: string | null): string | null {
  if (fromLink) {
    tokens.set(orderId, fromLink);
    return fromLink;
  }
  return tokens.get(orderId) ?? null;
}

/**
 * The first supported language in the browser's list (Arabic, French, English),
 * else the fallback. German or Italian buyers therefore see English
 * (04-screen-catalog and 08-buyer-checkout, A4).
 */
export function pickLanguage(candidates: readonly string[], fallback: Lang = 'en'): Lang {
  for (const candidate of candidates) {
    const primary = candidate.toLowerCase().split('-')[0];
    if (primary === 'ar') return 'ar-TN';
    if (primary === 'fr') return 'fr';
    if (primary === 'en') return 'en';
  }
  return fallback;
}

export function browserLanguages(): readonly string[] {
  const nav = (globalThis as { navigator?: { languages?: readonly string[]; language?: string } })
    .navigator;
  if (nav?.languages && nav.languages.length > 0) return nav.languages;
  return nav?.language ? [nav.language] : [];
}
