import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  DEFAULT_CRITICAL_FALLBACK,
  DEFAULT_RETRY_POLICY,
  NotificationDispatcher,
  SANDBOX_SECRET_NAMES,
  buildNotifications,
  createSandboxSender,
  createTemplateRegistry,
  staticSecretStore,
} from '../src/index.ts';
import type { ChannelSender, NotificationRecord, SandboxBehaviour } from '../src/index.ts';

const now = new Date('2026-01-10T09:00:00Z');
const registry = createTemplateRegistry();

const secrets = staticSecretStore({
  [SANDBOX_SECRET_NAMES.push]: 'push-key',
  [SANDBOX_SECRET_NAMES.sms]: 'sms-key',
  [SANDBOX_SECRET_NAMES.whatsapp]: 'whatsapp-key',
  [SANDBOX_SECRET_NAMES.email]: 'email-key',
});

/** A sender that walks a script of behaviours, then delivers. */
function scriptedSender(
  channel: keyof typeof SANDBOX_SECRET_NAMES,
  behaviours: SandboxBehaviour[],
  store = secrets,
): ChannelSender {
  const queue = [...behaviours];
  return createSandboxSender({
    channel,
    secretName: SANDBOX_SECRET_NAMES[channel],
    secrets: store,
    nextBehaviour: () => queue.shift() ?? 'delivered',
  });
}

function recordFor(
  channel: 'push' | 'sms' | 'whatsapp' | 'email',
  eventId = 'evt-1',
): NotificationRecord {
  const records = buildNotifications({
    registry,
    templateKey: 'order.held.seller',
    eventId,
    data: { buyerFirstName: 'Sami', product: 'Huile 5L', amount: '€80.00', shipByDate: '17/01' },
    preferences: { locale: 'fr' },
    now,
  });
  const found = records.find((record) => record.channel === channel);
  if (!found) throw new Error(`no ${channel} record`);
  return found;
}

function sleepRecorder(): { sleep: (ms: number) => Promise<void>; delays: number[] } {
  const delays: number[] = [];
  return {
    delays,
    sleep: async (ms: number) => {
      delays.push(ms);
    },
  };
}

test('a failed push is retried, then falls back to SMS for a critical message', async () => {
  const { sleep, delays } = sleepRecorder();
  const dispatcher = new NotificationDispatcher({
    senders: {
      push: scriptedSender('push', ['failed', 'failed', 'failed']),
      sms: scriptedSender('sms', []),
    },
    now: () => now,
    retry: DEFAULT_RETRY_POLICY,
    sleep,
  });

  const outcome = await dispatcher.dispatch(recordFor('push'), { recipientRef: 'seller-1' });

  assert.equal(outcome.fallbackUsed, 'sms');
  assert.equal(outcome.attempt?.channel, 'sms');
  assert.equal(outcome.attempt?.status, 'delivered');
  assert.deepEqual(
    outcome.attempts.map((attempt) => `${attempt.channel}:${attempt.status}`),
    ['push:failed', 'push:failed', 'push:failed', 'sms:delivered'],
  );
  // Backoff is base × factor^index: 500 then 1,000. The fallback is immediate.
  assert.deepEqual(delays, [500, 1_000]);
});

test('a push that succeeds on the second attempt does not fall back', async () => {
  const { sleep } = sleepRecorder();
  const dispatcher = new NotificationDispatcher({
    senders: {
      push: scriptedSender('push', ['failed']),
      sms: scriptedSender('sms', []),
    },
    now: () => now,
    retry: DEFAULT_RETRY_POLICY,
    sleep,
  });

  const outcome = await dispatcher.dispatch(recordFor('push'), { recipientRef: 'seller-1' });

  assert.equal(outcome.fallbackUsed, undefined);
  assert.deepEqual(
    outcome.attempts.map((attempt) => `${attempt.channel}:${attempt.status}`),
    ['push:failed', 'push:delivered'],
  );
});

test('an unknown status is neither retried nor replaced (it may already be delivered)', async () => {
  const { sleep, delays } = sleepRecorder();
  const dispatcher = new NotificationDispatcher({
    senders: {
      push: scriptedSender('push', ['unknown']),
      sms: scriptedSender('sms', []),
    },
    now: () => now,
    retry: DEFAULT_RETRY_POLICY,
    sleep,
  });

  const outcome = await dispatcher.dispatch(recordFor('push'), { recipientRef: 'seller-1' });

  assert.equal(outcome.attempt?.status, 'unknown');
  assert.equal(outcome.fallbackUsed, undefined);
  assert.equal(outcome.attempts.length, 1);
  assert.deepEqual(delays, []);
});

