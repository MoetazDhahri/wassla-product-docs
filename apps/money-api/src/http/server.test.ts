import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AddressInfo } from 'node:net';
import { openDatabase } from '../db/database.js';
import { LedgerRepository } from '../ledger/ledger-repository.js';
import { OrderService } from '../orders/order-service.js';
import { TimerService, TimerStore } from '../orders/timers.js';
import { Clock } from '../platform/clock.js';
import { IdempotencyStore } from '../platform/idempotency.js';
import { SandboxPartnerAdapter } from '../platform/partner-adapter.js';
import { createAppServer } from './server.js';

interface JsonResponse {
  status: number;
  body: Record<string, unknown>;
}

async function startApi(): Promise<{
  call: (
    method: string,
    path: string,
    body?: Record<string, unknown>,
    key?: string,
  ) => Promise<JsonResponse>;
  close: () => Promise<void>;
}> {
  const db = openDatabase(':memory:');
  const clock = new Clock('ACCELERATED', new Date('2026-12-05T10:00:00.000Z'));
  const ledger = new LedgerRepository(db);
  const adapter = new SandboxPartnerAdapter();
  const store = new TimerStore(db);
  const orders = new OrderService(db, ledger, clock, adapter, store);
  const timers = new TimerService(db, clock, store, orders);
  const server = createAppServer({
    orders,
    ledger,
    timers,
    idempotency: new IdempotencyStore(db),
    clock,
    environment: 'local',
    simulation: true,
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as AddressInfo;
  const base = `http://127.0.0.1:${address.port}`;

  return {
    call: async (method, path, body, key) => {
      const response = await fetch(`${base}${path}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(key === undefined ? {} : { 'Idempotency-Key': key }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const json = (await response.json()) as Record<string, unknown>;
      return { status: response.status, body: json };
    },
    close: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      db.close();
    },
  };
}

test('HTTP: idempotent create, pay, capture, ship, deliver, confirm, wallet', async () => {
  const api = await startApi();
  try {
    const config = await api.call('GET', '/v1/config');
    assert.equal(config.status, 200);
    const configData = config.body['data'] as Record<string, unknown>;
    assert.equal(configData['simulation'], true);
    assert.equal(
      (configData['clock'] as Record<string, unknown>)['mode'],
      'ACCELERATED',
    );

    const createBody = {
      sellerId: 'seller-hamdi',
      itemTitle: 'Olive oil 5L',
      unitPriceMinor: 7000,
      quantity: 1,
      shippingMinor: 1000,
    };
    const created = await api.call('POST', '/v1/orders', createBody, 'create-1');
    assert.equal(created.status, 200);
    const order = created.body['data'] as Record<string, unknown>;
    const orderId = order['id'] as string;
    assert.equal(order['state'], 'CREATED');
    assert.equal(order['totalMinor'], 8000);

    const replay = await api.call('POST', '/v1/orders', createBody, 'create-1');
    assert.equal(
      (replay.body['meta'] as Record<string, unknown>)['replayed'],
      true,
    );

    const missingKey = await api.call('POST', `/v1/orders/${orderId}/pay`, {});
    assert.equal(missingKey.status, 400);
    assert.equal(
      (missingKey.body['error'] as Record<string, unknown>)['code'],
      'VALIDATION_FAILED',
    );

    const paid = await api.call(
      'POST',
      `/v1/orders/${orderId}/pay`,
      {},
      'pay-1',
    );
    assert.equal(paid.status, 200);
    const payment = (paid.body['data'] as Record<string, unknown>)[
      'payment'
    ] as Record<string, unknown>;

    const captured = await api.call(
      'POST',
      `/v1/orders/${orderId}/capture`,
      {
        chargeRef: payment['chargeRef'],
        signature: payment['signature'],
        amountMinor: 8000,
        currency: 'EUR',
      },
    );
    assert.equal(captured.status, 200);
    assert.equal(
      (captured.body['data'] as Record<string, unknown>)['state'],
      'PAID_HELD',
    );

    await api.call(
      'POST',
      `/v1/orders/${orderId}/ship`,
      {
        carrier: 'Aramex',
        trackingNumber: 'TN123',
        parcelPhotoId: 'file_1',
        receiptPhotoId: 'file_2',
      },
      'ship-1',
    );
    await api.call(
      'POST',
      `/v1/orders/${orderId}/deliver`,
      { source: 'CARRIER' },
      'deliver-1',
    );
    const confirmed = await api.call(
      'POST',
      `/v1/orders/${orderId}/confirm`,
      {},
      'confirm-1',
    );
    assert.equal(confirmed.status, 200);
    assert.equal(
      (confirmed.body['data'] as Record<string, unknown>)['state'],
      'RELEASED',
    );

    const wallet = await api.call('GET', '/v1/sellers/seller-hamdi/wallet');
    const currencies = (wallet.body['data'] as Record<string, unknown>)[
      'currencies'
    ] as Array<Record<string, unknown>>;
    const eur = currencies.find((row) => row['currency'] === 'EUR');
    assert.ok(eur);
    assert.equal(eur['available'], 7680);

    const events = await api.call('GET', `/v1/orders/${orderId}/events`);
    const eventRows = events.body['data'] as Array<Record<string, unknown>>;
    assert.equal(eventRows.at(-1)?.['type'], 'order.released');
  } finally {
    await api.close();
  }
});

test('HTTP: sandbox clock advance fires the link-expiry timer', async () => {
  const api = await startApi();
  try {
    const created = await api.call(
      'POST',
      '/v1/orders',
      {
        sellerId: 'seller-hamdi',
        itemTitle: 'Test',
        unitPriceMinor: 7000,
        quantity: 1,
        shippingMinor: 1000,
      },
      'create-expiry',
    );
    const orderId = (created.body['data'] as Record<string, unknown>)[
      'id'
    ] as string;

    const advanced = await api.call(
      'POST',
      '/v1/sandbox/advance',
      { minutes: 7 },
    );
    assert.equal(advanced.status, 200);
    const timerResult = (advanced.body['data'] as Record<string, unknown>)[
      'timers'
    ] as Record<string, unknown>;
    assert.equal(timerResult['fired'], 1);

    const order = await api.call('GET', `/v1/orders/${orderId}`);
    assert.equal(
      (order.body['data'] as Record<string, unknown>)['state'],
      'EXPIRED',
    );
  } finally {
    await api.close();
  }
});

test('HTTP: dispute freeze then partial-refund decision', async () => {
  const api = await startApi();
  try {
    const created = await api.call(
      'POST',
      '/v1/orders',
      {
        sellerId: 'seller-hamdi',
        itemTitle: 'Dispute order',
        unitPriceMinor: 7000,
        quantity: 1,
        shippingMinor: 1000,
      },
      'dispute-create',
    );
    const orderId = (created.body['data'] as Record<string, unknown>)[
      'id'
    ] as string;
    const paid = await api.call('POST', `/v1/orders/${orderId}/pay`, {}, 'dispute-pay');
    const payment = (paid.body['data'] as Record<string, unknown>)[
      'payment'
    ] as Record<string, unknown>;
    await api.call('POST', `/v1/orders/${orderId}/capture`, {
      chargeRef: payment['chargeRef'],
      signature: payment['signature'],
      amountMinor: 8000,
      currency: 'EUR',
    });
    await api.call(
      'POST',
      `/v1/orders/${orderId}/ship`,
      {
        carrier: 'Aramex',
        trackingNumber: 'TN999',
        parcelPhotoId: 'p1',
        receiptPhotoId: 'p2',
      },
      'dispute-ship',
    );
    await api.call(
      'POST',
      `/v1/orders/${orderId}/deliver`,
      { source: 'CARRIER' },
      'dispute-deliver',
    );

    const disputed = await api.call(
      'POST',
      `/v1/orders/${orderId}/dispute`,
      { reason: 'BROKEN' },
      'dispute-open',
    );
    assert.equal(disputed.status, 200);
    const disputeBody = disputed.body['data'] as Record<string, unknown>;
    assert.equal((disputeBody['order'] as Record<string, unknown>)['state'], 'DISPUTED');

    const decided = await api.call(
      'POST',
      `/v1/orders/${orderId}/dispute/decide`,
      { outcome: 'PARTIAL_REFUND', refundAmountMinor: 2000 },
      'dispute-decide',
    );
    assert.equal(decided.status, 200);
    const decidedBody = decided.body['data'] as Record<string, unknown>;
    const decidedOrder = decidedBody['order'] as Record<string, unknown>;
    assert.equal(decidedOrder['state'], 'PARTIALLY_REFUNDED');
    assert.equal(decidedOrder['feeMinor'], 240);
    assert.equal(decidedOrder['netMinor'], 5760);
    assert.equal(
      (decidedBody['dispute'] as Record<string, unknown>)['status'],
      'DECIDED',
    );

    const wallet = await api.call('GET', '/v1/sellers/seller-hamdi/wallet');
    const eur = (
      (wallet.body['data'] as Record<string, unknown>)['currencies'] as Array<
        Record<string, unknown>
      >
    ).find((row) => row['currency'] === 'EUR');
    assert.equal(eur?.['available'], 5760);
  } finally {
    await api.close();
  }
});
