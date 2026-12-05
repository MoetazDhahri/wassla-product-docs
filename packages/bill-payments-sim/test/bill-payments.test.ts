import test from "node:test";
import assert from "node:assert/strict";

import {
  BillPaymentSimulator,
  IdempotencyConflictError
} from "../src/index.ts";
import type { Bill, Biller, Mandate } from "../src/index.ts";

const seller = "seller-1";
const biller: Biller = {
  id: "biller-steg",
  name: "STEG",
  category: "utility",
  accountRefMasked: "**** 1234",
  verified: true
};

const baseNow = new Date("2026-01-10T10:00:00Z");
let now = new Date(baseNow);
let sequence = 0;

function newSim(balance = 100_000): BillPaymentSimulator {
  now = new Date(baseNow);
  sequence = 0;
  return new BillPaymentSimulator({
    now: () => now,
    balances: { EUR: balance, TND: balance }
  });
}

function mandate(sim: BillPaymentSimulator, overrides: Partial<Parameters<BillPaymentSimulator["createMandate"]>[0]> = {}): Mandate {
  return sim.createMandate({
    sellerId: seller,
    currencies: ["EUR"],
    billers: [biller],
    categories: ["utility"],
    perPaymentCapMinor: 5_000,
    dailyCapMinor: 10_000,
    monthlyCapMinor: 50_000,
    maxPaymentsPerDay: 5,
    stepUpThresholdMinor: 10_000,
    firstPaymentStepUp: false,
    expiresAt: new Date("2026-02-10T10:00:00Z"),
    ...overrides
  });
}

function makeBill(overrides: Partial<Bill> = {}): Bill {
  sequence += 1;
  return {
    id: `bill-${sequence}`,
    sellerId: seller,
    billerId: biller.id,
    amountMinor: 3_000,
    currency: "EUR",
    dueDate: new Date("2026-01-20T10:00:00Z"),
    invoiceRef: `INV-${sequence}`,
    ...overrides
  };
}

test("creates a valid active mandate", () => {
  const sim = newSim();
  const created = mandate(sim);
  assert.equal(created.status, "active");
  assert.equal(created.version, 1);
  assert.equal(created.source, "AVAILABLE");
  assert.equal(sim.getMandate(created.id)?.status, "active");
});

test("rejects unverified billers and invalid caps", () => {
  const sim = newSim();
  assert.throws(() =>
    mandate(sim, { billers: [{ ...biller, verified: false }] })
  );
  assert.throws(() => mandate(sim, { perPaymentCapMinor: 0 }));
  assert.throws(() => mandate(sim, { perPaymentCapMinor: 6_000, dailyCapMinor: 5_000 }));
  assert.throws(() => mandate(sim, { maxPaymentsPerDay: 0 }));
});

test("blocks when there is no mandate", () => {
  const sim = newSim();
  const payment = sim.payBill({
    sellerId: seller,
    mandateId: "missing",
    bill: makeBill(),
    idempotencyKey: "key-1"
  });
  assert.equal(payment.status, "blocked");
  assert.ok(payment.reasons.some((reason) => reason.includes("no mandate")));
  assert.equal(sim.getBalance("EUR"), 100_000);
});

test("blocks after the mandate is revoked", () => {
  const sim = newSim();
  const created = mandate(sim);
  sim.revokeMandate(created.id, seller);
  const payment = sim.payBill({
    sellerId: seller,
    mandateId: created.id,
    bill: makeBill(),
    idempotencyKey: "key-1"
  });
  assert.equal(payment.status, "blocked");
  assert.ok(payment.reasons.some((reason) => reason.includes("revoked")));
});

test("blocks after the mandate expires", () => {
  const sim = newSim();
  const created = mandate(sim, { expiresAt: new Date("2026-01-11T10:00:00Z") });
  now = new Date("2026-01-12T10:00:00Z");
  const payment = sim.payBill({
    sellerId: seller,
    mandateId: created.id,
    bill: makeBill(),
    idempotencyKey: "key-1"
  });
  assert.equal(payment.status, "blocked");
  assert.ok(payment.reasons.some((reason) => reason.includes("expired")));
});

test("blocks a biller or category outside the mandate", () => {
  const sim = newSim();
  const created = mandate(sim, { categories: ["own_bank"] });

  const unknownBiller = sim.payBill({
    sellerId: seller,
    mandateId: created.id,
    bill: makeBill({ billerId: "biller-other" }),
    idempotencyKey: "key-biller"
  });
  assert.equal(unknownBiller.status, "blocked");
  assert.ok(unknownBiller.reasons.some((reason) => reason.includes("not in the mandate")));

  const blockedCategory = sim.payBill({
    sellerId: seller,
    mandateId: created.id,
    bill: makeBill({ billerId: biller.id }),
    idempotencyKey: "key-category"
  });
  assert.equal(blockedCategory.status, "blocked");
  assert.ok(blockedCategory.reasons.some((reason) => reason.includes("category")));
});

