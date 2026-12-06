import { describe, expect, it } from 'vitest';
import { signWebhook, verifyWebhook, webhookRetryPlan } from '../../src/index.js';

const secret = 'webhook-secret-0123456789abcdef';
const eventId = 'evt_123';
const body = '{"type":"order.released","id":"o1"}';
const now = new Date('2026-12-05T18:00:00.000Z');

describe('webhook signatures', () => {
  it('signs and verifies a fresh message', () => {
    const header = signWebhook({ secret, eventId, body, timestamp: now });
    expect(header).toMatch(/^t=\d+,v1=[A-Za-z0-9_-]+$/);
    expect(verifyWebhook({ secret, eventId, body, header, now })).toBe(true);
  });

  it('rejects old, tampered and wrong-secret messages', () => {
    const header = signWebhook({ secret, eventId, body, timestamp: now });
    expect(
      verifyWebhook({
        secret,
        eventId,
        body,
        header,
        now: new Date(now.getTime() + 301_000),
      }),
    ).toBe(false);
    expect(verifyWebhook({ secret, eventId, body: `${body} `, header, now })).toBe(false);
    expect(verifyWebhook({ secret: 'wrong-secret', eventId, body, header, now })).toBe(false);
  });

  it('accepts the previous secret during rotation', () => {
    const header = signWebhook({ secret, eventId, body, timestamp: now });
    expect(
      verifyWebhook({
        secret: 'new-secret-0123456789abcdef',
        previousSecrets: [secret],
        eventId,
        body,
        header,
        now,
      }),
    ).toBe(true);
  });

  it('plans exponential retries and stops at the attempt cap', () => {
    const first = webhookRetryPlan(1, now, undefined, () => 0.5);
    expect(first).toMatchObject({ retry: true, nextAttempt: 2, delaySeconds: 30 });
    expect(first.nextAttemptAt).toEqual(new Date(now.getTime() + 30_000));

    expect(webhookRetryPlan(5, now, undefined, () => 0.5)).toEqual({
      retry: false,
      nextAttempt: 6,
      delaySeconds: 0,
      nextAttemptAt: now,
    });
  });
});
