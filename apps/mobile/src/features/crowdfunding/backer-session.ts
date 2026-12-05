const tokens = new Map<string, string>();

/** Keeps a pledge's backer token in memory for this visit only; it is never written to disk or a log. */
export function rememberBackerToken(pledgeId: string, token: string): void {
  tokens.set(pledgeId, token);
}

/** The token from the emailed link wins; otherwise the one saved when the pledge was made. */
export function backerTokenFor(pledgeId: string, fromLink?: string | null): string | null {
  if (fromLink) {
    tokens.set(pledgeId, fromLink);
    return fromLink;
  }
  return tokens.get(pledgeId) ?? null;
}

/** Where a campaign is shared. Contract gap: `Campaign` has no `share_url` yet (links do). */
export function campaignShareUrl(campaignId: string): string {
  const configured = process.env['EXPO_PUBLIC_WEB_URL'];
  const origin =
    configured ??
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://wassla.example');
  return `${origin.replace(/\/$/, '')}/c/${campaignId}`;
}
