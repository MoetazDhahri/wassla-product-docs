/**
 * Runtime configuration. Secrets currently come from environment variables.
 * TODO(P2): replace `partnerWebhookSecret` with the P2 secret store and rotate it
 * there; this module is the only place the money service reads it.
 */
const SANDBOX_WEBHOOK_SECRET = 'wassla-sandbox-webhook-secret';

export function resolvePartnerWebhookSecret(env: {
  NODE_ENV?: string;
  PARTNER_WEBHOOK_SECRET?: string;
} = process.env): string {
  const secret = env.PARTNER_WEBHOOK_SECRET;
  if (secret !== undefined && secret.trim() !== '') return secret;
  if (env.NODE_ENV === 'production') {
    throw new Error(
      'PARTNER_WEBHOOK_SECRET is required when NODE_ENV=production',
    );
  }
  return SANDBOX_WEBHOOK_SECRET;
}

export const APP_CONFIG = {
  partnerWebhookSecret: resolvePartnerWebhookSecret(),
  webhookToleranceMs: 5 * 60_000,
  /** P1-053 [CONFIRM]: partner approval window and card FX values. */
  cardThreeDsWindowMs:
    integerEnv('CARD_3DS_WINDOW_SECONDS', 300) * 1000,
  cardFxRateMicro: integerEnv('CARD_FX_RATE_MICRO', 3_400_000),
  cardFxFeeBps: integerEnv('CARD_FX_FEE_BPS', 200),
  /** P1-047 [CONFIRM]: how long a release reserve is held before P-11b. */
  reserveHoldDays: integerEnv('RESERVE_HOLD_DAYS', 30),
  /** P1-052: card limits and blocked merchant categories are configuration. */
  cardLimitL2TxnMinor: integerEnv('CARD_LIMIT_L2_TXN_MINOR', 30_000),
  cardLimitL2MonthMinor: integerEnv('CARD_LIMIT_L2_MONTH_MINOR', 100_000),
  cardLimitL3TxnMinor: integerEnv('CARD_LIMIT_L3_TXN_MINOR', 100_000),
  cardLimitL3MonthMinor: integerEnv('CARD_LIMIT_L3_MONTH_MINOR', 500_000),
  cardBlockedCategories: new Set(
    (process.env['CARD_BLOCKED_CATEGORIES'] ?? 'GAMBLING,CRYPTO,ADULT')
      .split(',')
      .map((value) => value.trim().toUpperCase())
      .filter((value) => value !== ''),
  ),
  /** TODO(P2): replace this sandbox Ops token with real authentication. */
  opsToken: process.env['OPS_TOKEN'] ?? 'sandbox-ops-token',
} as const;

function integerEnv(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isSafeInteger(value) && value >= 0 ? value : fallback;
}
