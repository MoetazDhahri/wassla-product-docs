import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  NotificationDispatcher,
  SANDBOX_SECRET_NAMES,
  buildNotifications,
  createSandboxSender,
  createSandboxSenders,
  createTemplateRegistry,
  staticSecretStore,
} from '../src/index.ts';
import type { Logger, NotificationRecord } from '../src/index.ts';

const now = new Date('2026-01-10T09:00:00Z');
const registry = createTemplateRegistry();

const fullSecrets = staticSecretStore({
  [SANDBOX_SECRET_NAMES.push]: 'push-key',
  [SANDBOX_SECRET_NAMES.sms]: 'sms-key',
  [SANDBOX_SECRET_NAMES.whatsapp]: 'whatsapp-key',
  [SANDBOX_SECRET_NAMES.email]: 'email-key',
});

function heldRecords(eventId = 'evt-1'): NotificationRecord[] {
  return buildNotifications({
    registry,
    templateKey: 'order.held.seller',
    eventId,
    data: {
      buyerFirstName: 'Sami',
      product: 'Huile 5L',
      amount: '€80.00',
      shipByDate: '17/01',
    },
    preferences: { locale: 'fr' },
    now,
  });
}

function dispatcherWith(
  overrides: Parameters<typeof createSandboxSenders>[0],
  logger?: Logger,
): NotificationDispatcher {
  return new NotificationDispatcher({
    senders: createSandboxSenders(overrides),
    now: () => now,
    ...(logger ? { logger } : {}),
  });
}

test('every rail reads its credential from the secret store and delivers', async () => {
  const dispatcher = dispatcherWith({ secrets: fullSecrets });

  const outcomes = await dispatcher.dispatchAll(heldRecords(), { recipientRef: 'seller-1' });

  assert.deepEqual(
    outcomes.map((outcome) => outcome.attempt?.status),
    ['delivered', 'delivered', 'delivered'],
  );
  assert.deepEqual(
    outcomes.map((outcome) => outcome.attempt?.channel),
    ['push', 'whatsapp', 'sms'],
  );
  for (const outcome of outcomes) {
    assert.match(outcome.attempt?.providerMessageId ?? '', /^[a-z]+-/);
  }
});

test('a missing credential is a failed attempt, not a crash', async () => {
  const dispatcher = dispatcherWith({ secrets: staticSecretStore({}) });

  const outcomes = await dispatcher.dispatchAll(heldRecords(), { recipientRef: 'seller-1' });

  for (const outcome of outcomes) {
    assert.equal(outcome.attempt?.status, 'failed');
    assert.equal(outcome.attempt?.reason, 'missing_credential');
  }
});

test('the SMS rail works for the OTP message (P2-009 depends on it)', async () => {
  const dispatcher = dispatcherWith({ secrets: fullSecrets });

  const records = buildNotifications({
    registry,
    templateKey: 'otp.login',
    eventId: 'evt-otp',
    data: { code: '481920', validity: '5 minutes' },
    preferences: { locale: 'ar-TN' },
    now,
  });

  assert.deepEqual(
    records.map((record) => record.channel),
    ['sms'],
  );

  const [outcome] = await dispatcher.dispatchAll(records, { recipientRef: 'seller-9' });
  assert.equal(outcome?.attempt?.status, 'delivered');
});

test('a failing or unknown rail is recorded and never thrown', async () => {
  const rejected = dispatcherWith({ secrets: fullSecrets, behaviour: 'failed' });
  const timeout = dispatcherWith({ secrets: fullSecrets, behaviour: 'unknown' });

  const [failed] = await rejected.dispatchAll(heldRecords(), { recipientRef: 'seller-1' });
  const [unknown] = await timeout.dispatchAll(heldRecords(), { recipientRef: 'seller-1' });

  assert.equal(failed?.attempt?.status, 'failed');
  assert.equal(failed?.attempt?.reason, 'provider_rejected');
  assert.equal(unknown?.attempt?.status, 'unknown');
  assert.equal(unknown?.attempt?.reason, 'provider_timeout');
});

test('a rail that throws does not fail the business transaction', async () => {
  const lines: Array<{ message: string; meta?: Record<string, unknown> }> = [];
  const dispatcher = dispatcherWith(
    { secrets: fullSecrets, behaviour: 'throw' },
    { warn: (message, meta) => lines.push(meta === undefined ? { message } : { message, meta }) },
  );

  // The assertion that matters: no rejection escapes dispatch.
  await assert.doesNotReject(async () => {
    await dispatcher.dispatchAll(heldRecords(), { recipientRef: 'seller-1' });
  });

  const [outcome] = await dispatcher.dispatchAll(heldRecords('evt-2'), {
    recipientRef: 'seller-1',
  });
  assert.equal(outcome?.attempt?.status, 'failed');
  assert.equal(outcome?.attempt?.reason, 'sender_threw');
  assert.equal(outcome?.attempt?.providerMessageId, undefined);
});

