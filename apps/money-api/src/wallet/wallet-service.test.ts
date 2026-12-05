import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDatabase } from '../db/database.js';
import { LedgerRepository } from '../ledger/ledger-repository.js';
import { OrderService } from '../orders/order-service.js';
import { TimerStore } from '../orders/timers.js';
import { Clock } from '../platform/clock.js';
import { DURATION } from '../platform/clock.js';
import { SandboxPartnerAdapter } from '../platform/partner-adapter.js';
import { WalletService } from './wallet-service.js';

const SELLER = 'seller-hamdi';

function setup(): {
  wallet: WalletService;
  orders: OrderService;
  ledger: LedgerRepository;
  clock: Clock;
  db: ReturnType<typeof openDatabase>;
} {
  const db = openDatabase(':memory:');
  const clock = new Clock('ACCELERATED', new Date('2026-12-05T10:00:00Z'));
  const ledger = new LedgerRepository(db);
  const orders = new OrderService(
    db,
    ledger,
    clock,
    new SandboxPartnerAdapter(),
    new TimerStore(db),
  );
  return {
    wallet: new WalletService(db, ledger, clock, orders),
    orders,
    ledger,
    clock,
    db,
  };
}

test('wallet defaults to L1 and refuses a top-up until L2', () => {
  const { wallet } = setup();
  const view = wallet.getSettings(SELLER);
  assert.equal(view.settings.kycLevel, 'L1');
  assert.equal(view.capMinorEur, 100_000);
  assert.equal(view.projectedMinorEur, 0);
  assert.throws(
    () => wallet.topUp(SELLER, { amountMinor: 1000, ownName: true }),
    /L2 or higher/,
  );
});

test('a monthly statement reconciles opening plus lines to closing', () => {
  const { wallet, clock } = setup();
  wallet.setKycLevel(SELLER, 'L2');
  wallet.topUp(SELLER, { amountMinor: 20_000, ownName: true });
  clock.advanceDomain(DURATION.days(31));
  wallet.topUp(SELLER, { amountMinor: 5_000, ownName: true });

  const december = wallet.monthlyStatement(SELLER, '2026-12');
  const decemberEur = (
    december['currencies'] as Array<Record<string, unknown>>
  ).find((row) => row['currency'] === 'EUR');
  assert.equal(decemberEur?.['openingMinor'], 0);
  assert.equal(decemberEur?.['closingMinor'], 20_000);
  assert.equal(decemberEur?.['reconciles'], true);

  const january = wallet.monthlyStatement(SELLER, '2027-01');
  const januaryEur = (
    january['currencies'] as Array<Record<string, unknown>>
  ).find((row) => row['currency'] === 'EUR');
  assert.equal(januaryEur?.['openingMinor'], 20_000);
  assert.equal(januaryEur?.['closingMinor'], 25_000);
  assert.equal(januaryEur?.['reconciles'], true);
  assert.equal((january['lines'] as unknown[]).length, 1);
  assert.throws(
    () => wallet.monthlyStatement(SELLER, '2026-13'),
    /YYYY-MM/,
  );
});

test('an L2 own-name top-up credits AVAILABLE; a mismatch is held', () => {
  const { wallet, ledger } = setup();
  wallet.setKycLevel(SELLER, 'L2');
  const mismatch = wallet.topUp(SELLER, {
    amountMinor: 1000,
    ownName: false,
  });
  assert.equal(mismatch.status, 'SUSPENSE');
  assert.equal(ledger.getBalance('LA-202', SELLER, 'EUR').minor, 0);
  const result = wallet.topUp(SELLER, {
    amountMinor: 20_000,
    ownName: true,
    reference: 'BANK-1',
  });
  assert.equal(result.status, 'CREDITED');
  assert.match(result.topUpId, /^topup_/);
  assert.equal(ledger.getBalance('LA-202', SELLER, 'EUR').minor, 20_000);
  assert.equal(result.settings.projectedMinorEur, 20_000);
  assert.ok(
    wallet.history(SELLER).some((line) => line['type'] === 'P-07a'),
  );
});

test('the L2 balance cap is enforced at top-up', () => {
  const { wallet } = setup();
  wallet.setKycLevel(SELLER, 'L2');
  wallet.topUp(SELLER, { amountMinor: 500_000, ownName: true });
  assert.throws(
    () => wallet.topUp(SELLER, { amountMinor: 100, ownName: true }),
    /wallet cap/,
  );
  const view = wallet.getSettings(SELLER);
  assert.equal(view.projectedMinorEur, 500_000);
  assert.equal(view.remainingMinorEur, 0);
});

