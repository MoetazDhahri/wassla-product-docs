import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  EVENT_TEMPLATES,
  MissingParameterError,
  assertCatalogComplete,
  buildTriggeredNotifications,
  createTemplateRegistry,
  templateKeysForEvent,
} from '../src/index.ts';
import type { OrderEvent } from '@wassla/domain';

const registry = createTemplateRegistry();
const now = new Date('2026-01-10T09:00:00Z');

const paidContext = {
  buyerFirstName: 'Sami',
  product: 'Huile 5L',
  amount: '€80.00',
  shipByDate: '17/01',
  orderRef: 'WS-1',
  sellerFirstName: 'Hamdi',
  nextStep: 'Vous recevrez le suivi dès l’expédition.',
};

const releasedContext = {
  orderRef: 'WS-1',
  amount: '€80.00',
  fee: '€3.20',
  net: '€76.80',
  balance: '€76.80',
};

const shippedContext = { orderRef: 'WS-1', trackingRef: 'TN-123', deliveryWindow: '3–5 days' };
const deliveredContext = { orderRef: 'WS-1', confirmWindow: '5 days' };
const confirmedContext = { orderRef: 'WS-1', releaseTiming: 'Released in 24 hours' };

function build(event: OrderEvent | string, context: Record<string, string | number>) {
  return buildTriggeredNotifications({
    registry,
    event,
    eventId: `evt-${event}`,
    context,
    audiences: { seller: { locale: 'ar-TN' }, buyer: { locale: 'fr' } },
    now,
  });
}

test('each event maps to the documented template keys', () => {
  assert.deepEqual(templateKeysForEvent('order.paid'), ['order.held.seller', 'order.held.buyer']);
  assert.deepEqual(templateKeysForEvent('order.shipped'), ['order.shipped.buyer']);
  assert.deepEqual(templateKeysForEvent('order.delivery.signalled'), ['order.delivered.buyer']);
  assert.deepEqual(templateKeysForEvent('order.confirmed'), ['order.confirmed.seller']);
  assert.deepEqual(templateKeysForEvent('order.released'), [
    'order.released.seller',
    'order.released.buyer',
  ]);
});

test('an event with no message sends nothing', () => {
  for (const event of [
    'order.created',
    'order.payment.started',
    'order.held',
    'order.expired',
    'something.unknown',
  ]) {
    assert.deepEqual(templateKeysForEvent(event), []);
    assert.deepEqual(
      buildTriggeredNotifications({
        registry,
        event,
        eventId: 'evt-none',
        context: {},
        audiences: { seller: { locale: 'fr' }, buyer: { locale: 'fr' } },
        now,
      }),
      [],
    );
  }
});

test('a payment notifies the seller and the buyer, each in their own language', () => {
  const records = build('order.paid', paidContext);

  const seller = records.filter((record) => record.audience === 'seller');
  const buyer = records.filter((record) => record.audience === 'buyer');

  // Seller: reachable on push, whatsapp and sms; buyer: email only.
  assert.equal(seller.length, 3);
  assert.equal(buyer.length, 1);
  assert.equal(
    seller.every((record) => record.locale === 'ar-TN'),
    true,
  );
  assert.equal(
    buyer.every((record) => record.locale === 'fr'),
    true,
  );
  assert.equal(seller[0]?.notificationId, 'NT-O03');
  assert.equal(buyer[0]?.notificationId, 'NT-O04');
});

test('a release notifies the seller with the money figures and the buyer with thanks', () => {
  const records = build('order.released', releasedContext);

  const seller = records.find((record) => record.audience === 'seller');
  const buyer = records.find((record) => record.audience === 'buyer');

  assert.match(seller?.body ?? '', /76\.80/);
  assert.match(seller?.body ?? '', /3\.20/);
  assert.equal(buyer?.notificationId, 'NT-O24');
});

test('the shipping, delivery and confirmation events each reach one party', () => {
  const shipped = build('order.shipped', shippedContext);
  const delivered = build('order.delivery.signalled', deliveredContext);
  const confirmed = build('order.confirmed', confirmedContext);

  assert.deepEqual([...new Set(shipped.map((record) => record.audience))], ['buyer']);
  assert.deepEqual([...new Set(delivered.map((record) => record.audience))], ['buyer']);
  assert.deepEqual([...new Set(confirmed.map((record) => record.audience))], ['seller']);
  assert.match(shipped[0]?.body ?? '', /TN-123/);
});

test('a missing template parameter fails instead of sending a hole', () => {
  assert.throws(() => build('order.paid', { buyerFirstName: 'Sami' }), MissingParameterError);
});

test('the dedupe keys are stable across a re-delivery of the same event', () => {
  const first = build('order.paid', paidContext);
  const replay = build('order.paid', paidContext);

  assert.deepEqual(
    first.map((record) => record.dedupeKey),
    replay.map((record) => record.dedupeKey),
  );
  assert.equal(new Set(first.map((record) => record.dedupeKey)).size, 2);
});

test('a mandatory message ignores the seller off switch', () => {
  const records = buildTriggeredNotifications({
    registry,
    event: 'order.paid',
    eventId: 'evt-off',
    context: paidContext,
    audiences: {
      seller: { locale: 'fr', preferences: { locale: 'fr', channels: { push: false } } },
      buyer: { locale: 'fr', preferences: { locale: 'fr', channels: { email: false } } },
    },
    now,
  });

  assert.equal(records.filter((record) => record.audience === 'seller').length, 3);
  // The buyer message is mandatory too, so it still goes out.
  assert.equal(records.filter((record) => record.audience === 'buyer').length, 1);
});

test('the mapping only names templates that exist in the catalog', () => {
  for (const keys of Object.values(EVENT_TEMPLATES)) {
    for (const key of keys) {
      assert.equal(registry.has(key), true, `${key} must exist in the catalog`);
    }
  }
});

test('the Should ledger, dispute and Passport events are complete', () => {
  assertCatalogComplete(registry);
  for (const event of [
    'wallet.topup',
    'wallet.withdrawal.requested',
    'wallet.withdrawal.paid',
    'wallet.withdrawal.failed',
    'wallet.dormant',
    'chargeback.opened',
    'dispute.reply.deadline',
    'dispute.appeal.deadline',
    'passport.ready',
  ]) {
    assert.ok(templateKeysForEvent(event).length > 0, event);
  }
  const dormant = build('wallet.dormant', { durationDays: 90, nextStep: 'Use or withdraw.' });
  assert.match(dormant[0]?.body ?? '', /90/);
  assert.doesNotMatch(dormant[0]?.body ?? '', /balance|solde/i);
});
