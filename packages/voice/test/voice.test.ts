import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  DisabledSpeechProvider,
  FakeSpeechProvider,
  normalizeTranscript,
  parseUtterance,
  SpeechRouter,
  SpeechUnavailableError,
  toMinorUnits,
  VoicePipeline
} from "../src/index.ts";
import type { Transcription } from "../src/index.ts";

const now = new Date("2026-01-10T10:00:00Z");

test("normalizes Tunisian number words in Latin script", () => {
  assert.match(normalizeTranscript("sale of alfeyn dinars"), /2000/);
  assert.match(normalizeTranscript("miya w khamsin dinars"), /150/);
  assert.match(normalizeTranscript("thamanin euros"), /80/);
});

test("normalizes Tunisian number words in Arabic script and Arabic-Indic digits", () => {
  assert.match(normalizeTranscript("ألفين دينار"), /2000/);
  assert.match(normalizeTranscript("مية و خمسين دينار"), /150/);
  assert.match(normalizeTranscript("٨٠ أورو"), /80/);
});

test("normalizes relative dates used by the benchmark prompts", () => {
  assert.equal(parseUtterance("record a sale today", { now }).date, "2026-01-10");
  assert.equal(parseUtterance("record a sale this morning", { now }).date, "2026-01-10");
  assert.equal(parseUtterance("record a sale yesterday", { now }).date, "2026-01-09");
  assert.equal(parseUtterance("record a sale last week", { now }).date, "2026-01-03");
  assert.equal(parseUtterance("record a sale last month", { now }).date, "2025-12-11");
});

test("converts decimal amounts to integer minor units", () => {
  assert.equal(toMinorUnits("80.00", "EUR"), 8000);
  assert.equal(toMinorUnits("3.20", "EUR"), 320);
  assert.equal(toMinorUnits("150", "TND"), 150000);
  assert.equal(toMinorUnits("76.800", "TND"), 76800);
});

test("parses a sale with a counterparty and a Tunisian date", () => {
  const parsed = parseUtterance("record a sale of 150 dinars to Ali el bareh", { now });
  assert.equal(parsed.intent, "record_sale");
  assert.equal(parsed.amountMinor, 150000);
  assert.equal(parsed.currency, "TND");
  assert.equal(parsed.counterparty, "Ali");
  assert.equal(parsed.date, "2026-01-09");
  assert.equal(parsed.missing.length, 0);
  assert.equal(parsed.confidence, 0.95);
});

test("parses an expense with a fixed category", () => {
  const parsed = parseUtterance("record an expense of 40 euros for packaging", { now });
  assert.equal(parsed.intent, "record_expense");
  assert.equal(parsed.amountMinor, 4000);
  assert.equal(parsed.currency, "EUR");
  assert.equal(parsed.category, "Packaging");
  assert.equal(parsed.missing.length, 0);
});

test("parses a link with quantity, shipping and country", () => {
  const parsed = parseUtterance(
    "create a link for 5 litres of olive oil at 80 euros with 10 euros shipping to France",
    { now }
  );
  assert.equal(parsed.intent, "create_link");
  assert.equal(parsed.amountMinor, 8000);
  assert.equal(parsed.currency, "EUR");
  assert.equal(parsed.quantity, 5);
  assert.equal(parsed.unit, "litre");
  assert.equal(parsed.product, "olive oil");
  assert.equal(parsed.shippingMinor, 1000);
  assert.equal(parsed.country, "France");
  assert.equal(parsed.missing.length, 0);
});

test("parses Latin-script Darija sale and expense phrases", () => {
  const sale = parseUtterance("bict 5 litres zit zeytoun b 80 euro", { now });
  assert.equal(sale.intent, "record_sale");
  assert.equal(sale.amountMinor, 8000);
  assert.equal(sale.currency, "EUR");
  assert.equal(sale.quantity, 5);
  assert.equal(sale.product, "olive oil");

  const expense = parseUtterance("sajjel masrouf 40 euro packaging", { now });
  assert.equal(expense.intent, "record_expense");
  assert.equal(expense.amountMinor, 4000);
  assert.equal(expense.category, "Packaging");
});

test("parses a mixed Latin and Arabic STT transcript", () => {
  const parsed = parseUtterance(
    "Link 5 liters zit زيتون 70 euro W 10 euro livraison à ال France.",
    { now }
  );
  assert.equal(parsed.intent, "create_link");
  assert.equal(parsed.amountMinor, 7000);
  assert.equal(parsed.quantity, 5);
  assert.equal(parsed.product, "olive oil");
  assert.equal(parsed.shippingMinor, 1000);
  assert.equal(parsed.country, "France");
  assert.equal(parsed.missing.length, 0);

  const variant = parseUtterance(
    "Link 5 litres, zite zaitoun B 70 euro W 10 euro livraison el France.",
    { now }
  );
  assert.equal(variant.product, "olive oil");
  assert.equal(variant.missing.length, 0);
});