test('a cap breach on top-up writes an event and moves no money', () => {
  const { wallet, ledger, db } = setup();
  wallet.setKycLevel(SELLER, 'L2');
  wallet.topUp(SELLER, { amountMinor: 500_000, ownName: true });
  const postingsBefore = ledger.countPostings();
  assert.throws(
    () => wallet.topUp(SELLER, { amountMinor: 100, ownName: true }),
    /wallet cap/,
  );
  assert.equal(ledger.countPostings(), postingsBefore);
  const events = db
    .prepare(
      "SELECT payload_json FROM outbox WHERE event_type = 'wallet.cap.breach'",
    )
    .all() as Array<{ payload_json: string }>;
  assert.equal(events.length, 1);
  const payload = JSON.parse(events[0]!.payload_json) as Record<
    string,
    unknown
  >;
  assert.equal(payload['operation'], 'TOPUP');
  assert.equal(payload['capMinor'], 500_000);
});

test('a release is never blocked by the wallet cap; the view shows zero room', () => {
  const { wallet, orders, ledger } = setup();
  wallet.setKycLevel(SELLER, 'L2');
  wallet.topUp(SELLER, { amountMinor: 495_000, ownName: true });
  const order = orders.createOrder({
    sellerId: SELLER,
    itemTitle: 'Cap release order',
    unitPriceMinor: 7000,
    quantity: 1,
    shippingMinor: 1000,
  });
  const started = orders.startPayment(order.id);
  orders.capture(order.id, {
    chargeRef: started.payment.chargeRef,
    signature: started.payment.signature,
    amountMinor: 8000,
    currency: 'EUR',
    timestamp: started.payment.timestamp,
  });
  orders.ship(order.id, {
    carrier: 'Aramex',
    trackingNumber: 'TN-CAP',
    parcelPhotoId: 'p1',
    receiptPhotoId: 'p2',
  });
  orders.signalDelivery(order.id, 'CARRIER');
  const released = orders.confirm(order.id, 'BUYER');
  assert.equal(released.state, 'RELEASED');

  const view = wallet.walletView(SELLER);
  const eur = (view['currencies'] as Array<Record<string, unknown>>).find(
    (row) => row['currency'] === 'EUR',
  );
  assert.equal(eur?.['available'], 502_680);
  assert.equal(view['capMinorEur'], 500_000);
  assert.equal(view['remainingMinorEur'], 0);
  assert.equal(ledger.integrityCheck().ok, true);
  assert.equal(ledger.coverageCheck('EUR').ok, true);
});

test('a non-own-name top-up goes to suspense, then Ops can credit it', () => {
  const { wallet, ledger } = setup();
  wallet.setKycLevel(SELLER, 'L2');
  const result = wallet.topUp(SELLER, {
    amountMinor: 5000,
    ownName: false,
    reference: 'BANK-X',
  });
  assert.equal(result.status, 'SUSPENSE');
  assert.equal(ledger.getBalance('LA-202', SELLER, 'EUR').minor, 0);
  assert.equal(ledger.getBalance('LA-221', undefined, 'EUR').minor, 5000);
  assert.equal(ledger.getBalance('LA-101', undefined, 'EUR').minor, 5000);
  assert.equal(ledger.coverageCheck('EUR').ok, true);
  assert.equal(wallet.listSuspenseTopUps().length, 1);

  const resolved = wallet.resolveTopUp(result.topUpId, 'CREDIT');
  assert.equal(resolved.status, 'CREDITED');
  assert.equal(resolved.resolution, 'CREDIT');
  assert.equal(ledger.getBalance('LA-202', SELLER, 'EUR').minor, 5000);
  assert.equal(ledger.getBalance('LA-221', undefined, 'EUR').minor, 0);
  assert.equal(ledger.coverageCheck('EUR').ok, true);
  assert.equal(wallet.listSuspenseTopUps().length, 0);
});

test('Ops can return an unmatched top-up without crediting the seller', () => {
  const { wallet, ledger } = setup();
  wallet.setKycLevel(SELLER, 'L2');
  const result = wallet.topUp(SELLER, {
    amountMinor: 5000,
    ownName: false,
  });
  const resolved = wallet.resolveTopUp(result.topUpId, 'RETURN');
  assert.equal(resolved.resolution, 'RETURN');
  assert.equal(ledger.getBalance('LA-202', SELLER, 'EUR').minor, 0);
  assert.equal(ledger.getBalance('LA-221', undefined, 'EUR').minor, 0);
  assert.equal(ledger.getBalance('LA-101', undefined, 'EUR').minor, 0);
  assert.equal(ledger.coverageCheck('EUR').ok, true);
});

test('below L2 the refusal names the upgrade step', () => {
  const { wallet } = setup();
  assert.throws(
    () => wallet.topUp(SELLER, { amountMinor: 1000, ownName: true }),
    /Verify more to reach L2/,
  );
});

