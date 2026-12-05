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
} as const;
