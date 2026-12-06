import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LimitExceededError, StepUpRequiredError, TokenizationUnavailableError } from '@wassla/domain';
import { APP_CONFIG } from '../platform/config.js';
import { CardService } from './card-service.js';
import { openDatabase } from '../db/database.js';
import { LedgerRepository } from '../ledger/ledger-repository.js';
import { OrderService } from '../orders/order-service.js';
import { TimerStore } from '../orders/timers.js';
import { Clock } from '../platform/clock.js';
import { SandboxPartnerAdapter } from '../platform/partner-adapter.js';
import { StepUpService } from '../platform/step-up.js';
import { WalletService } from '../wallet/wallet-service.js';

const SELLER = 'seller-hamdi';

function setup(topUpMinor = 50_000): {
  cards: CardService;
  wallet: WalletService;
  ledger: LedgerRepository;
  clock: Clock;
  stepUp: StepUpService;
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
  const wallet = new WalletService(db, ledger, clock, orders);
  wallet.setKycLevel(SELLER, 'L2');
  wallet.topUp(SELLER, { amountMinor: topUpMinor, ownName: true });
  const stepUp = new StepUpService(db, clock);
  return {
    cards: new CardService(db, ledger, clock, stepUp),
    wallet,
    ledger,
    clock,
    stepUp,
    db,
  };
}

test('cards need L2; one open card per currency; no secrets are stored', () => {
  const { cards } = setup();
  const card = cards.issueCard(SELLER, 'EUR');
  assert.equal(card.status, 'ACTIVE');
  assert.match(card.last4, /^\d{4}$/);
  assert.match(card.partnerCardRef, /^sbx_card_/);
  assert.equal('pan' in card, false);
  assert.throws(() => cards.issueCard(SELLER, 'EUR'), /one active/);

  const l1db = openDatabase(':memory:');
  const l1cards = new CardService(
    l1db,
    new LedgerRepository(l1db),
    new Clock('ACCELERATED', new Date('2026-12-05T10:00:00Z')),
    new StepUpService(
      l1db,
      new Clock('ACCELERATED', new Date('2026-12-05T10:00:00Z')),
    ),
  );
  assert.throws(
    () => l1cards.issueCard('seller-l1', 'EUR'),
    LimitExceededError,
  );
});

test('authorization holds AVAILABLE; settlement pays and returns the rest', () => {
  const { cards, ledger } = setup();
  const card = cards.issueCard(SELLER, 'EUR');

  const authorization = cards.authorize(card.id, {
    amountMinor: 20_000,
    merchantCategory: 'GROCERY',
  });
  assert.equal(authorization.status, 'AUTHORIZED');
  assert.equal(ledger.getBalance('LA-202', SELLER, 'EUR').minor, 30_000);
  assert.equal(ledger.getBalance('LA-206', SELLER, 'EUR').minor, 20_000);

  const settled = cards.settle(authorization.id, 18_000);
  assert.equal(settled.status, 'SETTLED');
  assert.equal(settled.settledMinor, 18_000);
  assert.equal(ledger.getBalance('LA-206', SELLER, 'EUR').minor, 0);
  assert.equal(ledger.getBalance('LA-202', SELLER, 'EUR').minor, 32_000);
  assert.equal(ledger.getBalance('LA-101', undefined, 'EUR').minor, 32_000);
  assert.equal(ledger.coverageCheck('EUR').ok, true);
});

test('a merchant refund returns money and emits card.spend.reversed', () => {
  const { cards, ledger, db } = setup();
  const card = cards.issueCard(SELLER, 'EUR');
  const authorization = cards.authorize(card.id, {
    amountMinor: 20_000,
    merchantCategory: 'GROCERY',
  });
  cards.settle(authorization.id, 18_000);

  const partial = cards.refundSettlement(authorization.id, {
    amountMinor: 5_000,
    refundRef: 'partner-refund-1',
  });
  assert.equal(partial.refundedMinor, 5_000);
  assert.equal(ledger.getBalance('LA-202', SELLER, 'EUR').minor, 37_000);
  assert.equal(ledger.getBalance('LA-101', undefined, 'EUR').minor, 37_000);

  // The same partner refund reference is idempotent.
  const replay = cards.refundSettlement(authorization.id, {
    amountMinor: 5_000,
    refundRef: 'partner-refund-1',
  });
  assert.equal(replay.refundedMinor, 5_000);
  assert.equal(ledger.getBalance('LA-202', SELLER, 'EUR').minor, 37_000);

  const full = cards.refundSettlement(authorization.id);
  assert.equal(full.refundedMinor, 18_000);
  assert.equal(ledger.getBalance('LA-202', SELLER, 'EUR').minor, 50_000);
  assert.equal(ledger.getBalance('LA-101', undefined, 'EUR').minor, 50_000);

  assert.throws(
    () => cards.refundSettlement(authorization.id, { amountMinor: 1 }),
    /unrefunded settled amount/,
  );

  const events = db
    .prepare(
      "SELECT payload_json FROM outbox WHERE event_type = 'card.spend.reversed'",
    )
    .all() as Array<{ payload_json: string }>;
  assert.equal(events.length, 2);
  const payload = JSON.parse(events[0]!.payload_json) as Record<
    string,
    unknown
  >;
  assert.equal(payload['amountMinor'], 5_000);
  assert.equal(payload['merchantCategory'], 'GROCERY');
  assert.equal(ledger.integrityCheck().ok, true);
  assert.equal(ledger.coverageCheck('EUR').ok, true);
});

