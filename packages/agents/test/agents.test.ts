import test from "node:test";
import assert from "node:assert/strict";

import {
  AgentDecisionError,
  AssistantService,
  CollectionsService,
  DisputeHelper,
  KycPrecheck
} from "../src/index.ts";
import type {
  AssistantBackend,
  CollectionsBackend,
  DisputeCase,
  FeeQuote,
  LinkDraftInput
} from "../src/index.ts";
import { ProposalGate } from "../../ai/src/index.ts";

class FakeAssistantBackend implements AssistantBackend {
  quoteFee(totalMinor: number, currency: "EUR" | "TND"): FeeQuote {
    const feeMinor = Math.max(100, Math.round(totalMinor * 0.04));
    return { totalMinor, feeMinor, netMinor: totalMinor - feeMinor, currency };
  }

  quoteLink(input: LinkDraftInput): FeeQuote {
    const total = input.priceMinor * input.quantity + input.shippingMinor;
    return this.quoteFee(total, "EUR");
  }

  getOrder(userId: string, reference: string) {
    return reference === "W-1042"
      ? {
          reference,
          state: "SHIPPED",
          buyerFirstName: "Claire",
          totalMinor: 8000,
          currency: "EUR" as const,
          deadline: "2026-12-14"
        }
      : undefined;
  }

  listOrders() {
    return this.getOrder("seller-1", "W-1042") ? [this.getOrder("seller-1", "W-1042")!] : [];
  }

  getWallet() {
    return { availableMinor: 76_800, heldMinor: 8_000, currency: "EUR" as const };
  }

  getBooks() {
    return { period: "month", incomeMinor: 76_800, expenseMinor: 12_000, currency: "EUR" as const };
  }

  getScores() {
    return { businessHealth: 62, financingReadiness: 55, partial: false };
  }
}

const linkInput: LinkDraftInput = {
  product: "olive oil",
  priceMinor: 7000,
  quantity: 5,
  unit: "litre",
  shippingMinor: 1000,
  country: "France"
};

test("assistant drafts a link with fee and net, not a saved link", () => {
  const gate = new ProposalGate();
  const service = new AssistantService(new FakeAssistantBackend(), gate);
  const result = service.draftLink("seller-1", linkInput);
  assert.equal(result.quote.totalMinor, 36_000);
  assert.equal(result.quote.feeMinor, 1_440);
  assert.equal(result.quote.netMinor, 34_560);
  assert.equal(result.proposal.status, "proposed");
  assert.equal(result.proposal.tool, "create_link_draft");
});

test("assistant draft executes only after confirmation", () => {
  const gate = new ProposalGate();
  const service = new AssistantService(new FakeAssistantBackend(), gate);
  const { proposal } = service.draftLink("seller-1", linkInput);
  assert.equal(service.status(proposal.id, "seller-1"), "proposed");

  const executed = service.confirm(proposal.id, "seller-1", () => ({ linkId: "link-1" }));
  assert.equal(executed.status, "executed");
  assert.deepEqual(executed.result, { linkId: "link-1" });
});

test("assistant refuses a high-value expense without a question", () => {
  const gate = new ProposalGate();
  const service = new AssistantService(new FakeAssistantBackend(), gate);
  assert.throws(
    () =>
      service.draftExpense("seller-1", {
        amountMinor: 1_000_001,
        currency: "TND",
        category: "Raw materials"
      }),
    AgentDecisionError
  );
});

test("assistant reads order, wallet, books, scores and fee", () => {
  const gate = new ProposalGate();
  const service = new AssistantService(new FakeAssistantBackend(), gate);
  assert.equal(service.orderStatus("seller-1", "W-1042").state, "SHIPPED");
  assert.throws(() => service.orderStatus("seller-1", "missing"));
  assert.equal(service.wallet("seller-1").availableMinor, 76_800);
  assert.equal(service.books("seller-1", "month").incomeMinor, 76_800);
  assert.equal(service.scores("seller-1").financingReadiness, 55);
  assert.equal(service.explainFee(8000, "EUR").feeMinor, 320);
});

class FakeCollectionsBackend implements CollectionsBackend {
  listOverdue() {
    const now = new Date("2026-01-10T10:00:00Z");
    return [
      {
        customerId: "c1",
        customerName: "Ali",
        amountMinor: 10_000,
        currency: "TND" as const,
        dueDate: "2026-01-01",
        disputed: false,
        reminderCount: 0
      },
      {
        customerId: "c2",
        customerName: "Sami",
        amountMinor: 5_000,
        currency: "TND" as const,
        dueDate: "2026-01-02",
        disputed: true,
        reminderCount: 0
      },
      {
        customerId: "c3",
        customerName: "Leila",
        amountMinor: 7_000,
        currency: "TND" as const,
        dueDate: "2026-01-03",
        disputed: false,
        reminderCount: 3
      },
      {
        customerId: "c4",
        customerName: "Mounir",
        amountMinor: 8_000,
        currency: "TND" as const,
        dueDate: "2026-01-04",
        disputed: false,
        reminderCount: 1,
        lastReminderAt: new Date(now.getTime() - 24 * 60 * 60 * 1000)
      }
    ];
  }
}

