import test from "node:test";
import assert from "node:assert/strict";

import {
  DisabledProvider,
  FakeProvider,
  FORBIDDEN_TOOL_NAMES,
  ModelRouter,
  ProposalError,
  ProposalGate,
  RunBudgetExceededError,
  RunManager,
  TOOLS,
  evaluatePolicy,
  getPrompt,
  getTool,
  hasMoneyOrSendTool,
  canUseHumor,
  HUMOR_BOUNDARIES,
  isForbiddenToolName,
  isPolicyAllowed,
  isToolAllowed,
  personaInstruction,
  promptsForAgent,
  PROMPTS,
  redact,
  selectPersona,
  toolsForAgent
} from "../src/index.ts";

test("tool registry contains no money, send or decision tool", () => {
  assert.equal(TOOLS.length, 24);
  assert.equal(hasMoneyOrSendTool(), false);
  for (const forbidden of FORBIDDEN_TOOL_NAMES) {
    assert.equal(getTool(forbidden), undefined, `${forbidden} must not exist`);
  }
});

test("forbidden-name pattern catches a renamed money or send tool", () => {
  assert.equal(isForbiddenToolName("release_money"), true);
  assert.equal(isForbiddenToolName("send_buyer_message"), true);
  assert.equal(isForbiddenToolName("create_link_draft"), false);
});

test("tool registry respects agent allow-lists", () => {
  assert.equal(isToolAllowed("assistant", "create_link_draft"), true);
  assert.equal(isToolAllowed("assistant", "prepare_reminder_batch"), false);
  assert.equal(isToolAllowed("collections", "prepare_reminder_batch"), true);
  assert.equal(isToolAllowed("dispute", "attach_dispute_recommendation"), true);
  assert.equal(isToolAllowed("kyc", "attach_kyc_recommendation"), true);
  assert.equal(isToolAllowed("coach", "get_scores"), true);
  assert.equal(isToolAllowed("coach", "log_income"), false);
  assert.ok(toolsForAgent("assistant").length > 0);
  assert.ok(TOOLS.every((tool) => tool.allowedAgents.length > 0));
});

test("write tools become proposals only after confirmation", () => {
  const decision = evaluatePolicy("assistant", "create_link_draft", {
    userId: "seller-1",
    ownsResource: true,
    confidence: 0.95,
    amountMinor: 8000,
    currency: "EUR"
  });
  assert.equal(decision.outcome, "propose");
  assert.equal(isPolicyAllowed(decision), true);
});

test("low confidence asks a clarifying question", () => {
  const decision = evaluatePolicy("assistant", "log_income", {
    userId: "seller-1",
    ownsResource: true,
    confidence: 0.6,
    amountMinor: 150000,
    currency: "TND"
  });
  assert.equal(decision.outcome, "ask");
});

test("an amount above 1,000 TND asks before saving", () => {
  const decision = evaluatePolicy("assistant", "log_expense", {
    userId: "seller-1",
    ownsResource: true,
    confidence: 0.95,
    amountMinor: 1000001,
    currency: "TND"
  });
  assert.equal(decision.outcome, "ask");
});

test("untrusted text disables write tools but not read or recommendation tools", () => {
  const write = evaluatePolicy("assistant", "create_link_draft", {
    userId: "seller-1",
    ownsResource: true,
    untrustedText: true,
    confidence: 0.95
  });
  assert.equal(write.outcome, "deny");

  const read = evaluatePolicy("assistant", "get_order_status", {
    userId: "seller-1",
    ownsResource: true,
    untrustedText: true
  });
  assert.equal(read.outcome, "allow");

  const recommend = evaluatePolicy("dispute", "attach_dispute_recommendation", {
    userId: "ops-1",
    ownsResource: true,
    untrustedText: true
  });
  assert.equal(recommend.outcome, "allow");
});

test("ownership, kill switch and run budget deny", () => {
  assert.equal(
    evaluatePolicy("assistant", "get_order_status", {
      userId: "seller-1",
      ownsResource: false
    }).outcome,
    "deny"
  );
  assert.equal(
    evaluatePolicy("assistant", "get_order_status", {
      userId: "seller-1",
      killSwitch: true
    }).outcome,
    "deny"
  );
  assert.equal(
    evaluatePolicy("assistant", "get_order_status", {
      userId: "seller-1",
      toolCallCount: 8
    }).outcome,
    "deny"
  );
});