test('expired authorizations return the hold', () => {
  const { cards, ledger } = setup();
  const card = cards.issueCard(SELLER, 'EUR');
  const authorization = cards.authorize(card.id, {
    amountMinor: 10_000,
    merchantCategory: 'GROCERY',
  });
  assert.equal(ledger.getBalance('LA-202', SELLER, 'EUR').minor, 40_000);
  const expired = cards.expire(authorization.id);
  assert.equal(expired.status, 'EXPIRED');
  assert.equal(ledger.getBalance('LA-206', SELLER, 'EUR').minor, 0);
  assert.equal(ledger.getBalance('LA-202', SELLER, 'EUR').minor, 50_000);
});

test('transaction and monthly limits decline with a reason', () => {
  const { cards } = setup(150_000);
  const card = cards.issueCard(SELLER, 'EUR');

  const overTransaction = cards.authorize(card.id, {
    amountMinor: 40_000,
    merchantCategory: 'GROCERY',
  });
  assert.equal(overTransaction.status, 'DECLINED');
  assert.equal(overTransaction.declineReason, 'limit_per_transaction');

  const first = cards.authorize(card.id, {
    amountMinor: 30_000,
    merchantCategory: 'GROCERY',
  });
  cards.settle(first.id, 30_000);
  const second = cards.authorize(card.id, {
    amountMinor: 30_000,
    merchantCategory: 'GROCERY',
  });
  cards.settle(second.id, 30_000);
  const third = cards.authorize(card.id, {
    amountMinor: 30_000,
    merchantCategory: 'GROCERY',
  });
  cards.settle(third.id, 30_000);
  const overMonth = cards.authorize(card.id, {
    amountMinor: 20_000,
    merchantCategory: 'GROCERY',
  });
  assert.equal(overMonth.status, 'DECLINED');
  assert.equal(overMonth.declineReason, 'limit_monthly');
});

test('blocked categories, insufficient funds and a frozen card decline', () => {
  const { cards } = setup();
  const card = cards.issueCard(SELLER, 'EUR');

  const blocked = cards.authorize(card.id, {
    amountMinor: 1000,
    merchantCategory: 'GAMBLING',
  });
  assert.equal(blocked.declineReason, 'blocked_category');

  const tooHigh = cards.authorize(card.id, {
    amountMinor: 30_000,
    merchantCategory: 'GROCERY',
  });
  assert.equal(tooHigh.status, 'AUTHORIZED');
  const noFunds = cards.authorize(card.id, {
    amountMinor: 30_000,
    merchantCategory: 'GROCERY',
  });
  assert.equal(noFunds.declineReason, 'insufficient_funds');

  cards.freeze(card.id);
  const frozen = cards.authorize(card.id, {
    amountMinor: 1000,
    merchantCategory: 'GROCERY',
  });
  assert.equal(frozen.declineReason, 'card_not_active');
});

test('terminating a card expires open holds', () => {
  const { cards, ledger } = setup();
  const card = cards.issueCard(SELLER, 'EUR');
  const authorization = cards.authorize(card.id, {
    amountMinor: 10_000,
    merchantCategory: 'GROCERY',
  });
  const terminated = cards.terminate(card.id);
  assert.equal(terminated.status, 'TERMINATED');
  assert.equal(cards.listAuthorizations(card.id)[0]?.status, 'EXPIRED');
  assert.equal(ledger.getBalance('LA-206', SELLER, 'EUR').minor, 0);
  assert.equal(ledger.getBalance('LA-202', SELLER, 'EUR').minor, 50_000);
});

test('replacing a lost card freezes it and issues a new one', () => {
  const { cards } = setup();
  const old = cards.issueCard(SELLER, 'EUR');
  const result = cards.replace(old.id);

  assert.equal(result.replaced.status, 'FROZEN');
  assert.equal(result.card.status, 'ACTIVE');
  assert.notEqual(result.card.id, old.id);
  assert.equal(result.card.currency, 'EUR');
  assert.equal(cards.listCards(SELLER).length, 2);

  const declined = cards.authorize(old.id, {
    amountMinor: 1000,
    merchantCategory: 'GROCERY',
  });
  assert.equal(declined.status, 'DECLINED');
  assert.equal(declined.declineReason, 'card_not_active');
});

