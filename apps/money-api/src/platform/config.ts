/**
 * Runtime configuration. Secrets currently come from environment variables.
 * TODO(P2): replace `partnerWebhookSecret` with the P2 secret store and rotate it
 * there; this module is the only place the money service reads it.
 */
export const APP_CONFIG = {
  partnerWebhookSecret:
    process.env['PARTNER_WEBHOOK_SECRET'] ??
    'wassla-sandbox-webhook-secret',
  webhookToleranceMs: 5 * 60_000,
  /** P1-053 [CONFIRM]: partner approval window and card FX values. */
  cardThreeDsWindowMs:
    integerEnv('CARD_3DS_WINDOW_SECONDS', 300) * 1000,
  cardFxRateMicro: integerEnv('CARD_FX_RATE_MICRO', 3_400_000),
  cardFxFeeBps: integerEnv('CARD_FX_FEE_BPS', 200),
} as const;

function integerEnv(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isSafeInteger(value) && value >= 0 ? value : fallback;
}