test("blocks a currency outside the mandate and insufficient AVAILABLE", () => {
  const sim = newSim(1_000);
  const created = mandate(sim);
  const wrongCurrency = sim.payBill({
    sellerId: seller,
    mandateId: created.id,
    bill: makeBill({ currency: "TND" }),
    idempotencyKey: "key-currency"
  });
  assert.equal(wrongCurrency.status, "blocked");

  const noFunds = sim.payBill({
    sellerId: seller,
    mandateId: created.id,
    bill: makeBill({ amountMinor: 2_000 }),
    idempotencyKey: "key-funds"
  });
  assert.equal(noFunds.status, "blocked");
  assert.ok(noFunds.reasons.some((reason) => reason.includes("insufficient")));
});

test("executes an in-mandate payment once and writes a receipt and audit", () => {
  const sim = newSim();
  const created = mandate(sim);
  const payment = sim.payBill({
    sellerId: seller,
    mandateId: created.id,
    bill: makeBill({ amountMinor: 3_000 }),
    idempotencyKey: "key-1"
  });

  assert.equal(payment.status, "paid");
  assert.ok(payment.receiptId?.startsWith("RCPT-"));
  assert.equal(sim.getBalance("EUR"), 97_000);
  assert.ok(sim.getAudit().some((entry) => entry.action === "bill_payment_paid"));
});

test("idempotency returns the same payment and debits once", () => {
  const sim = newSim();
  const created = mandate(sim);
  const bill = makeBill({ amountMinor: 3_000 });

  const first = sim.payBill({
    sellerId: seller,
    mandateId: created.id,
    bill,
    idempotencyKey: "same-key"
  });
  const second = sim.payBill({
    sellerId: seller,
    mandateId: created.id,
    bill,
    idempotencyKey: "same-key"
  });

  assert.equal(first.id, second.id);
  assert.equal(sim.getBalance("EUR"), 97_000);
});

test("reusing an idempotency key for another bill throws", () => {
  const sim = newSim();
  const created = mandate(sim);
  sim.payBill({
    sellerId: seller,
    mandateId: created.id,
    bill: makeBill(),
    idempotencyKey: "key-1"
  });
  assert.throws(
    () =>
      sim.payBill({
        sellerId: seller,
        mandateId: created.id,
        bill: makeBill(),
        idempotencyKey: "key-1"
      }),
    IdempotencyConflictError
  );
});

test("a duplicate bill with a different key returns the first payment", () => {
  const sim = newSim();
  const created = mandate(sim);
  const bill = makeBill();
  const first = sim.payBill({
    sellerId: seller,
    mandateId: created.id,
    bill,
    idempotencyKey: "key-1"
  });
  const second = sim.payBill({
    sellerId: seller,
    mandateId: created.id,
    bill,
    idempotencyKey: "key-2"
  });
  assert.equal(first.id, second.id);
  assert.equal(sim.getBalance("EUR"), 97_000);
});

test("a payment above the per-payment cap requires step-up, then executes", () => {
  const sim = newSim();
  const created = mandate(sim, { perPaymentCapMinor: 2_000, dailyCapMinor: 10_000 });
  const payment = sim.payBill({
    sellerId: seller,
    mandateId: created.id,
    bill: makeBill({ amountMinor: 3_000 }),
    idempotencyKey: "key-1"
  });
  assert.equal(payment.status, "step_up_required");
  assert.equal(sim.getBalance("EUR"), 100_000);

  const confirmed = sim.confirmStepUp(payment.id, seller);
  assert.equal(confirmed.status, "paid");
  assert.equal(sim.getBalance("EUR"), 97_000);
});

test("a step-up still blocks when the account is frozen at confirmation", () => {
  const sim = newSim();
  const created = mandate(sim, { perPaymentCapMinor: 2_000, dailyCapMinor: 10_000 });
  const payment = sim.payBill({
    sellerId: seller,
    mandateId: created.id,
    bill: makeBill({ amountMinor: 3_000 }),
    idempotencyKey: "key-1"
  });
  assert.equal(payment.status, "step_up_required");

  const confirmed = sim.confirmStepUp(payment.id, seller, { accountFrozen: true });
  assert.equal(confirmed.status, "blocked");
  assert.equal(sim.getBalance("EUR"), 100_000);
});

