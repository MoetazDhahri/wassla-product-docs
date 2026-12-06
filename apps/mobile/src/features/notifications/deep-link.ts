/** The only link the inbox emits today: `wassla://orders/<id>`. */
export function notificationPath(deepLink: string | null): string | null {
  if (!deepLink) return null;
  const match = /^wassla:\/\/orders\/([^/?#]+)$/.exec(deepLink.trim());
  return match ? `/orders/${match[1]}` : null;
}
