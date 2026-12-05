import test from "node:test";
import assert from "node:assert/strict";

import {
  createGlmRouter,
  GlmProvider,
  isClearlyOffTopic,
  MemoryStore,
  OFF_TOPIC_MESSAGE,
  ProviderUnavailableError,
  getTool
} from "../src/index.ts";

const tool = getTool("create_link_draft");
assert.ok(tool);

test("GLM provider calls the Z.ai chat endpoint with model, tools and thinking", async () => {
  let url = "";
  let headers: Record<string, string> = {};
  let body: Record<string, unknown> = {};

  const fetchImpl = async (
    input: string | URL | Request,
    init?: RequestInit
  ): Promise<Response> => {
    url = String(input);
    headers = (init?.headers ?? {}) as Record<string, string>;
    body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return new Response(
      JSON.stringify({
        choices: [{
          message: {
            content: "I prepared a link draft.",
            tool_calls: [{
              function: {
                name: "create_link_draft",
                arguments: "{\"product\":\"olive oil\"}"
              }
            }]
          }
        }],
        usage: { prompt_tokens: 100, completion_tokens: 20 }
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };

  const provider = new GlmProvider({ apiKey: "test-key", fetchImpl });
  const result = await provider.complete({
    agent: "assistant",
    locale: "en",
    messages: [{ role: "user", content: "create a link" }],
    tools: tool ? [tool] : []
  });

  assert.equal(url, "https://api.z.ai/api/paas/v4/chat/completions");
  assert.equal(headers.Authorization, "Bearer test-key");
  assert.equal(body.model, "glm-4.7-flash");
  assert.deepEqual(body.thinking, { type: "disabled" });
  assert.equal(result.content, "I prepared a link draft.");
  assert.deepEqual(result.toolCalls?.[0], {
    name: "create_link_draft",
    arguments: { product: "olive oil" }
  });
  assert.equal(result.usage?.inputTokens, 100);
  assert.equal(result.usage?.costEur, 0);
});

test("GLM provider fails closed on HTTP errors and unknown tools", async () => {
  const failing = new GlmProvider({
    apiKey: "test-key",
    fetchImpl: async () => new Response("upstream failed", { status: 500 })
  });
  await assert.rejects(
    () =>
      failing.complete({
        agent: "assistant",
        locale: "en",
        messages: [],
        tools: []
      }),
    ProviderUnavailableError
  );

  const unknownTool = new GlmProvider({
    apiKey: "test-key",
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          choices: [{
            message: {
              tool_calls: [{
                function: { name: "release_funds", arguments: "{}" }
              }]
            }
          }]
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
  });
  await assert.rejects(
    () =>
      unknownTool.complete({
        agent: "assistant",
        locale: "en",
        messages: [],
        tools: []
      }),
    ProviderUnavailableError
  );
});

test("GLM provider requires an API key", () => {
  assert.throws(() => new GlmProvider({ apiKey: "" }));
});

test("memory remembers facts and turns, and redacts secrets", () => {
  let now = new Date("2026-01-10T10:00:00Z");
  const memory = new MemoryStore({ now: () => now, maxTurns: 3 });

  memory.appendTurn("seller-1", "user", "My code is 482910");
  memory.remember("seller-1", "currency", "TND");
  const context = memory.getContext("seller-1");

  assert.equal(context.turns.length, 1);
  assert.equal(context.turns[0]?.text.includes("482910"), false);
  assert.equal(context.facts[0]?.value, "TND");

  assert.throws(() => memory.remember("seller-1", "otp", "482910"), /secrets/);
  assert.equal(memory.forgetFact("seller-1", "currency"), true);
  assert.equal(memory.getContext("seller-1").facts.length, 0);
  memory.forget("seller-1");
  assert.equal(memory.getContext("seller-1").turns.length, 0);
});

test("memory prunes old turns and facts", () => {
  let now = new Date("2026-01-10T10:00:00Z");
  const memory = new MemoryStore({ now: () => now, factTtlDays: 30 });
  memory.appendTurn("seller-1", "user", "hello");
  memory.remember("seller-1", "usualProduct", "olive oil");

  now = new Date("2026-03-01T10:00:00Z");
  const context = memory.getContext("seller-1");
  assert.equal(context.turns.length, 0);
  assert.equal(context.facts.length, 0);
});

test("off-topic guard blocks unrelated topics and allows selling tasks", () => {
  assert.equal(isClearlyOffTopic("what is the weather in Paris?"), true);
  assert.equal(isClearlyOffTopic("who will win the football match?"), true);
  assert.equal(isClearlyOffTopic("give me political news"), true);
  assert.equal(isClearlyOffTopic("create a link for olive oil"), false);
  assert.equal(isClearlyOffTopic("record a sale of 150 dinars"), false);
  assert.match(OFF_TOPIC_MESSAGE, /Wassla/);
});

test("GLM retries a 429 and then succeeds", async () => {
  let calls = 0;
  const fetchImpl = async (): Promise<Response> => {
    calls += 1;
    if (calls === 1) return new Response("busy", { status: 429, headers: { "Retry-After": "0" } });
    return new Response(JSON.stringify({ choices: [{ message: { content: "OK" } }] }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  const provider = new GlmProvider({ apiKey: "test-key", fetchImpl, maxRetries: 1, retryBaseMs: 0 });
  const result = await provider.complete({ agent: "assistant", locale: "en", messages: [], tools: [] });
  assert.equal(calls, 2);
  assert.equal(result.content, "OK");
});

test("GLM router falls back to the secondary free model on 429", async () => {
  let calls = 0;
  const fetchImpl = async (_input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    calls += 1;
    const body = JSON.parse(String(init?.body)) as { model: string };
    if (body.model === "glm-4.7-flash") return new Response("busy", { status: 429 });
    return new Response(JSON.stringify({ choices: [{ message: { content: "fallback" } }] }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  const router = createGlmRouter({ apiKey: "test-key", fetchImpl, fallbackModel: "glm-4.5-flash", maxRetries: 0 });
  const result = await router.completeSafely({ agent: "assistant", locale: "en", messages: [], tools: [] });
  assert.equal(calls, 2);
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.response.content, "fallback");
});