test("collections respects hours, cadence and maximum reminders", () => {
  const base = {
    userId: "seller-1",
    ownsResource: true,
    confidence: 0.95
  };

  assert.equal(
    evaluatePolicy("collections", "prepare_reminder_batch", {
      ...base,
      localHour: 21
    }).outcome,
    "defer"
  );
  assert.equal(
    evaluatePolicy("collections", "prepare_reminder_batch", {
      ...base,
      localHour: 10
    }).outcome,
    "propose"
  );
  assert.equal(
    evaluatePolicy("collections", "prepare_reminder_batch", {
      ...base,
      localHour: 10,
      reminderCount: 3
    }).outcome,
    "deny"
  );
  assert.equal(
    evaluatePolicy("collections", "prepare_reminder_batch", {
      ...base,
      localHour: 10,
      lastReminderAt: new Date("2026-01-01T10:00:00Z"),
      now: new Date("2026-01-02T10:00:00Z")
    }).outcome,
    "defer"
  );
  assert.equal(
    evaluatePolicy("collections", "prepare_reminder_batch", {
      ...base,
      localHour: 10,
      lastReminderAt: new Date("2026-01-01T10:00:00Z"),
      now: new Date("2026-01-05T10:00:00Z")
    }).outcome,
    "propose"
  );
});

test("a category outside the fixed list asks", () => {
  const decision = evaluatePolicy("assistant", "log_expense", {
    userId: "seller-1",
    ownsResource: true,
    confidence: 0.95,
    category: "crypto",
    allowedCategories: ["Raw materials", "Packaging", "Other expense"]
  });
  assert.equal(decision.outcome, "ask");
});

test("redactor removes OTPs, cards, RIBs, emails, phones and passwords", () => {
  const input = [
    "My code is 482910.",
    "Card 4242 4242 4242 4242.",
    "RIB 12345678901234567890.",
    "Email ali@example.com.",
    "Phone +216 20 123 456.",
    "password: hunter2"
  ].join(" ");

  const result = redact(input);
  assert.equal(result.hadSecrets, true);
  assert.equal(result.text.includes("482910"), false);
  assert.equal(result.text.includes("4242"), false);
  assert.equal(result.text.includes("12345678901234567890"), false);
  assert.equal(result.text.includes("ali@example.com"), false);
  assert.equal(result.text.includes("+216"), false);
  assert.equal(result.text.includes("hunter2"), false);
  assert.ok(result.matches.some((match) => match.type === "otp"));
  assert.ok(result.matches.some((match) => match.type === "card"));
  assert.ok(result.matches.some((match) => match.type === "rib"));
});

test("redactor leaves amounts and order references alone", () => {
  const input = "The order W-1042 for €80.00 is held until 14 Dec 2026.";
  const result = redact(input);
  assert.equal(result.hadSecrets, false);
  assert.equal(result.text, input);
});

test("proposal gate confirms once, enforces ownership and expiry", () => {
  let now = new Date("2026-01-01T10:00:00Z");
  const gate = new ProposalGate({ now: () => now });

  const proposal = gate.create({
    userId: "seller-1",
    agent: "assistant",
    tool: "create_link_draft",
    args: { product: "olive oil", priceMinor: 7000, shippingMinor: 1000 }
  });

  assert.throws(() => gate.get(proposal.id, "seller-2"), (error: unknown) => {
    return error instanceof ProposalError && error.code === "not_owner";
  });

  const executed = gate.confirm(proposal.id, "seller-1", {
    idempotencyKey: "key-1",
    execute: () => ({ linkId: "link-1" })
  });
  assert.equal(executed.status, "executed");
  assert.deepEqual(executed.result, { linkId: "link-1" });

  const repeated = gate.confirm(proposal.id, "seller-1", {
    idempotencyKey: "key-1"
  });
  assert.equal(repeated.status, "executed");

  assert.throws(
    () => gate.confirm(proposal.id, "seller-1", { idempotencyKey: "key-2" }),
    (error: unknown) => error instanceof ProposalError && error.code === "double_confirm"
  );

  const second = gate.create({
    userId: "seller-1",
    agent: "assistant",
    tool: "log_income",
    args: { amountMinor: 150000 }
  });
  now = new Date("2026-01-01T10:06:00Z");
  assert.throws(
    () => gate.confirm(second.id, "seller-1"),
    (error: unknown) => error instanceof ProposalError && error.code === "expired"
  );
});

test("confirmation gate only accepts write tools that require confirmation", () => {
  const gate = new ProposalGate();
  assert.throws(
    () =>
      gate.create({
        userId: "seller-1",
        agent: "assistant",
        tool: "get_order_status",
        args: {}
      }),
    (error: unknown) =>
      error instanceof ProposalError && error.code === "no_confirmation_required"
  );
});

test("proposal gate re-checks policy at confirmation", () => {
  const gate = new ProposalGate();
  const proposal = gate.create({
    userId: "seller-1",
    agent: "assistant",
    tool: "log_income",
    args: { amountMinor: 150000 }
  });

  assert.throws(
    () =>
      gate.confirm(proposal.id, "seller-1", {
        recheck: () => ({ outcome: "deny", reason: "limit changed" })
      }),
    (error: unknown) => error instanceof ProposalError && error.code === "policy_denied"
  );
});