test("parses the Arabic-script transcript produced by ElevenLabs TTS and STT", () => {
  const parsed = parseUtterance(
    "سلامة، نعمله link لـ 5 لتر زيت زيتون بـ 70 يورو مع 10 يورو توصيل لفرنسا.",
    { now }
  );
  assert.equal(parsed.intent, "create_link");
  assert.equal(parsed.amountMinor, 7000);
  assert.equal(parsed.currency, "EUR");
  assert.equal(parsed.quantity, 5);
  assert.equal(parsed.unit, "litre");
  assert.equal(parsed.product, "olive oil");
  assert.equal(parsed.shippingMinor, 1000);
  assert.equal(parsed.country, "France");
  assert.equal(parsed.missing.length, 0);
});

test("parses Arabic shipping with a French loan word", () => {
  const parsed = parseUtterance(
    "سلامة، نعملوا link لـ 5 لتر زيت زيتون بـ 70 يورو و10 يورو لـ livraison لفرنسا.",
    { now }
  );
  assert.equal(parsed.shippingMinor, 1000);
  assert.equal(parsed.missing.length, 0);
});

test("parses an order status request", () => {
  const parsed = parseUtterance("where is order W-1042", { now });
  assert.equal(parsed.intent, "check_order");
  assert.equal(parsed.orderReference, "W-1042");
  assert.equal(parsed.missing.length, 0);
});

test("parses a fee question", () => {
  const parsed = parseUtterance("explain the fee on an 80 euro order", { now });
  assert.equal(parsed.intent, "explain_fee");
  assert.equal(parsed.amountMinor, 8000);
  assert.equal(parsed.currency, "EUR");
  assert.equal(parsed.missing.length, 0);
});

test("marks a missing amount and low confidence", () => {
  const parsed = parseUtterance("create a link for olive oil", { now });
  assert.equal(parsed.intent, "create_link");
  assert.ok(parsed.missing.includes("amount"));
  assert.ok(parsed.missing.includes("quantity"));
  assert.ok(parsed.missing.includes("shipping"));
  assert.ok(parsed.missing.includes("country"));
  assert.equal(parsed.confidence, 0.55);
});

test("parses an Arabic-script link request", () => {
  const parsed = parseUtterance(
    "اعمل رابط لخمسة ليتر زيت زيتون بثمانين أورو",
    { now }
  );
  assert.equal(parsed.intent, "create_link");
  assert.equal(parsed.amountMinor, 8000);
  assert.equal(parsed.currency, "EUR");
  assert.equal(parsed.quantity, 5);
  assert.equal(parsed.unit, "litre");
  assert.equal(parsed.product, "olive oil");
});

test("unknown input is explicit, not a guess", () => {
  const parsed = parseUtterance("hello there", { now });
  assert.equal(parsed.intent, "unknown");
  assert.deepEqual(parsed.missing, ["intent"]);
  assert.equal(parsed.confidence, 0.2);
});

test("the demo sentence and typed fallback produce the same draft", () => {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const demo = JSON.parse(
    readFileSync(path.join(root, "data", "demo.json"), "utf8")
  ) as {
    spokenDarija: string;
    typedFallback: string;
    expected: Record<string, unknown>;
  };

  const spoken = parseUtterance(demo.spokenDarija, { now }) as unknown as Record<string, unknown>;
  const typed = parseUtterance(demo.typedFallback, { now }) as unknown as Record<string, unknown>;

  for (const [key, value] of Object.entries(demo.expected)) {
    assert.equal(spoken[key], value, `spoken ${key}`);
    assert.equal(typed[key], value, `typed ${key}`);
  }
});

test("voice pipeline transcribes and parses", async () => {
  const transcription: Transcription = {
    text: "record a sale of 150 dinars to Ali",
    confidence: 0.93,
    provider: "fake"
  };
  const pipeline = new VoicePipeline(
    new FakeSpeechProvider("fake", [transcription]),
    { now }
  );
  const result = await pipeline.process(new Uint8Array([1, 2, 3]));
  assert.equal(result.transcription.provider, "fake");
  assert.equal(result.parsed.intent, "record_sale");
  assert.equal(result.parsed.amountMinor, 150000);
});

test("speech router falls back to the next provider", async () => {
  const transcription: Transcription = {
    text: "explain the fee on 80 euros",
    confidence: 0.9,
    provider: "fallback"
  };
  const router = new SpeechRouter([
    new DisabledSpeechProvider(),
    new FakeSpeechProvider("fallback", [transcription])
  ]);
  const result = await router.transcribe(new Uint8Array());
  assert.equal(result.provider, "fallback");
  assert.equal(result.text, transcription.text);
});

test("voice pipeline fails closed when speech is unavailable", async () => {
  const pipeline = new VoicePipeline(new DisabledSpeechProvider(), { now });
  const safe = await pipeline.processSafely(new Uint8Array());
  assert.deepEqual(safe, { ok: false, reason: "unavailable" });
  await assert.rejects(
    () => pipeline.process(new Uint8Array()),
    SpeechUnavailableError
  );
});
