import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AddressInfo } from 'node:net';
import { openDatabase } from '../db/database.js';
import { CardService } from '../cards/card-service.js';
import { LedgerRepository } from '../ledger/ledger-repository.js';
import { LinkedAccountService } from '../linked-accounts/linked-account-service.js';
import { QrPaymentService } from '../qr/qr-payment-service.js';
import { ReconciliationService } from '../ledger/reconciliation-service.js';
import { MetricsService } from '../metrics/metrics-service.js';
import { OrderService } from '../orders/order-service.js';
import { TimerService, TimerStore } from '../orders/timers.js';
import { PassportService } from '../passport/passport-service.js';
import { Clock } from '../platform/clock.js';
import { IdempotencyStore } from '../platform/idempotency.js';
import { SandboxPartnerAdapter } from '../platform/partner-adapter.js';
import { SandboxLimitService } from '../platform/limits.js';
import { SandboxRiskAssessor } from '../platform/risk.js';
import { StepUpService } from '../platform/step-up.js';
import { WalletService } from '../wallet/wallet-service.js';
import { createAppServer } from './server.js';

interface JsonResponse {
  status: number;
  body: Record<string, unknown>;
}

async function startApi(
  options: { stepUp?: boolean; simulation?: boolean } = {},
): Promise<{
  call: (
    method: string,
    path: string,
    body?: Record<string, unknown>,
    key?: string,
    opsToken?: string | null,
  ) => Promise<JsonResponse>;
  text: (path: string) => Promise<{ status: number; body: string }>;
  close: () => Promise<void>;
}> {
  const db = openDatabase(':memory:');
  const clock = new Clock('ACCELERATED', new Date('2026-12-05T10:00:00.000Z'));
  const ledger = new LedgerRepository(db);
  const reconciliation = new ReconciliationService(db, ledger, clock);
  const metrics = new MetricsService(db, ledger, reconciliation, clock);
  const adapter = new SandboxPartnerAdapter();
  const store = new TimerStore(db);
  const stepUp = new StepUpService(db, clock);
  const orders = new OrderService(
    db,
    ledger,
    clock,
    adapter,
    store,
    options.stepUp === true ? stepUp : undefined,
    new SandboxLimitService(db, clock),
    new SandboxRiskAssessor(db),
  );
  const timers = new TimerService(db, clock, store, orders);
  const wallet = new WalletService(db, ledger, clock, orders);
  const cards = new CardService(db, ledger, clock, stepUp);
  const passports = new PassportService(db, clock);
  const linkedAccounts = new LinkedAccountService(db, clock);
  const qrPayments = new QrPaymentService(db, ledger, clock);
  const server = createAppServer({
    orders,
    ledger,
    reconciliation,
    metrics,
    timers,
    wallet,
    cards,
    passports,
    linkedAccounts,
    qrPayments,
    adapter,
    stepUp,
    idempotency: new IdempotencyStore(db),
    clock,
    environment: 'local',
    simulation: options.simulation ?? true,
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as AddressInfo;
  const base = `http://127.0.0.1:${address.port}`;

  return {
    call: async (method, path, body, key, opsToken = process.env['OPS_TOKEN'] ?? 'sandbox-ops-token') => {
      const response = await fetch(`${base}${path}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(key === undefined ? {} : { 'Idempotency-Key': key }),
          ...(opsToken === null ? {} : { 'X-Ops-Token': opsToken }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const json = (await response.json()) as Record<string, unknown>;
      return { status: response.status, body: json };
    },
    text: async (path) => {
      const response = await fetch(`${base}${path}`);
      return { status: response.status, body: await response.text() };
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
        timestamp: payment['timestamp'],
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
      timestamp: payment['timestamp'],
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

let keySeq = 0;
function nextKey(prefix: string): string {
  keySeq += 1;
  return `${prefix}-${keySeq}`;
}

type Api = Awaited<ReturnType<typeof startApi>>;

async function createDeliveredOrder(api: Api): Promise<string> {
  const created = await api.call(
    'POST',
    '/v1/orders',
    {
      sellerId: 'seller-hamdi',
      itemTitle: 'Concurrency order',
      unitPriceMinor: 7000,
      quantity: 1,
      shippingMinor: 1000,
    },
    nextKey('create'),
  );
  const orderId = (created.body['data'] as Record<string, unknown>)[
    'id'
  ] as string;
  const paid = await api.call(
    'POST',
    `/v1/orders/${orderId}/pay`,
    {},
    nextKey('pay'),
  );
  const payment = (paid.body['data'] as Record<string, unknown>)[
    'payment'
  ] as Record<string, unknown>;
  await api.call('POST', `/v1/orders/${orderId}/capture`, {
    chargeRef: payment['chargeRef'],
    signature: payment['signature'],
    amountMinor: 8000,
    currency: 'EUR',
    timestamp: payment['timestamp'],
  });
  await api.call(
    'POST',
    `/v1/orders/${orderId}/ship`,
    {
      carrier: 'Aramex',
      trackingNumber: 'TN-CONCURRENCY',
      parcelPhotoId: 'p1',
      receiptPhotoId: 'p2',
    },
    nextKey('ship'),
  );
  await api.call(
    'POST',
    `/v1/orders/${orderId}/deliver`,
    { source: 'CARRIER' },
    nextKey('deliver'),
  );
  return orderId;
}

test('HTTP: 50 parallel payout requests with one key create one payout', async () => {
  const api = await startApi();
  try {
    const orderId = await createDeliveredOrder(api);
    await api.call(
      'POST',
      `/v1/orders/${orderId}/confirm`,
      {},
      nextKey('confirm'),
    );

    const requests = Array.from({ length: 50 }, () =>
      api.call(
        'POST',
        '/v1/sellers/seller-hamdi/payouts',
        { amountMinor: 5000 },
        'parallel-payout',
      ),
    );
    const responses = await Promise.all(requests);
    assert.equal(
      responses.every((response) => response.status === 200),
      true,
    );
    const fresh = responses.filter(
      (response) =>
        (response.body['meta'] as Record<string, unknown>)['replayed'] === false,
    );
    assert.equal(fresh.length, 1);

    const payouts = await api.call(
      'GET',
      '/v1/sellers/seller-hamdi/payouts',
    );
    assert.equal((payouts.body['data'] as unknown[]).length, 1);
  } finally {
    await api.close();
  }
});

test('HTTP: release and refund race produce exactly one outcome', async () => {
  const api = await startApi();
  try {
    const orderId = await createDeliveredOrder(api);
    const confirmed = await api.call(
      'POST',
      `/v1/orders/${orderId}/confirm`,
      { autoRelease: false },
      nextKey('confirm'),
    );
    assert.equal(
      (confirmed.body['data'] as Record<string, unknown>)['state'],
      'CONFIRMED',
    );

    const [release, refund] = await Promise.all([
      api.call(
        'POST',
        `/v1/orders/${orderId}/release`,
        {},
        nextKey('release'),
      ),
      api.call(
        'POST',
        `/v1/orders/${orderId}/refund`,
        { amountMinor: 8000 },
        nextKey('refund'),
      ),
    ]);

    assert.deepEqual(
      [release.status, refund.status].sort(),
      [200, 422],
    );
    const finalOrder = await api.call('GET', `/v1/orders/${orderId}`);
    const state = (finalOrder.body['data'] as Record<string, unknown>)['state'];
    assert.ok(state === 'RELEASED' || state === 'REFUNDED');

    const integrity = await api.call('GET', '/v1/ledger/integrity');
    assert.equal(
      (integrity.body['data'] as Record<string, unknown>)['ok'],
      true,
    );
  } finally {
    await api.close();
  }
});

test('HTTP: wallet level, top-up, FX quote, execution and history', async () => {
  const api = await startApi();
  try {
    const before = await api.call(
      'GET',
      '/v1/sellers/seller-hamdi/settings',
    );
    assert.equal(
      ((before.body['data'] as Record<string, unknown>)['settings'] as Record<
        string,
        unknown
      >)['kycLevel'],
      'L1',
    );

    const level = await api.call(
      'POST',
      '/v1/sandbox/sellers/seller-hamdi/level',
      { level: 'L2' },
      nextKey('level'),
    );
    assert.equal(level.status, 200);

    const topUp = await api.call(
      'POST',
      '/v1/sellers/seller-hamdi/topups',
      { amountMinor: 20_000, ownName: true, reference: 'BANK-1' },
      nextKey('topup'),
    );
    assert.equal(topUp.status, 200);

    const quote = await api.call(
      'POST',
      '/v1/sellers/seller-hamdi/fx/quotes',
      { fromCurrency: 'EUR', amountMinor: 5000 },
      nextKey('quote'),
    );
    assert.equal(quote.status, 200);
    const quoteData = quote.body['data'] as Record<string, unknown>;
    assert.equal(quoteData['convertedMinor'], 170_000);

    const executed = await api.call(
      'POST',
      `/v1/sellers/seller-hamdi/fx/quotes/${String(quoteData['id'])}/execute`,
      {},
      nextKey('execute'),
    );
    assert.equal(executed.status, 200);

    const wallet = await api.call('GET', '/v1/sellers/seller-hamdi/wallet');
    const currencies = (wallet.body['data'] as Record<string, unknown>)[
      'currencies'
    ] as Array<Record<string, unknown>>;
    const eur = currencies.find((row) => row['currency'] === 'EUR');
    const tnd = currencies.find((row) => row['currency'] === 'TND');
    assert.equal(eur?.['available'], 15_000);
    assert.equal(tnd?.['available'], 170_000);

    const history = await api.call(
      'GET',
      '/v1/sellers/seller-hamdi/wallet/history',
    );
    const lines = history.body['data'] as Array<Record<string, unknown>>;
    assert.ok(lines.some((line) => line['type'] === 'P-07a'));
    assert.ok(lines.some((line) => line['type'] === 'P-08'));

    const firstPage = await api.call(
      'GET',
      '/v1/sellers/seller-hamdi/ledger?limit=2',
    );
    assert.equal(firstPage.status, 200);
    const pageOne = firstPage.body['data'] as Record<string, unknown>;
    const pageOneLines = pageOne['lines'] as Array<Record<string, unknown>>;
    assert.equal(pageOneLines.length, 2);
    const cursor = pageOne['nextCursor'];
    assert.equal(typeof cursor, 'string');

    const secondPage = await api.call(
      'GET',
      `/v1/sellers/seller-hamdi/ledger?limit=2&cursor=${encodeURIComponent(String(cursor))}`,
    );
    assert.equal(secondPage.status, 200);
    const pageTwoLines = (
      secondPage.body['data'] as Record<string, unknown>
    )['lines'] as Array<Record<string, unknown>>;
    assert.ok(pageTwoLines.length >= 1);
    assert.equal(
      pageTwoLines.some((line) =>
        pageOneLines.some(
          (first) =>
            first['postingId'] === line['postingId'] &&
            first['lineNo'] === line['lineNo'],
        ),
      ),
      false,
    );

    const balances = await api.call(
      'GET',
      '/v1/sellers/seller-hamdi/balances',
    );
    assert.equal(balances.status, 200);
    const balanceRows = (
      balances.body['data'] as Record<string, unknown>
    )['balances'] as Array<Record<string, unknown>>;
    assert.ok(balanceRows.length > 0);
    assert.equal('balance' in balanceRows[0]!, true);
    assert.equal('formatted' in balanceRows[0]!, false);
  } finally {
    await api.close();
  }
});

test('HTTP: enabling auto-payout needs a PAYOUT step-up, disabling does not', async () => {
  const api = await startApi();
  try {
    const blocked = await api.call(
      'POST',
      '/v1/sellers/seller-hamdi/settings',
      { autoPayoutEnabled: true },
      nextKey('auto-payout-blocked'),
    );
    assert.equal(blocked.status, 401);
    assert.equal(
      (blocked.body['error'] as Record<string, unknown>)['code'],
      'STEP_UP_REQUIRED',
    );

    const requested = await api.call(
      'POST',
      '/v1/sellers/seller-hamdi/step-up',
      { purpose: 'PAYOUT' },
      nextKey('auto-payout-step-up'),
    );
    assert.equal(requested.status, 200);
    const challenge = requested.body['data'] as Record<string, unknown>;
    const stepUpId = String(
      (challenge['challenge'] as Record<string, unknown>)['id'],
    );
    const verified = await api.call(
      'POST',
      `/v1/step-up/${stepUpId}/verify`,
      { code: String(challenge['code']) },
      nextKey('auto-payout-verify'),
    );
    assert.equal(verified.status, 200);

    const enabled = await api.call(
      'POST',
      '/v1/sellers/seller-hamdi/settings',
      { autoPayoutEnabled: true, stepUpId },
      nextKey('auto-payout-enable'),
    );
    assert.equal(enabled.status, 200);
    const settings = enabled.body['data'] as Record<string, unknown>;
    assert.equal(
      (settings['settings'] as Record<string, unknown>)['autoPayoutEnabled'],
      true,
    );

    const disabled = await api.call(
      'POST',
      '/v1/sellers/seller-hamdi/settings',
      { autoPayoutEnabled: false },
      nextKey('auto-payout-disable'),
    );
    assert.equal(disabled.status, 200);
    assert.equal(
      ((disabled.body['data'] as Record<string, unknown>)[
        'settings'
      ] as Record<string, unknown>)['autoPayoutEnabled'],
      false,
    );
  } finally {
    await api.close();
  }
});

test('HTTP: a payout needs a verified, single-use OTP step-up', async () => {
  const api = await startApi({ stepUp: true });
  try {
    const orderId = await createDeliveredOrder(api);
    await api.call(
      'POST',
      `/v1/orders/${orderId}/confirm`,
      {},
      nextKey('confirm'),
    );

    const blocked = await api.call(
      'POST',
      '/v1/sellers/seller-hamdi/payouts',
      { amountMinor: 500 },
      nextKey('payout-blocked'),
    );
    assert.equal(blocked.status, 401);
    assert.equal(
      (blocked.body['error'] as Record<string, unknown>)['code'],
      'STEP_UP_REQUIRED',
    );

    const requested = await api.call(
      'POST',
      '/v1/sellers/seller-hamdi/step-up',
      { purpose: 'PAYOUT' },
      nextKey('step-up'),
    );
    assert.equal(requested.status, 200);
    const challenge = requested.body['data'] as Record<string, unknown>;
    const challengeId = String(
      (challenge['challenge'] as Record<string, unknown>)['id'],
    );
    const code = String(challenge['code']);

    const wrongCode = code === '000000' ? '111111' : '000000';
    const wrong = await api.call(
      'POST',
      `/v1/step-up/${challengeId}/verify`,
      { code: wrongCode },
      nextKey('otp-wrong'),
    );
    assert.equal(wrong.status, 422);

    const verified = await api.call(
      'POST',
      `/v1/step-up/${challengeId}/verify`,
      { code },
      nextKey('otp-verify'),
    );
    assert.equal(verified.status, 200);
    assert.equal(
      (verified.body['data'] as Record<string, unknown>)['status'],
      'VERIFIED',
    );

    const paid = await api.call(
      'POST',
      '/v1/sellers/seller-hamdi/payouts',
      { amountMinor: 500, stepUpId: challengeId },
      nextKey('payout-ok'),
    );
    assert.equal(paid.status, 200);

    const reused = await api.call(
      'POST',
      '/v1/sellers/seller-hamdi/payouts',
      { amountMinor: 500, stepUpId: challengeId },
      nextKey('payout-reuse'),
    );
    assert.equal(reused.status, 401);
  } finally {
    await api.close();
  }
});

test('HTTP: sandbox clock mode switch and state panel', async () => {
  const api = await startApi();
  try {
    const real = await api.call(
      'POST',
      '/v1/sandbox/clock',
      { mode: 'REAL', },
      nextKey('clock-real'),
    );
    assert.equal(real.status, 200);
    assert.equal(
      (real.body['data'] as Record<string, unknown>)['mode'],
      'REAL',
    );

    const before = (real.body['data'] as Record<string, unknown>)[
      'now'
    ] as string;
    const advanced = await api.call(
      'POST',
      '/v1/sandbox/advance',
      { minutes: 1 },
      nextKey('advance-real'),
    );
    const after = (advanced.body['data'] as Record<string, unknown>)[
      'now'
    ] as string;
    assert.equal(
      Date.parse(after) - Date.parse(before),
      60_000,
    );

    const state = await api.call('GET', '/v1/sandbox/state');
    assert.equal(state.status, 200);
    const data = state.body['data'] as Record<string, unknown>;
    assert.ok(Array.isArray(data['orders']));
    assert.equal(
      (data['integrity'] as Record<string, unknown>)['ok'],
      true,
    );
  } finally {
    await api.close();
  }
});

test('HTTP: sandbox controls are refused when simulation is off', async () => {
  const api = await startApi({ simulation: false });
  try {
    const config = await api.call('GET', '/v1/config');
    assert.equal(
      (config.body['data'] as Record<string, unknown>)['simulation'],
      false,
    );

    const advance = await api.call(
      'POST',
      '/v1/sandbox/advance',
      { minutes: 1 },
      nextKey('sandbox-off-advance'),
    );
    assert.equal(advance.status, 400);
    assert.equal(
      (advance.body['error'] as Record<string, unknown>)['code'],
      'VALIDATION_FAILED',
    );

    const clock = await api.call(
      'POST',
      '/v1/sandbox/clock',
      { mode: 'REAL' },
      nextKey('sandbox-off-clock'),
    );
    assert.equal(clock.status, 400);

    const state = await api.call('GET', '/v1/sandbox/state');
    assert.equal(state.status, 400);
  } finally {
    await api.close();
  }
});

test('HTTP: forced release outcome leaves the order CONFIRMED', async () => {
  const api = await startApi();
  try {
    const orderId = await createDeliveredOrder(api);
    const forced = await api.call(
      'POST',
      '/v1/sandbox/partner-outcomes',
      { operation: 'RELEASE', outcome: 'DECLINE' },
    );
    assert.equal(forced.status, 200);

    const failed = await api.call(
      'POST',
      `/v1/orders/${orderId}/confirm`,
      {},
      nextKey('confirm-forced-fail'),
    );
    assert.equal(failed.status, 502);
    assert.equal(
      (failed.body['error'] as Record<string, unknown>)['code'],
      'PARTNER_OPERATION_FAILED',
    );
    const afterFailure = await api.call('GET', `/v1/orders/${orderId}`);
    assert.equal(
      (afterFailure.body['data'] as Record<string, unknown>)['state'],
      'CONFIRMED',
    );

    await api.call('POST', '/v1/sandbox/partner-outcomes', {
      operation: 'RELEASE',
      outcome: 'SUCCESS',
    });
    const released = await api.call(
      'POST',
      `/v1/orders/${orderId}/release`,
      {},
      nextKey('release-retry'),
    );
    assert.equal(released.status, 200);
    assert.equal(
      (released.body['data'] as Record<string, unknown>)['state'],
      'RELEASED',
    );
  } finally {
    await api.close();
  }
});

test('HTTP: reconciliation mismatch freezes payouts until fixed', async () => {
  const api = await startApi();
  try {
    const orderId = await createDeliveredOrder(api);
    await api.call(
      'POST',
      `/v1/orders/${orderId}/confirm`,
      {},
      nextKey('confirm-recon'),
    );

    await api.call('POST', '/v1/sandbox/reconciliation/mismatch', {
      currency: 'EUR',
      differenceMinor: 1,
    });
    const mismatch = await api.call(
      'POST',
      '/v1/ledger/reconciliation',
      { currency: 'EUR' },
      nextKey('recon-mismatch'),
    );
    assert.equal(mismatch.status, 200);
    assert.equal(
      (mismatch.body['data'] as Record<string, unknown>)['status'],
      'MISMATCH',
    );

    const frozen = await api.call(
      'POST',
      '/v1/sellers/seller-hamdi/payouts',
      { amountMinor: 500 },
      nextKey('payout-frozen'),
    );
    assert.equal(frozen.status, 409);
    assert.equal(
      (frozen.body['error'] as Record<string, unknown>)['code'],
      'WITHDRAWALS_FROZEN',
    );

    await api.call('POST', '/v1/sandbox/reconciliation/mismatch', {
      currency: 'EUR',
      differenceMinor: 0,
    });
    const matched = await api.call(
      'POST',
      '/v1/ledger/reconciliation',
      { currency: 'EUR' },
      nextKey('recon-matched'),
    );
    assert.equal(
      (matched.body['data'] as Record<string, unknown>)['status'],
      'MATCHED',
    );

    const unfreeze = await api.call(
      'POST',
      '/v1/ops/reconciliation/EUR/unfreeze',
      { opsId: 'ops-1' },
      nextKey('recon-unfreeze'),
    );
    assert.equal(unfreeze.status, 200);
    assert.equal(
      (unfreeze.body['data'] as Record<string, unknown>)['frozen'],
      false,
    );

    const paid = await api.call(
      'POST',
      '/v1/sellers/seller-hamdi/payouts',
      { amountMinor: 500 },
      nextKey('payout-unfrozen'),
    );
    assert.equal(paid.status, 200);

    const runs = await api.call(
      'GET',
      '/v1/ledger/reconciliation?currency=EUR',
    );
    assert.equal((runs.body['data'] as unknown[]).length, 2);
  } finally {
    await api.close();
  }
});

test('HTTP: card issue, authorization, settlement and secret session', async () => {
  const api = await startApi();
  try {
    await api.call(
      'POST',
      '/v1/sandbox/sellers/seller-hamdi/level',
      { level: 'L2' },
      nextKey('level-card'),
    );
    await api.call(
      'POST',
      '/v1/sellers/seller-hamdi/topups',
      { amountMinor: 50_000, ownName: true },
      nextKey('topup-card'),
    );
    const issued = await api.call(
      'POST',
      '/v1/sellers/seller-hamdi/cards',
      { currency: 'EUR' },
      nextKey('issue-card'),
    );
    assert.equal(issued.status, 200);
    const card = issued.body['data'] as Record<string, unknown>;
    assert.equal(card['status'], 'ACTIVE');

    const authorized = await api.call(
      'POST',
      `/v1/cards/${String(card['id'])}/authorize`,
      { amountMinor: 20_000, merchantCategory: 'GROCERY' },
    );
    assert.equal(authorized.status, 200);
    const authorization = authorized.body['data'] as Record<string, unknown>;
    assert.equal(authorization['status'], 'AUTHORIZED');

    const settled = await api.call(
      'POST',
      `/v1/cards/authorizations/${String(authorization['id'])}/settle`,
      { settledAmountMinor: 18_000 },
      nextKey('settle-card'),
    );
    assert.equal(settled.status, 200);
    assert.equal(
      (settled.body['data'] as Record<string, unknown>)['status'],
      'SETTLED',
    );

    const refunded = await api.call(
      'POST',
      `/v1/cards/authorizations/${String(authorization['id'])}/refund`,
      { amountMinor: 4_000, refundRef: 'http-refund-1' },
      nextKey('refund-card'),
    );
    assert.equal(refunded.status, 200);
    assert.equal(
      (refunded.body['data'] as Record<string, unknown>)['refundedMinor'],
      4_000,
    );

    const refundReplay = await api.call(
      'POST',
      `/v1/cards/authorizations/${String(authorization['id'])}/refund`,
      { amountMinor: 4_000, refundRef: 'http-refund-1' },
      nextKey('refund-card-replay'),
    );
    assert.equal(refundReplay.status, 200);
    assert.equal(
      (refundReplay.body['data'] as Record<string, unknown>)['refundedMinor'],
      4_000,
    );

    const blocked = await api.call(
      'POST',
      `/v1/cards/${String(card['id'])}/secret-session`,
      {},
      nextKey('card-secret-blocked'),
    );
    assert.equal(blocked.status, 401);
    assert.equal(
      (blocked.body['error'] as Record<string, unknown>)['code'],
      'STEP_UP_REQUIRED',
    );

    const requested = await api.call(
      'POST',
      '/v1/sellers/seller-hamdi/step-up',
      { purpose: 'CARD_REVEAL' },
      nextKey('card-secret-step-up'),
    );
    assert.equal(requested.status, 200);
    const challenge = requested.body['data'] as Record<string, unknown>;
    const stepUpId = String(
      (challenge['challenge'] as Record<string, unknown>)['id'],
    );
    const verify = await api.call(
      'POST',
      `/v1/step-up/${stepUpId}/verify`,
      { code: String(challenge['code']) },
      nextKey('card-secret-verify'),
    );
    assert.equal(verify.status, 200);

    const session = await api.call(
      'POST',
      `/v1/cards/${String(card['id'])}/secret-session`,
      { stepUpId },
      nextKey('card-secret'),
    );
    assert.equal(session.status, 200);
    const sessionData = session.body['data'] as Record<string, unknown>;
    assert.ok(String(sessionData['widgetUrl']).startsWith('https://'));
    assert.equal('pan' in sessionData, false);
    assert.equal('cvv' in sessionData, false);

    const reuse = await api.call(
      'POST',
      `/v1/cards/${String(card['id'])}/secret-session`,
      { stepUpId },
      nextKey('card-secret-reuse'),
    );
    assert.equal(reuse.status, 401);

    const replaced = await api.call(
      'POST',
      `/v1/cards/${String(card['id'])}/replace`,
      {},
      nextKey('card-replace'),
    );
    assert.equal(replaced.status, 200);
    const replacedData = replaced.body['data'] as Record<string, unknown>;
    assert.equal(
      (replacedData['replaced'] as Record<string, unknown>)['status'],
      'FROZEN',
    );
    assert.equal(
      (replacedData['card'] as Record<string, unknown>)['status'],
      'ACTIVE',
    );

    const newCardId = String(
      (replacedData['card'] as Record<string, unknown>)['id'],
    );
    const limited = await api.call(
      'POST',
      `/v1/cards/${newCardId}/limits`,
      { limitTxnMinor: 10_000 },
      nextKey('card-limit-lower'),
    );
    assert.equal(limited.status, 200);
    assert.equal(
      (limited.body['data'] as Record<string, unknown>)['limitTxnMinor'],
      10_000,
    );

    const tooHigh = await api.call(
      'POST',
      `/v1/cards/${newCardId}/limits`,
      { limitTxnMinor: 30_001 },
      nextKey('card-limit-high'),
    );
    assert.equal(tooHigh.status, 400);

    const cards = await api.call('GET', '/v1/sellers/seller-hamdi/cards');
    assert.equal((cards.body['data'] as unknown[]).length, 2);
  } finally {
    await api.close();
  }
});

test('HTTP: review verdict holds the release until Ops clears the risk', async () => {
  const api = await startApi();
  try {
    await api.call(
      'POST',
      '/v1/sandbox/sellers/seller-hamdi/level',
      { level: 'L3' },
      nextKey('level-risk'),
    );
    const created = await api.call(
      'POST',
      '/v1/orders',
      {
        sellerId: 'seller-hamdi',
        itemTitle: 'High value order',
        unitPriceMinor: 119_000,
        quantity: 1,
        shippingMinor: 1000,
      },
      nextKey('create-risk'),
    );
    const orderId = (created.body['data'] as Record<string, unknown>)[
      'id'
    ] as string;
    const paid = await api.call(
      'POST',
      `/v1/orders/${orderId}/pay`,
      {},
      nextKey('pay-risk'),
    );
    const payment = (paid.body['data'] as Record<string, unknown>)[
      'payment'
    ] as Record<string, unknown>;
    await api.call('POST', `/v1/orders/${orderId}/capture`, {
      chargeRef: payment['chargeRef'],
      signature: payment['signature'],
      amountMinor: 120_000,
      currency: 'EUR',
      timestamp: payment['timestamp'],
    });
    await api.call(
      'POST',
      `/v1/orders/${orderId}/ship`,
      {
        carrier: 'Aramex',
        trackingNumber: 'TN-RISK',
        parcelPhotoId: 'p1',
        receiptPhotoId: 'p2',
      },
      nextKey('ship-risk'),
    );
    await api.call(
      'POST',
      `/v1/orders/${orderId}/deliver`,
      { source: 'CARRIER' },
      nextKey('deliver-risk'),
    );

    const held = await api.call(
      'POST',
      `/v1/orders/${orderId}/confirm`,
      {},
      nextKey('confirm-risk'),
    );
    assert.equal(held.status, 409);
    assert.equal(
      (held.body['error'] as Record<string, unknown>)['code'],
      'RISK_REVIEW_HOLD',
    );

    const queue = await api.call('GET', '/v1/ops/orders');
    assert.ok(
      (queue.body['data'] as Array<Record<string, unknown>>).some(
        (row) => row['id'] === orderId,
      ),
    );

    const cleared = await api.call(
      'POST',
      `/v1/ops/orders/${orderId}/clear-risk`,
      {},
      nextKey('clear-risk'),
    );
    assert.equal(cleared.status, 200);

    const released = await api.call(
      'POST',
      `/v1/orders/${orderId}/release`,
      {},
      nextKey('release-risk'),
    );
    assert.equal(released.status, 200);
    assert.equal(
      (released.body['data'] as Record<string, unknown>)['state'],
      'RELEASED',
    );
  } finally {
    await api.close();
  }
});

test('HTTP: hosted sandbox payment page and three outcomes', async () => {
  const api = await startApi();
  try {
    const outcomes = [
      ['SUCCESS', 'PAID_HELD'],
      ['DECLINE', 'CREATED'],
      ['THREE_DS', 'PAID_HELD'],
    ] as const;
    for (const [outcome, expected] of outcomes) {
      const created = await api.call(
        'POST',
        '/v1/orders',
        {
          sellerId: 'seller-hamdi',
          itemTitle: `Hosted ${outcome}`,
          unitPriceMinor: 7000,
          quantity: 1,
          shippingMinor: 1000,
        },
        nextKey(`hosted-create-${outcome}`),
      );
      const orderId = (created.body['data'] as Record<string, unknown>)[
        'id'
      ] as string;
      const paid = await api.call(
        'POST',
        `/v1/orders/${orderId}/pay`,
        {},
        nextKey(`hosted-pay-${outcome}`),
      );
      const payment = (paid.body['data'] as Record<string, unknown>)[
        'payment'
      ] as Record<string, unknown>;
      const chargeRef = String(payment['chargeRef']);

      const page = await api.text(`/sandbox/pay/${chargeRef}`);
      assert.equal(page.status, 200);
      assert.match(page.body, /SIMULATION/);
      assert.match(page.body, /hosted by the sandbox partner/);
      assert.equal(/4242|card number field|cvv/i.test(page.body), false);

      const completed = await api.call(
        'POST',
        `/sandbox/pay/${chargeRef}/complete`,
        { outcome },
      );
      assert.equal(completed.status, 200);
      const result = completed.body['data'] as Record<string, unknown>;
      assert.equal(
        (result['order'] as Record<string, unknown>)['state'],
        expected,
      );
    }
  } finally {
    await api.close();
  }
});

test('HTTP: non-own-name top-up goes to suspense and Ops can credit it', async () => {
  const api = await startApi();
  try {
    await api.call(
      'POST',
      '/v1/sandbox/sellers/seller-hamdi/level',
      { level: 'L2' },
      nextKey('level-suspense'),
    );
    const topUp = await api.call(
      'POST',
      '/v1/sellers/seller-hamdi/topups',
      { amountMinor: 5000, ownName: false, reference: 'BANK-X' },
      nextKey('suspense-topup'),
    );
    assert.equal(topUp.status, 200);
    const topUpData = topUp.body['data'] as Record<string, unknown>;
    assert.equal(topUpData['status'], 'SUSPENSE');

    const before = await api.call('GET', '/v1/sellers/seller-hamdi/wallet');
    const beforeEur = (
      (before.body['data'] as Record<string, unknown>)['currencies'] as Array<
        Record<string, unknown>
      >
    ).find((row) => row['currency'] === 'EUR');
    assert.equal(beforeEur?.['available'] ?? 0, 0);

    const queue = await api.call('GET', '/v1/ops/topups');
    const queued = queue.body['data'] as Array<Record<string, unknown>>;
    assert.equal(queued.length, 1);

    const resolved = await api.call(
      'POST',
      `/v1/ops/topups/${String(topUpData['topUpId'])}/resolve`,
      { action: 'CREDIT' },
      nextKey('resolve-suspense'),
    );
    assert.equal(resolved.status, 200);
    assert.equal(
      (resolved.body['data'] as Record<string, unknown>)['resolution'],
      'CREDIT',
    );

    const after = await api.call('GET', '/v1/sellers/seller-hamdi/wallet');
    const afterEur = (
      (after.body['data'] as Record<string, unknown>)['currencies'] as Array<
        Record<string, unknown>
      >
    ).find((row) => row['currency'] === 'EUR');
    assert.equal(afterEur?.['available'], 5000);
  } finally {
    await api.close();
  }
});

test('HTTP: Passport generation, public verification and withdrawal', async () => {
  const api = await startApi();
  try {
    const generated = await api.call(
      'POST',
      '/v1/sandbox/sellers/seller-hamdi/passports',
      {
        displayName: 'Hamdi Ben Ali',
        activityType: 'olive_oil',
        governorate: 'Kef',
      },
      nextKey('passport'),
    );
    assert.equal(generated.status, 200);
    const passport = generated.body['data'] as Record<string, unknown>;
    assert.equal(passport['status'], 'VALID');
    assert.equal(
      (passport['snapshot'] as Record<string, unknown>)['transactions'],
      0,
    );

    const verified = await api.call(
      'GET',
      `/v1/passports/verify/${String(passport['verificationCode'])}`,
    );
    assert.equal(verified.status, 200);
    const publicView = verified.body['data'] as Record<string, unknown>;
    assert.equal(publicView['status'], 'VALID');
    assert.equal(publicView['sellerInitials'], 'HB');
    assert.equal('snapshot' in publicView, false);

    const withdrawn = await api.call(
      'POST',
      `/v1/passports/${String(passport['id'])}/withdraw`,
      {},
      nextKey('passport-withdraw'),
    );
    assert.equal(withdrawn.status, 200);
    assert.equal(
      (withdrawn.body['data'] as Record<string, unknown>)['status'],
      'WITHDRAWN',
    );

    const after = await api.call(
      'GET',
      `/v1/passports/verify/${String(passport['verificationCode'])}`,
    );
    assert.equal(
      (after.body['data'] as Record<string, unknown>)['status'],
      'WITHDRAWN',
    );
  } finally {
    await api.close();
  }
});

test('HTTP: in-app 3-D Secure approval and expiry', async () => {
  const api = await startApi();
  try {
    await api.call(
      'POST',
      '/v1/sandbox/sellers/seller-hamdi/level',
      { level: 'L2' },
      nextKey('level-3ds'),
    );
    await api.call(
      'POST',
      '/v1/sellers/seller-hamdi/topups',
      { amountMinor: 50_000, ownName: true },
      nextKey('topup-3ds'),
    );
    const card = await api.call(
      'POST',
      '/v1/sellers/seller-hamdi/cards',
      { currency: 'EUR' },
      nextKey('card-3ds'),
    );
    const cardId = String(
      (card.body['data'] as Record<string, unknown>)['id'],
    );

    const started = await api.call(
      'POST',
      `/v1/cards/${cardId}/authorize-online`,
      {
        amountMinor: 10_000,
        merchantCategory: 'TRAVEL',
        foreignCurrency: 'TND',
      },
      nextKey('3ds-start'),
    );
    assert.equal(started.status, 200);
    const challenge = started.body['data'] as Record<string, unknown>;
    assert.equal(challenge['status'], 'PENDING');
    assert.equal(challenge['feeMinor'], 200);
    assert.equal(challenge['totalMinor'], 10_200);

    const approved = await api.call(
      'POST',
      `/v1/cards/3ds/${String(challenge['id'])}/approve`,
      {},
      nextKey('3ds-approve'),
    );
    assert.equal(approved.status, 200);
    assert.equal(
      (approved.body['data'] as Record<string, unknown>)['status'],
      'AUTHORIZED',
    );

    const expired = await api.call(
      'POST',
      `/v1/cards/${cardId}/authorize-online`,
      { amountMinor: 5000, merchantCategory: 'GROCERY' },
      nextKey('3ds-start-expire'),
    );
    const expiredChallenge = expired.body['data'] as Record<string, unknown>;
    await api.call(
      'POST',
      '/v1/sandbox/advance',
      { minutes: 6 },
      nextKey('3ds-advance'),
    );
    const declined = await api.call(
      'POST',
      `/v1/cards/3ds/${String(expiredChallenge['id'])}/expire`,
      {},
      nextKey('3ds-expire'),
    );
    assert.equal(declined.status, 200);
    assert.equal(
      (declined.body['data'] as Record<string, unknown>)['status'],
      'DECLINED',
    );
    assert.equal(
      (declined.body['data'] as Record<string, unknown>)['declineReason'],
      '3ds_timeout',
    );
  } finally {
    await api.close();
  }
});

test('HTTP: Ops routes require the sandbox X-Ops-Token', async () => {
  const api = await startApi();
  try {
    const missing = await api.call(
      'GET',
      '/v1/ops/orders',
      undefined,
      undefined,
      null,
    );
    assert.equal(missing.status, 401);
    assert.equal(
      (missing.body['error'] as Record<string, unknown>)['code'],
      'OPS_TOKEN_INVALID',
    );

    const wrong = await api.call(
      'GET',
      '/v1/ops/orders',
      undefined,
      undefined,
      'wrong',
    );
    assert.equal(wrong.status, 401);

    const allowed = await api.call('GET', '/v1/ops/orders');
    assert.equal(allowed.status, 200);
  } finally {
    await api.close();
  }
});

test('HTTP: error catalog and no free-text error messages', async () => {
  const api = await startApi();
  try {
    const catalog = await api.call('GET', '/v1/errors');
    assert.equal(catalog.status, 200);
    const entries = catalog.body['data'] as Array<Record<string, unknown>>;
    assert.ok(entries.some((entry) => entry['code'] === 'HELD_FUNDS_NOT_WITHDRAWABLE'));
    assert.ok(entries.some((entry) => entry['code'] === 'LIMIT_PER_ORDER'));

    const invalid = await api.call('POST', '/v1/orders', {
      sellerId: 'seller-hamdi',
    });
    assert.equal(invalid.status, 400);
    const error = invalid.body['error'] as Record<string, unknown>;
    assert.equal(error['code'], 'VALIDATION_FAILED');
    assert.equal(error['messageKey'], 'errors.validation_failed');
    assert.equal('message' in error, false);

    const arabic = await api.call(
      'GET',
      '/v1/errors/HELD_FUNDS_NOT_WITHDRAWABLE?locale=ar-TN',
    );
    assert.equal(arabic.status, 200);
    assert.match(
      (arabic.body['data'] as Record<string, unknown>)['message'] as string,
      /[\u0600-\u06FF]/,
    );

    const french = await api.call(
      'GET',
      '/v1/errors/HELD_FUNDS_NOT_WITHDRAWABLE?locale=fr',
    );
    assert.match(
      (french.body['data'] as Record<string, unknown>)['message'] as string,
      /séquestre|retenu/i,
    );

    const invalidLocale = await api.call(
      'GET',
      '/v1/errors/HELD_FUNDS_NOT_WITHDRAWABLE?locale=xx',
    );
    assert.equal(invalidLocale.status, 400);
  } finally {
    await api.close();
  }
});

test('HTTP: linked account, QR payment and tokenization unavailability', async () => {
  const api = await startApi();
  try {
    await api.call(
      'POST',
      '/v1/sandbox/sellers/seller-hamdi/level',
      { level: 'L2' },
      nextKey('level-linked'),
    );
    await api.call(
      'POST',
      '/v1/sellers/seller-hamdi/topups',
      { amountMinor: 20_000, ownName: true },
      nextKey('topup-linked'),
    );

    const linked = await api.call(
      'POST',
      '/v1/sellers/seller-hamdi/linked-accounts',
      {
        bankName: 'BIAT',
        rib: 'TN59 1234 5678 9012 3456 7890',
        holderName: 'Hamdi Ben Ali',
      },
      nextKey('linked-add'),
    );
    assert.equal(linked.status, 200);
    const account = linked.body['data'] as Record<string, unknown>;
    assert.equal(account['ribLast4'], '7890');

    const verified = await api.call(
      'POST',
      `/v1/linked-accounts/${String(account['id'])}/verify`,
      { nameMatch: 'MATCH' },
      nextKey('linked-verify'),
    );
    assert.equal(
      (verified.body['data'] as Record<string, unknown>)['status'],
      'VERIFIED',
    );

    const qr = await api.call(
      'POST',
      '/v1/sellers/seller-hamdi/qr-payments',
      { amountMinor: 5000, reference: 'POS-1' },
      nextKey('qr-create'),
    );
    assert.equal(qr.status, 200);
    const qrData = qr.body['data'] as Record<string, unknown>;
    assert.equal(qrData['status'], 'PENDING');

    const paid = await api.call(
      'POST',
      `/v1/qr-payments/${String(qrData['id'])}/pay`,
      {},
      nextKey('qr-pay'),
    );
    assert.equal(
      (paid.body['data'] as Record<string, unknown>)['status'],
      'PAID',
    );

    const wallet = await api.call('GET', '/v1/sellers/seller-hamdi/wallet');
    const eur = (
      (wallet.body['data'] as Record<string, unknown>)['currencies'] as Array<
        Record<string, unknown>
      >
    ).find((row) => row['currency'] === 'EUR');
    assert.equal(eur?.['available'], 25_000);

    const card = await api.call(
      'POST',
      '/v1/sellers/seller-hamdi/cards',
      { currency: 'EUR' },
      nextKey('card-for-token'),
    );
    const cardData = card.body['data'] as Record<string, unknown>;
    const tokenize = await api.call(
      'POST',
      `/v1/cards/${String(cardData['id'])}/tokenize`,
      {},
      nextKey('tokenize'),
    );
    assert.equal(tokenize.status, 501);
    assert.equal(
      (tokenize.body['error'] as Record<string, unknown>)['code'],
      'TOKENIZATION_UNAVAILABLE',
    );

    const config = await api.call('GET', '/v1/config');
    const features = (config.body['data'] as Record<string, unknown>)[
      'features'
    ] as Record<string, unknown>;
    assert.equal(features['qrPayments'], true);
    assert.equal(features['tokenization'], false);
    assert.equal(features['realWallets'], false);
  } finally {
    await api.close();
  }
});




