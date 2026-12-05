import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolvePartnerWebhookSecret } from './config.js';

test('production refuses to start without a webhook secret', () => {
  assert.throws(
    () => resolvePartnerWebhookSecret({ NODE_ENV: 'production' }),
    /PARTNER_WEBHOOK_SECRET is required/,
  );
  assert.throws(
    () =>
      resolvePartnerWebhookSecret({
        NODE_ENV: 'production',
        PARTNER_WEBHOOK_SECRET: '   ',
      }),
    /PARTNER_WEBHOOK_SECRET is required/,
  );
});

test('production uses the configured secret', () => {
  assert.equal(
    resolvePartnerWebhookSecret({
      NODE_ENV: 'production',
      PARTNER_WEBHOOK_SECRET: 'real-secret',
    }),
    'real-secret',
  );
});

test('sandbox and tests keep a non-production default', () => {
  assert.equal(
    resolvePartnerWebhookSecret({ NODE_ENV: 'development' }),
    'wassla-sandbox-webhook-secret',
  );
  assert.equal(
    resolvePartnerWebhookSecret({ NODE_ENV: 'test' }),
    'wassla-sandbox-webhook-secret',
  );
  assert.equal(
    resolvePartnerWebhookSecret({
      NODE_ENV: 'test',
      PARTNER_WEBHOOK_SECRET: 'test-secret',
    }),
    'test-secret',
  );
});