test("the first payment to a biller requires step-up", () => {
  const sim = newSim();
  const created = mandate(sim, { firstPaymentStepUp: true });
  const first = sim.payBill({
    sellerId: seller,
    mandateId: created.id,
    bill: makeBill({ amountMinor: 3_000 }),
    idempotencyKey: "key-1"
  });
  assert.equal(first.status, "step_up_required");
  assert.equal(sim.confirmStepUp(first.id, seller).status, "paid");

  const second = sim.payBill({
    sellerId: seller,
    mandateId: created.id,
    bill: makeBill({ amountMinor: 3_000 }),
    idempotencyKey: "key-2"
  });
  assert.equal(second.status, "paid");
});

test("an amount above the step-up threshold requires step-up", () => {
  const sim = newSim();
  const created = mandate(sim, {
    stepUpThresholdMinor: 2_000,
    firstPaymentStepUp: false
  });
  const payment = sim.payBill({
    sellerId: seller,
    mandateId: created.id,
    bill: makeBill({ amountMinor: 3_000 }),
    idempotencyKey: "key-1"
  });
  assert.equal(payment.status, "step_up_required");
});

test("daily and monthly caps block, not step up", () => {
  const sim = newSim();
  const created = mandate(sim, {
    perPaymentCapMinor: 3_000,
    dailyCapMinor: 5_000,
    monthlyCapMinor: 5_000,
    firstPaymentStepUp: false
  });
  assert.equal(
    sim.payBill({
      sellerId: seller,
      mandateId: created.id,
      bill: makeBill({ amountMinor: 3_000 }),
      idempotencyKey: "key-1"
    }).status,
    "paid"
  );

  const daily = sim.payBill({
    sellerId: seller,
    mandateId: created.id,
    bill: makeBill({ amountMinor: 3_000 }),
    idempotencyKey: "key-2"
  });
  assert.equal(daily.status, "blocked");
  assert.ok(daily.reasons.some((reason) => reason.includes("daily cap")));

  now = new Date("2026-01-11T10:00:00Z");
  const monthly = sim.payBill({
    sellerId: seller,
    mandateId: created.id,
    bill: makeBill({ amountMinor: 3_000 }),
    idempotencyKey: "key-3"
  });
  assert.equal(monthly.status, "blocked");
  assert.ok(monthly.reasons.some((reason) => reason.includes("monthly cap")));
});

test("the maximum payments per day blocks", () => {
  const sim = newSim();
  const created = mandate(sim, { maxPaymentsPerDay: 1, firstPaymentStepUp: false });
  assert.equal(
    sim.payBill({
      sellerId: seller,
      mandateId: created.id,
      bill: makeBill(),
      idempotencyKey: "key-1"
    }).status,
    "paid"
  );
  const second = sim.payBill({
    sellerId: seller,
    mandateId: created.id,
    bill: makeBill(),
    idempotencyKey: "key-2"
  });
  assert.equal(second.status, "blocked");
  assert.ok(second.reasons.some((reason) => reason.includes("per day")));
});

test("risk, freeze and kill switch block", () => {
  const sim = newSim();
  const created = mandate(sim);

  assert.equal(
    sim.payBill({
      sellerId: seller,
      mandateId: created.id,
      bill: makeBill(),
      idempotencyKey: "risk",
      context: { riskBlocked: true }
    }).status,
    "blocked"
  );
  assert.equal(
    sim.payBill({
      sellerId: seller,
      mandateId: created.id,
      bill: makeBill(),
      idempotencyKey: "frozen",
      context: { accountFrozen: true }
    }).status,
    "blocked"
  );

  sim.setKillSwitch(true);
  assert.equal(
    sim.payBill({
      sellerId: seller,
      mandateId: created.id,
      bill: makeBill(),
      idempotencyKey: "kill"
    }).status,
    "blocked"
  );
});

test("a verified amount mismatch requires step-up", () => {
  const sim = newSim();
  const created = mandate(sim, { stepUpThresholdMinor: 10_000 });
  const payment = sim.payBill({
    sellerId: seller,
    mandateId: created.id,
    bill: makeBill({ amountMinor: 3_000, verifiedAmountMinor: 2_500 }),
    idempotencyKey: "key-1"
  });
  assert.equal(payment.status, "step_up_required");
  assert.equal(sim.confirmStepUp(payment.id, seller).status, "paid");
});

test("own-bank transfers are allowed when the mandate includes them", () => {
  const sim = newSim();
  const ownBank: Biller = {
    id: "biller-rib",
    name: "My bank",
    category: "own_bank",
    accountRefMasked: "**** 9876",
    verified: true
  };
  const created = mandate(sim, {
    billers: [ownBank],
    categories: ["own_bank"],
    firstPaymentStepUp: false
  });
  const payment = sim.payBill({
    sellerId: seller,
    mandateId: created.id,
    bill: makeBill({ billerId: ownBank.id, amountMinor: 2_000 }),
    idempotencyKey: "key-1"
  });
  assert.equal(payment.status, "paid");
  assert.equal(sim.getBalance("EUR"), 98_000);
});