test('a EUR quote converts at 3.400 and is single-use', () => {
  const { wallet, ledger } = setup();
  wallet.setKycLevel(SELLER, 'L2');
  wallet.topUp(SELLER, { amountMinor: 20_000, ownName: true });

  const quote = wallet.quoteConversion(SELLER, {
    fromCurrency: 'EUR',
    amountMinor: 5000,
  });
  assert.equal(quote.rateMicro, 3_400_000);
  assert.equal(quote.convertedMinor, 170_000);
  assert.equal(quote.status, 'ACTIVE');

  const result = wallet.executeConversion(SELLER, quote.id);
  assert.equal(result.quote.status, 'USED');
  assert.equal(ledger.getBalance('LA-202', SELLER, 'EUR').minor, 15_000);
  assert.equal(ledger.getBalance('LA-202', SELLER, 'TND').minor, 170_000);
  assert.equal(ledger.getBalance('LA-101', undefined, 'TND').minor, 170_000);
  assert.equal(ledger.coverageCheck('EUR').ok, true);
  assert.equal(ledger.coverageCheck('TND').ok, true);

  assert.throws(
    () => wallet.executeConversion(SELLER, quote.id),
    /already used/,
  );
});

test('a quote older than 30 seconds is refused', () => {
  const { wallet, clock } = setup();
  wallet.setKycLevel(SELLER, 'L2');
  wallet.topUp(SELLER, { amountMinor: 20_000, ownName: true });
  const quote = wallet.quoteConversion(SELLER, {
    fromCurrency: 'EUR',
    amountMinor: 5000,
  });
  clock.advanceDomain(31_000);
  assert.throws(
    () => wallet.executeConversion(SELLER, quote.id),
    /expired/,
  );
});

test('a TND quote converts back to EUR and keeps coverage', () => {
  const { wallet, ledger } = setup();
  wallet.setKycLevel(SELLER, 'L2');
  wallet.topUp(SELLER, { amountMinor: 20_000, ownName: true });
  const first = wallet.quoteConversion(SELLER, {
    fromCurrency: 'EUR',
    amountMinor: 5000,
  });
  wallet.executeConversion(SELLER, first.id);

  const second = wallet.quoteConversion(SELLER, {
    fromCurrency: 'TND',
    amountMinor: 170_000,
  });
  assert.equal(second.convertedMinor, 5000);
  wallet.executeConversion(SELLER, second.id);

  assert.equal(ledger.getBalance('LA-202', SELLER, 'TND').minor, 0);
  assert.equal(ledger.getBalance('LA-202', SELLER, 'EUR').minor, 20_000);
  assert.equal(ledger.getBalance('LA-101', undefined, 'TND').minor, 0);
  assert.equal(ledger.coverageCheck('EUR').ok, true);
  assert.equal(ledger.coverageCheck('TND').ok, true);
});

test('auto-payout runs once per day above the threshold', () => {
  const { wallet, ledger } = setup();
  wallet.setKycLevel(SELLER, 'L2');
  wallet.topUp(SELLER, { amountMinor: 20_000, ownName: true });
  wallet.updateSettings(SELLER, {
    autoPayoutEnabled: true,
    autoPayoutThresholdMinor: 1000,
  });

  const first = wallet.runAutoPayout(SELLER);
  assert.ok('payout' in first);
  assert.equal(first.payout.amountMinor, 19_000);
  assert.equal(ledger.getBalance('LA-202', SELLER, 'EUR').minor, 1000);
  assert.equal(ledger.getBalance('LA-203', SELLER, 'EUR').minor, 19_000);

  const second = wallet.runAutoPayout(SELLER);
  assert.deepEqual(second, { skipped: 'already_ran_today' });
});

test('auto-payout is off by default', () => {
  const { wallet } = setup();
  assert.deepEqual(wallet.runAutoPayout(SELLER), { skipped: 'disabled' });
});

test('a dormant wallet emits one reminder with no balance after 180 days', () => {
  const { wallet, clock, db } = setup();
  wallet.setKycLevel(SELLER, 'L2');
  wallet.topUp(SELLER, { amountMinor: 20_000, ownName: true });
  clock.advanceDomain(DURATION.days(180));

  const first = wallet.runDormantScan();
  assert.deepEqual(first.reminded, [SELLER]);
  const events = db
    .prepare(
      "SELECT payload_json FROM outbox WHERE event_type = 'wallet.dormant.reminder'",
    )
    .all() as Array<{ payload_json: string }>;
  assert.equal(events.length, 1);
  const payload = JSON.parse(events[0]!.payload_json) as Record<
    string,
    unknown
  >;
  assert.equal(payload['sellerId'], SELLER);
  assert.equal('balance' in payload, false);
  assert.equal('balanceMinor' in payload, false);

  assert.deepEqual(wallet.runDormantScan().reminded, []);

  clock.advanceDomain(DURATION.minutes(1));
  wallet.topUp(SELLER, { amountMinor: 100, ownName: true });
  clock.advanceDomain(DURATION.days(180));
  assert.deepEqual(wallet.runDormantScan().reminded, [SELLER]);
});

test('a wallet with no balance is not reminded', () => {
  const { wallet, clock } = setup();
  wallet.getSettings(SELLER);
  clock.advanceDomain(DURATION.days(180));
  assert.deepEqual(wallet.runDormantScan().reminded, []);
});