test('a non-critical message is retried but never falls back', async () => {
  const { sleep } = sleepRecorder();
  const dispatcher = new NotificationDispatcher({
    senders: {
      email: scriptedSender('email', ['failed', 'failed', 'failed']),
      sms: scriptedSender('sms', []),
    },
    now: () => now,
    retry: DEFAULT_RETRY_POLICY,
    sleep,
  });

  // order.released.buyer is informational and email-only.
  const records = buildNotifications({
    registry,
    templateKey: 'order.released.buyer',
    eventId: 'evt-2',
    data: { orderRef: 'WS-1' },
    preferences: { locale: 'fr' },
    now,
  });
  const record = records[0] as NotificationRecord;

  const outcome = await dispatcher.dispatch(record, { recipientRef: 'buyer-1' });

  assert.equal(outcome.attempt?.status, 'failed');
  assert.equal(outcome.fallbackUsed, undefined);
  assert.equal(outcome.attempts.length, 3);
});

test('a missing credential is a configuration error: one attempt, no fallback', async () => {
  const { sleep, delays } = sleepRecorder();
  const empty = staticSecretStore({});
  const dispatcher = new NotificationDispatcher({
    senders: {
      push: scriptedSender('push', [], empty),
      sms: scriptedSender('sms', [], empty),
    },
    now: () => now,
    retry: DEFAULT_RETRY_POLICY,
    sleep,
  });

  const outcome = await dispatcher.dispatch(recordFor('push'), { recipientRef: 'seller-1' });

  assert.equal(outcome.attempt?.status, 'failed');
  assert.equal(outcome.attempt?.reason, 'missing_credential');
  assert.equal(outcome.attempts.length, 1);
  assert.equal(outcome.fallbackUsed, undefined);
  // No backoff was scheduled: the other rail would read the same broken store.
  assert.deepEqual(delays, []);
});

test('retries stop when the next delay would exceed the critical budget', async () => {
  const { sleep, delays } = sleepRecorder();
  const dispatcher = new NotificationDispatcher({
    senders: {
      push: scriptedSender('push', ['failed', 'failed', 'failed', 'failed', 'failed']),
    },
    now: () => now,
    retry: {
      maxAttempts: 5,
      baseDelayMs: 60_000,
      factor: 2,
      maxDelayMs: 60_000,
      criticalBudgetMs: 120_000,
    },
    fallback: {},
    sleep,
  });

  const outcome = await dispatcher.dispatch(recordFor('push'), { recipientRef: 'seller-1' });

  // 60s is inside the budget; the next 60s would make 120s and is still inside,
  // so the third delay is the first one refused.
  assert.equal(outcome.attempts.length, 3);
  assert.deepEqual(delays, [60_000, 60_000]);
});

test('the support summary reports the final outcome and every channel tried', async () => {
  const { sleep } = sleepRecorder();
  const dispatcher = new NotificationDispatcher({
    senders: {
      push: scriptedSender('push', ['failed', 'failed', 'failed']),
      sms: scriptedSender('sms', []),
    },
    now: () => now,
    retry: DEFAULT_RETRY_POLICY,
    sleep,
  });

  const record = recordFor('push', 'evt-3');
  await dispatcher.dispatch(record, { recipientRef: 'seller-1' });

  const summary = dispatcher.summaryFor(record.dedupeKey);
  assert.equal(summary.status, 'delivered');
  assert.deepEqual(summary.channels, ['push', 'sms']);
  assert.equal(summary.attempts, 4);
  assert.equal(summary.lastAttemptAt?.toISOString(), now.toISOString());
});

test('the summary of an event that was never dispatched is not_attempted', () => {
  const dispatcher = new NotificationDispatcher({
    senders: {},
    now: () => now,
  });

  assert.deepEqual(dispatcher.summaryFor('evt-none:seller:order.held.seller'), {
    dedupeKey: 'evt-none:seller:order.held.seller',
    status: 'not_attempted',
    channels: [],
    attempts: 0,
  });
});

test('the default fallback sends push and whatsapp failures to SMS', () => {
  assert.deepEqual(DEFAULT_CRITICAL_FALLBACK, { push: 'sms', whatsapp: 'sms' });
});

test('the default retry policy is three attempts inside two minutes', () => {
  assert.equal(DEFAULT_RETRY_POLICY.maxAttempts, 3);
  assert.equal(DEFAULT_RETRY_POLICY.criticalBudgetMs, 120_000);
  // 500 + 1000 = 1,500 ms of waiting, well inside the budget.
  assert.ok(
    DEFAULT_RETRY_POLICY.baseDelayMs * (1 + DEFAULT_RETRY_POLICY.factor) <
      DEFAULT_RETRY_POLICY.criticalBudgetMs,
  );
});
