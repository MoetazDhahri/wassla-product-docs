import test from "node:test";
import assert from "node:assert/strict";

import {
  AssistantService,
  VoiceAssistant
} from "../src/index.ts";
import type { AssistantBackend, FeeQuote, LinkDraftInput } from "../src/index.ts";
import { MemoryStore, ProposalGate } from "../../ai/src/index.ts";
import {
  DisabledSpeechProvider,
  FakeSpeechProvider,
  VoicePipeline
} from "../../voice/src/index.ts";

class FakeBackend implements AssistantBackend {
  quoteFee(totalMinor: number, currency: "EUR" | "TND"): FeeQuote {
    const feeMinor = Math.max(100, Math.round(totalMinor * 0.04));
    return { totalMinor, feeMinor, netMinor: totalMinor - feeMinor, currency };
  }

  quoteLink(input: LinkDraftInput): FeeQuote {
    return this.quoteFee(input.priceMinor * input.quantity + input.shippingMinor, "EUR");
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
    return [];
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

const now = new Date("2026-01-10T10:00:00Z");

function setup() {
  const gate = new ProposalGate();
  const assistant = new AssistantService(new FakeBackend(), gate);
  return { gate, assistant };
}

test("voice assistant turns a link sentence into a draft proposal", () => {
  const { assistant } = setup();
  const voice = new VoiceAssistant(assistant, undefined, { now });
  const result = voice.handleText(
    "seller-1",
    "create a link for 5 litres of olive oil at 70 euros with 10 euros shipping to France"
  );
  assert.equal(result.outcome, "proposal");
  if (result.outcome === "proposal") {
    assert.equal(result.proposal.tool, "create_link_draft");
    assert.equal(result.quote?.totalMinor, 36_000);
    assert.equal(result.quote?.feeMinor, 1_440);
  }
});

test("voice assistant turns a sale and an expense into proposals", () => {
  const { assistant } = setup();
  const voice = new VoiceAssistant(assistant, undefined, { now });

  const sale = voice.handleText("seller-1", "record a sale of 150 dinars to Ali");
  assert.equal(sale.outcome, "proposal");
  if (sale.outcome === "proposal") assert.equal(sale.proposal.tool, "log_income");

  const expense = voice.handleText("seller-1", "record an expense of 40 euros for packaging");
  assert.equal(expense.outcome, "proposal");
  if (expense.outcome === "proposal") assert.equal(expense.proposal.tool, "log_expense");
});

test("voice assistant reads order status and fee without a proposal", () => {
  const { assistant } = setup();
  const voice = new VoiceAssistant(assistant, undefined, { now });

  const status = voice.handleText("seller-1", "where is order W-1042");
  assert.equal(status.outcome, "read");
  if (status.outcome === "read") assert.equal(status.order?.state, "SHIPPED");

  const fee = voice.handleText("seller-1", "explain the fee on 80 euros");
  assert.equal(fee.outcome, "read");
  if (fee.outcome === "read") assert.equal(fee.quote?.feeMinor, 320);
});

test("voice assistant asks for missing fields instead of guessing", () => {
  const { assistant } = setup();
  const voice = new VoiceAssistant(assistant, undefined, { now });
  const result = voice.handleText("seller-1", "create a link for olive oil");
  assert.equal(result.outcome, "needs_clarification");
  if (result.outcome === "needs_clarification") {
    assert.ok(result.missing.includes("amount"));
    assert.ok(result.missing.includes("shipping"));
  }
});

test("voice assistant blocks a policy decision", () => {
  const { assistant } = setup();
  const voice = new VoiceAssistant(assistant, undefined, { now });
  const result = voice.handleText(
    "seller-1",
    "record an expense of 1000001 dinars for raw materials"
  );
  assert.equal(result.outcome, "blocked");
});

test("voice assistant handles unknown speech explicitly", () => {
  const { assistant } = setup();
  const voice = new VoiceAssistant(assistant, undefined, { now });
  const result = voice.handleText("seller-1", "hello there");
  assert.equal(result.outcome, "needs_clarification");
  if (result.outcome === "needs_clarification") {
    assert.deepEqual(result.missing, ["intent"]);
  }
});

test("voice assistant goes from audio to a link proposal", async () => {
  const { assistant } = setup();
  const pipeline = new VoicePipeline(
    new FakeSpeechProvider("fake", [{
      text: "create a link for 5 litres of olive oil at 70 euros with 10 euros shipping to France",
      confidence: 0.92,
      provider: "fake"
    }]),
    { now }
  );
  const voice = new VoiceAssistant(assistant, pipeline, { now });
  const result = await voice.handleAudio("seller-1", new Uint8Array([1, 2, 3]));
  assert.equal(result.outcome, "proposal");
});

test("voice assistant returns unavailable when speech is down or missing", async () => {
  const { assistant } = setup();
  const withoutPipeline = new VoiceAssistant(assistant, undefined, { now });
  assert.deepEqual(await withoutPipeline.handleAudio("seller-1", new Uint8Array()), {
    outcome: "unavailable",
    reason: "speech"
  });

  const disabled = new VoicePipeline(new DisabledSpeechProvider(), { now });
  const withDisabled = new VoiceAssistant(assistant, disabled, { now });
  assert.deepEqual(await withDisabled.handleAudio("seller-1", new Uint8Array()), {
    outcome: "unavailable",
    reason: "speech"
  });
});

test("voice assistant refuses clearly off-topic requests", () => {
  const { assistant } = setup();
  const voice = new VoiceAssistant(assistant, undefined, { now });
  const result = voice.handleText("seller-1", "what is the weather in Paris?");
  assert.equal(result.outcome, "off_topic");
  if (result.outcome === "off_topic") assert.match(result.message, /Wassla/);
});

test("voice assistant keeps conversation memory when enabled", () => {
  const { assistant } = setup();
  const memory = new MemoryStore({ now: () => now });
  const voice = new VoiceAssistant(assistant, undefined, { now }, memory);
  voice.handleText("seller-1", "record a sale of 150 dinars to Ali");
  const context = voice.context("seller-1");
  assert.equal(context.turns.length, 2);
  assert.match(context.turns[0]?.text ?? "", /record a sale/);
  assert.match(context.turns[1]?.text ?? "", /Prepared a log_income draft/);
});