test('card limits can be lowered and never raised above the level cap', () => {
  const { cards } = setup();
  const card = cards.issueCard(SELLER, 'EUR');
  const lowered = cards.updateLimits(card.id, { limitTxnMinor: 10_000 });
  assert.equal(lowered.limitTxnMinor, 10_000);
  assert.equal(lowered.limitMonthMinor, 100_000);

  assert.throws(
    () => cards.updateLimits(card.id, { limitTxnMinor: 30_001 }),
    /level limit/,
  );

  const raised = cards.updateLimits(card.id, { limitTxnMinor: 20_000 });
  assert.equal(raised.limitTxnMinor, 20_000);
});

test('the secret session needs a single-use CARD_REVEAL step-up', () => {
  const { cards, stepUp } = setup();
  const card = cards.issueCard(SELLER, 'EUR');
  assert.throws(() => cards.secretSession(card.id), StepUpRequiredError);

  const { challenge, code } = stepUp.request(SELLER, 'CARD_REVEAL');
  stepUp.verify(challenge.id, code);
  const session = cards.secretSession(card.id, challenge.id);
  assert.match(session.widgetUrl, /^https:\/\/sandbox\.partner\.example\//);
  assert.equal('pan' in session, false);
  assert.equal('cvv' in session, false);

  // The proof is consumed: the same token cannot reopen the widget.
  assert.throws(
    () => cards.secretSession(card.id, challenge.id),
    StepUpRequiredError,
  );
});

test('wallet-pay tokenization fails closed in the sandbox', () => {
  const { cards } = setup();
  const card = cards.issueCard(SELLER, 'EUR');
  assert.throws(
    () => cards.tokenize(card.id),
    TokenizationUnavailableError,
  );
});

test('an online payment holds only after in-app 3-D Secure approval', () => {
  const { cards, ledger } = setup();
  const card = cards.issueCard(SELLER, 'EUR');
  const challenge = cards.authorizeOnline(card.id, {
    amountMinor: 5000,
    merchantCategory: 'GROCERY',
  });
  assert.equal(challenge.status, 'PENDING');
  assert.equal(challenge.feeMinor, 0);
  assert.equal(ledger.getBalance('LA-206', SELLER, 'EUR').minor, 0);
  assert.equal(ledger.getBalance('LA-202', SELLER, 'EUR').minor, 50_000);

  const authorization = cards.approveThreeDS(challenge.id);
  assert.equal(authorization.status, 'AUTHORIZED');
  assert.equal(cards.getThreeDS(challenge.id).status, 'APPROVED');
  assert.equal(ledger.getBalance('LA-206', SELLER, 'EUR').minor, 5000);
  assert.equal(ledger.getBalance('LA-202', SELLER, 'EUR').minor, 45_000);
});

test('3-D Secure expires and declines when nobody approves', () => {
  const { cards, ledger, clock } = setup();
  const card = cards.issueCard(SELLER, 'EUR');
  const challenge = cards.authorizeOnline(card.id, {
    amountMinor: 5000,
    merchantCategory: 'GROCERY',
  });
  clock.advanceDomain(APP_CONFIG.cardThreeDsWindowMs + 1000);
  const declined = cards.expireThreeDS(challenge.id);
  assert.equal(declined.status, 'DECLINED');
  assert.equal(declined.declineReason, '3ds_timeout');
  assert.equal(cards.getThreeDS(challenge.id).status, 'EXPIRED');
  assert.equal(ledger.getBalance('LA-206', SELLER, 'EUR').minor, 0);
});

test('a buyer decline writes a declined authorization', () => {
  const { cards, ledger } = setup();
  const card = cards.issueCard(SELLER, 'EUR');
  const challenge = cards.authorizeOnline(card.id, {
    amountMinor: 5000,
    merchantCategory: 'GROCERY',
  });
  const declined = cards.declineThreeDS(challenge.id);
  assert.equal(declined.status, 'DECLINED');
  assert.equal(declined.declineReason, '3ds_declined');
  assert.equal(cards.getThreeDS(challenge.id).status, 'DECLINED');
  assert.equal(ledger.getBalance('LA-206', SELLER, 'EUR').minor, 0);
});

test('a foreign-currency 3DS challenge exposes rate and fee', () => {
  const { cards, ledger } = setup();
  const card = cards.issueCard(SELLER, 'EUR');
  const challenge = cards.authorizeOnline(card.id, {
    amountMinor: 10_000,
    merchantCategory: 'TRAVEL',
    foreignCurrency: 'TND',
  });
  assert.equal(challenge.rateMicro, APP_CONFIG.cardFxRateMicro);
  assert.equal(challenge.feeBps, APP_CONFIG.cardFxFeeBps);
  assert.equal(challenge.feeMinor, 200);
  assert.equal(challenge.totalMinor, 10_200);

  const authorization = cards.approveThreeDS(challenge.id);
  assert.equal(authorization.status, 'AUTHORIZED');
  assert.equal(ledger.getBalance('LA-206', SELLER, 'EUR').minor, 10_200);
});