test("proposal can be rejected but not executed after", () => {
  const gate = new ProposalGate();
  const proposal = gate.create({
    userId: "seller-1",
    agent: "assistant",
    tool: "create_link_draft",
    args: { product: "dates" }
  });
  const rejected = gate.reject(proposal.id, "seller-1");
  assert.equal(rejected.status, "rejected");
  assert.throws(
    () => gate.confirm(proposal.id, "seller-1"),
    (error: unknown) => error instanceof ProposalError && error.code === "invalid_status"
  );
});

test("providers fail closed and fall back in order", async () => {
  const request = {
    agent: "assistant" as const,
    locale: "en" as const,
    messages: [{ role: "user" as const, content: "hello" }],
    tools: []
  };

  const disabled = new DisabledProvider();
  const fake = new FakeProvider("fake", [{ content: "hello" }]);
  const router = new ModelRouter([disabled, fake]);
  const result = await router.completeSafely(request);
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.response.content, "hello");

  const allFail = new ModelRouter([disabled]);
  const failed = await allFail.completeSafely(request);
  assert.deepEqual(failed, { ok: false, reason: "unavailable" });
});

test("prompt registry has three locales for every agent and a hash", () => {
  assert.equal(PROMPTS.length, 18);
  for (const agent of [
    "assistant",
    "collections",
    "dispute",
    "kyc",
    "forecaster",
    "coach"
  ] as const) {
    assert.equal(promptsForAgent(agent).length, 3);
    for (const locale of ["ar-TN", "fr", "en"] as const) {
      const prompt = getPrompt(agent, locale);
      assert.equal(prompt.locale, locale);
      assert.equal(prompt.version, 2);
      assert.equal(prompt.styleVersion, "2");
      assert.equal(prompt.hash.length, 64);
      assert.match(prompt.content, /conversation style v2/);
      assert.match(prompt.content, /voice-first virtual assistant/);
    }
  }
});

test("run manager enforces the tool-call budget and records the outcome", () => {
  const manager = new RunManager();
  const run = manager.createRun({
    agent: "assistant",
    userId: "seller-1",
    modelVersion: "claude-test",
    promptId: "prompt.assistant.en.v1",
    promptVersion: 1
  });

  for (let index = 0; index < 8; index += 1) {
    manager.recordToolCall(run.id, "get_order_status", "allow");
  }
  assert.throws(
    () => manager.recordToolCall(run.id, "get_order_status", "allow"),
    RunBudgetExceededError
  );

  const finished = manager.finish(run.id, {
    outcome: "ok",
    inputTokens: 100,
    outputTokens: 20,
    costEur: 0.002
  });
  assert.equal(finished.outcome, "ok");
  assert.equal(finished.inputTokens, 100);
  assert.equal(finished.costEur, 0.002);
});

test("default persona is chill, funny and voice-first", () => {
  const decision = selectPersona({ channel: "voice" });
  assert.equal(decision.mode, "chill");
  assert.equal(decision.humorAllowed, true);
  assert.equal(decision.maxSentences, 2);
  assert.equal(decision.maxWords, 25);
  assert.equal(decision.voice.pace, "relaxed");
  assert.equal(decision.voice.allowBargeIn, true);
  assert.equal(decision.voice.readAmountsAsWords, true);
  assert.equal(canUseHumor({ channel: "voice" }), true);
});

test("money, security, errors and refusals switch humor off", () => {
  for (const context of [
    { moneyAction: true },
    { sensitive: true },
    { isError: true },
    { isRefusal: true }
  ] as const) {
    const decision = selectPersona(context);
    assert.equal(decision.mode, "careful");
    assert.equal(decision.humorAllowed, false);
    assert.equal(decision.voice.pace, "steady");
  }
});

test("a distressed user gets focus, not jokes", () => {
  const decision = selectPersona({ userDistressed: true, channel: "voice" });
  assert.equal(decision.mode, "focused");
  assert.equal(decision.humorAllowed, false);
  assert.equal(decision.voice.allowBargeIn, true);
});

test("text mode does not allow barge-in", () => {
  assert.equal(selectPersona({ channel: "text" }).voice.allowBargeIn, false);
});

test("persona instruction carries the identity, humor and voice rules", () => {
  const instruction = personaInstruction();
  assert.match(instruction, /voice-first virtual assistant/);
  assert.match(instruction, /chill/);
  assert.match(instruction, /Humor is allowed only/);
  assert.match(instruction, /Never use humor about money, security, disputes, KYC/);
  assert.match(instruction, /two short sentences/);
  assert.ok(HUMOR_BOUNDARIES.some((line) => line.includes("money")));
  assert.ok(HUMOR_BOUNDARIES.some((line) => line.includes("security")));
  assert.ok(HUMOR_BOUNDARIES.some((line) => line.includes("disputes")));
});