test("collections filters eligibility and creates one batch proposal", () => {
  const gate = new ProposalGate();
  const service = new CollectionsService(new FakeCollectionsBackend(), gate);
  const result = service.prepareBatch("seller-1", {
    now: new Date("2026-01-10T10:00:00Z"),
    localHour: 10,
    templateKey: "reminder.v1"
  });

  assert.equal(result.recipients.length, 1);
  assert.equal(result.recipients[0]?.customerId, "c1");
  assert.equal(result.excluded.length, 3);
  assert.ok(result.proposal);
  assert.equal(result.proposal?.tool, "prepare_reminder_batch");
});

test("collections defers outside the allowed hours", () => {
  const gate = new ProposalGate();
  const service = new CollectionsService(new FakeCollectionsBackend(), gate);
  const result = service.prepareBatch("seller-1", {
    now: new Date("2026-01-10T21:00:00Z"),
    localHour: 21,
    templateKey: "reminder.v1"
  });
  assert.equal(result.recipients.length, 0);
  assert.equal(result.decision?.outcome, "defer");
  assert.equal(result.proposal, undefined);
});

test("collections blocks when the kill switch is on", () => {
  const gate = new ProposalGate();
  const service = new CollectionsService(new FakeCollectionsBackend(), gate);
  const result = service.prepareBatch("seller-1", {
    now: new Date("2026-01-10T10:00:00Z"),
    localHour: 10,
    templateKey: "reminder.v1",
    killSwitch: true
  });
  assert.equal(result.decision?.outcome, "deny");
  assert.equal(result.proposal, undefined);
});

test("collections batch executes only after seller approval", () => {
  const gate = new ProposalGate();
  const service = new CollectionsService(new FakeCollectionsBackend(), gate);
  const result = service.prepareBatch("seller-1", {
    now: new Date("2026-01-10T10:00:00Z"),
    localHour: 10,
    templateKey: "reminder.v1"
  });
  assert.ok(result.proposal);
  const executed = service.confirmBatch(result.proposal!.id, "seller-1", () => ({ sent: 1 }));
  assert.equal(executed.status, "executed");
});

const baseDispute: DisputeCase = {
  id: "dispute-1",
  orderReference: "W-1042",
  reason: "not_received",
  amountMinor: 8000,
  currency: "EUR",
  evidence: {
    trackingPresent: true,
    carrierDelivered: true,
    sellerProof: true,
    buyerPhotos: 1,
    sellerPhotos: 1
  }
};

test("dispute helper recommends release when tracking shows delivery", () => {
  const result = new DisputeHelper().recommend(baseDispute);
  assert.equal(result.recommendation, "release");
  assert.equal(result.confidence, "high");
  assert.equal(result.decision, "recommendation_only");
  assert.equal(result.humanDecides, true);
});

test("dispute helper recommends refund when tracking is missing", () => {
  const result = new DisputeHelper().recommend({
    ...baseDispute,
    evidence: { ...baseDispute.evidence, trackingPresent: false, carrierDelivered: false }
  });
  assert.equal(result.recommendation, "refund");
  assert.ok(result.missingEvidence.includes("tracking number"));
});

test("dispute helper handles changed mind through seller policy", () => {
  const result = new DisputeHelper().recommend({ ...baseDispute, reason: "changed_mind" });
  assert.equal(result.recommendation, "seller_policy");
});

test("KYC pre-check likely approves a clean file but never decides", () => {
  const result = new KycPrecheck().check({
    documentType: "id_card",
    idFrontQuality: "good",
    idBackQuality: "good",
    selfieQuality: "good",
    nameMatchesId: true,
    nameMatchesRib: true,
    idExpiryValid: true
  });
  assert.equal(result.recommendation, "likely_approve");
  assert.equal(result.humanDecides, true);
  assert.equal(result.readsImages, false);
  assert.equal(result.checks.length, 7);
});

test("KYC pre-check asks for a retake on blurry or mismatched files", () => {
  const result = new KycPrecheck().check({
    documentType: "id_card",
    idFrontQuality: "blurry",
    idBackQuality: "good",
    selfieQuality: "good",
    nameMatchesId: false,
    nameMatchesRib: true,
    idExpiryValid: true
  });
  assert.equal(result.recommendation, "retake");
  assert.ok(result.checks.some((check) => check.status === "fail"));
});