test('only the broken rail fails when one channel is overridden', async () => {
  const dispatcher = dispatcherWith({
    secrets: fullSecrets,
    behaviours: { sms: 'failed' },
  });

  const outcomes = await dispatcher.dispatchAll(heldRecords(), { recipientRef: 'seller-1' });
  const byChannel = new Map(outcomes.map((outcome) => [outcome.attempt?.channel, outcome.attempt]));

  assert.equal(byChannel.get('push')?.status, 'delivered');
  assert.equal(byChannel.get('whatsapp')?.status, 'delivered');
  assert.equal(byChannel.get('sms')?.status, 'failed');
});

test('a channel with no rail is not dispatched and not logged', async () => {
  const dispatcher = new NotificationDispatcher({
    senders: createSandboxSenders({ secrets: fullSecrets }),
    now: () => now,
  });

  // `in-app` is stored by the notification centre, not delivered by a provider.
  const record: NotificationRecord = {
    notificationId: 'NT-O22',
    templateKey: 'order.confirmed.seller',
    templateVersion: 1,
    eventId: 'evt-4',
    audience: 'seller',
    priority: 'action',
    channel: 'in-app',
    locale: 'fr',
    title: 'Le client a confirmé',
    body: 'Commande WS-1',
    status: 'queued',
    scheduledAt: now,
    dedupeKey: 'evt-4:seller:order.confirmed.seller',
  };

  const outcome = await dispatcher.dispatch(record, { recipientRef: 'seller-1' });
  assert.equal(outcome.attempt, undefined);
  assert.equal(outcome.suppressed, false);
  assert.equal(dispatcher.recentAttempts().length, 0);
});

test('the same event and channel is delivered once', async () => {
  const dispatcher = dispatcherWith({ secrets: fullSecrets });
  const records = heldRecords('evt-dup');

  const first = await dispatcher.dispatchAll(records, { recipientRef: 'seller-1' });
  const replay = await dispatcher.dispatchAll(records, { recipientRef: 'seller-1' });

  assert.equal(
    first.every((outcome) => outcome.suppressed === false),
    true,
  );
  assert.equal(
    replay.every((outcome) => outcome.suppressed === true),
    true,
  );
  assert.equal(dispatcher.recentAttempts().length, 3);
});

test('the delivery log holds no message body or recipient address', async () => {
  const dispatcher = dispatcherWith({ secrets: fullSecrets });
  await dispatcher.dispatchAll(heldRecords('evt-log'), { recipientRef: 'seller-1' });

  for (const attempt of dispatcher.recentAttempts()) {
    assert.equal('body' in attempt, false);
    assert.equal('title' in attempt, false);
    assert.equal(attempt.recipientRef, 'seller-1');
  }
});

test('attempts can be read per event for the support view', async () => {
  const dispatcher = dispatcherWith({ secrets: fullSecrets });
  await dispatcher.dispatchAll(heldRecords('evt-view'), { recipientRef: 'seller-1' });
  await dispatcher.dispatchAll(heldRecords('evt-other'), { recipientRef: 'seller-1' });

  const attempts = dispatcher.attemptsFor('evt-view:seller:order.held.seller');
  assert.equal(attempts.length, 3);
  assert.equal(
    attempts.every((attempt) => attempt.eventId === 'evt-view'),
    true,
  );
});

test('a sender can override its behaviour per send', async () => {
  const behaviours: Array<'delivered' | 'failed'> = ['delivered', 'failed'];
  const sender = createSandboxSender({
    channel: 'sms',
    secretName: SANDBOX_SECRET_NAMES.sms,
    secrets: fullSecrets,
    nextBehaviour: () => behaviours.shift() ?? 'delivered',
  });

  const message = {
    notificationId: 'NT-X01',
    templateKey: 'otp.login',
    eventId: 'evt-5',
    channel: 'sms' as const,
    locale: 'fr' as const,
    title: 'Code',
    body: 'Code',
    dedupeKey: 'evt-5:seller:otp.login',
    recipientRef: 'seller-1',
  };

  assert.equal((await sender.send(message)).status, 'delivered');
  assert.equal((await sender.send(message)).status, 'failed');
});
