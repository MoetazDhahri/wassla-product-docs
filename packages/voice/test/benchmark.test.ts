import test from "node:test";
import assert from "node:assert/strict";

import {
  characterErrorRate,
  formatBenchmarkReport,
  parseBenchmarkInventory,
  scoreBenchmark,
  validateBenchmarkInventory,
  wordErrorRate
} from "../src/benchmark.ts";
import type { BenchmarkInventoryRow, BenchmarkPrediction } from "../src/benchmark.ts";
import { parseUtterance } from "../src/parser.ts";
import type { ParsedVoiceInput } from "../src/types.ts";

const now = new Date("2026-01-10T10:00:00Z");

function row(index: number): BenchmarkInventoryRow {
  const intents = [
    ...Array.from({ length: 40 }, () => "record_sale" as const),
    ...Array.from({ length: 20 }, () => "record_expense" as const),
    ...Array.from({ length: 20 }, () => "create_link" as const),
    ...Array.from({ length: 10 }, () => "check_order" as const),
    ...Array.from({ length: 10 }, () => "explain_fee" as const)
  ];
  const intent = intents[index]!;
  const id = `S${String(index + 1).padStart(2, "0")}`;
  return {
    sentenceId: id,
    block: intent === "record_expense" ? "expense" : intent.replace("record_", "").replace("create_", ""),
    expectedIntent: intent,
    expectedAmountEur: intent === "check_order" ? undefined : 20 + index,
    expectedQuantity: intent === "create_link" ? 2 : undefined,
    expectedUnit: intent === "create_link" ? "kg" : undefined,
    expectedProduct: intent === "create_link" ? "honey" : undefined,
    expectedShippingEur: intent === "create_link" ? 5 : undefined,
    expectedCountry: intent === "create_link" ? "France" : undefined,
    expectedCategory: intent === "record_expense" ? "Packaging" : undefined,
    expectedReference: intent === "check_order" ? `W-${1000 + index}` : undefined,
    expectedDatePhrase: intent === "record_sale" || intent === "record_expense" ? "today" : undefined,
    speakerId: `SPK-${String(Math.floor(index / 5) + 1).padStart(2, "0")}`,
    region: ["Tunis", "Sfax", "Sousse", "Kairouan"][Math.floor(index / 25)]!,
    gender: index % 2 === 0 ? "female" : "male",
    status: "planned"
  };
}

const inventory = Array.from({ length: 100 }, (_, index) => row(index));

function parsedFor(item: BenchmarkInventoryRow): ParsedVoiceInput {
  return {
    intent: item.expectedIntent,
    amountMinor: item.expectedAmountEur === undefined ? undefined : Math.round(item.expectedAmountEur * 100),
    currency: item.expectedAmountEur === undefined ? undefined : "EUR",
    quantity: item.expectedQuantity,
    unit: item.expectedUnit as ParsedVoiceInput["unit"],
    product: item.expectedProduct,
    category: item.expectedCategory,
    date: item.expectedDatePhrase
      ? parseUtterance(item.expectedDatePhrase, { now }).date
      : undefined,
    country: item.expectedCountry as ParsedVoiceInput["country"],
    shippingMinor:
      item.expectedShippingEur === undefined
        ? undefined
        : Math.round(item.expectedShippingEur * 100),
    orderReference: item.expectedReference,
    missing: [],
    confidence: 0.95
  };
}

test("the 100-sentence inventory covers speakers, regions and intents", () => {
  const validation = validateBenchmarkInventory(inventory);
  assert.equal(validation.ok, true, validation.errors.join("; "));
  assert.equal(validation.total, 100);
  assert.equal(validation.speakers, 20);
  assert.equal(validation.regions, 4);
});

test("validation rejects a duplicate sentence and a short speaker", () => {
  const broken = [inventory[0]!, ...inventory.slice(0, 99)];
  const validation = validateBenchmarkInventory(broken);
  assert.equal(validation.ok, false);
  assert.ok(validation.errors.some((error) => error.includes("duplicate")));
  assert.ok(validation.errors.some((error) => error.includes("speaker")));
});

test("CSV parsing handles quoted commas and escaped quotes", () => {
  const rows = parseBenchmarkInventory(
    [
      "sentence_id,block,expected_intent,expected_amount_eur,expected_quantity,expected_unit,expected_product,expected_shipping_eur,expected_country,expected_category,expected_reference,expected_date_phrase,speaker_id,region,gender,gold_transcript_ar,status",
      'S01,sale,record_sale,20,1,piece,soap,,,,,today,SPK-01,Tunis,female,"bict 1, piece ""savon""",planned'
    ].join("\n")
  );
  assert.equal(rows[0]?.sentenceId, "S01");
  assert.equal(rows[0]?.goldTranscript, 'bict 1, piece "savon"');
});

test("a perfect run passes the BR-AI-08 gate", () => {
  const predictions: BenchmarkPrediction[] = inventory.map((item) => ({
    sentenceId: item.sentenceId,
    transcript: item.goldTranscript ?? "gold",
    parsed: parsedFor(item)
  }));
  const report = scoreBenchmark({ inventory, predictions, now });
  assert.equal(report.intentCorrect, 100);
  assert.equal(report.amountCorrect, 100);
  assert.equal(report.allFieldsCorrect, 100);
  assert.equal(report.gate.pass, true);
  assert.match(formatBenchmarkReport(report, {
    runId: "run-1",
    provider: "fake",
    modelVersion: "test"
  }), /Overall: \*\*PASS\*\*/);
});

test("a wrong amount fails the amount count and the all-field count", () => {
  const predictions = inventory.map((item) => ({
    sentenceId: item.sentenceId,
    transcript: "gold",
    parsed: parsedFor(item)
  }));
  for (let index = 0; index < 20; index += 1) {
    predictions[index] = {
      ...predictions[index]!,
      parsed: { ...predictions[index]!.parsed!, amountMinor: 1 }
    };
  }
  const report = scoreBenchmark({ inventory, predictions, now });
  assert.equal(report.amountCorrect, 80);
  assert.equal(report.allFieldsCorrect, 80);
  assert.equal(report.gate.pass, false);
  assert.ok(report.failures.some((failure) => failure.sentenceId === "S01"));
});

test("word and character error rates are zero for an exact transcript", () => {
  assert.equal(wordErrorRate("bict 5 litres zit zeytoun", "bict 5 litres zit zeytoun"), 0);
  assert.equal(characterErrorRate("bict 5 litres", "bict 5 litres"), 0);
  assert.ok(wordErrorRate("bict 5 litres", "bict litres") > 0);
});
