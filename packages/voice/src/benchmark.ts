import { parseUtterance } from "./parser.ts";
import type { ParsedVoiceInput, VoiceIntent } from "./types.ts";

export interface BenchmarkInventoryRow {
  sentenceId: string;
  block: string;
  expectedIntent: VoiceIntent;
  expectedAmountEur?: number;
  expectedQuantity?: number;
  expectedUnit?: string;
  expectedProduct?: string;
  expectedShippingEur?: number;
  expectedCountry?: string;
  expectedCategory?: string;
  expectedReference?: string;
  expectedDatePhrase?: string;
  speakerId: string;
  region: string;
  gender: string;
  goldTranscript?: string;
  status: string;
}

export interface BenchmarkSpeaker {
  speakerId: string;
  region: string;
  gender: string;
  condition?: string;
  sentenceIds: readonly string[];
}

export interface BenchmarkPrediction {
  sentenceId: string;
  transcript: string;
  parsed?: ParsedVoiceInput;
  latencyMs?: number;
}

export interface BenchmarkFailure {
  sentenceId: string;
  reasons: readonly string[];
}

export interface BenchmarkReport {
  total: number;
  predicted: number;
  intentCorrect: number;
  amountCorrect: number;
  allFieldsCorrect: number;
  dateApplicable: number;
  dateCorrect: number;
  intentAmountRate: number;
  allFieldsRate: number;
  dateRate: number;
  averageWer: number;
  averageCer: number;
  gate: {
    intentAmount: boolean;
    allFields: boolean;
    dates: boolean;
    pass: boolean;
  };
  failures: readonly BenchmarkFailure[];
}

export interface BenchmarkValidation {
  ok: boolean;
  total: number;
  speakers: number;
  regions: number;
  errors: readonly string[];
}

function parseCsvRows(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < csv.length; index += 1) {
    const char = csv[index];

    if (quoted) {
      if (char === '"') {
        if (csv[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.replace(/\r$/, ""));
    rows.push(row);
  }

  return rows.filter((line) => line.some((value) => value.trim().length > 0));
}

export function parseBenchmarkInventory(csv: string): BenchmarkInventoryRow[] {
  const [headerRow, ...dataRows] = parseCsvRows(csv);
  if (!headerRow) return [];
  const header = headerRow.map((value) => value.trim());

  const value = (row: string[], key: string): string => {
    const index = header.indexOf(key);
    return index === -1 ? "" : (row[index] ?? "").trim();
  };

  const number = (row: string[], key: string): number | undefined => {
    const raw = value(row, key);
    if (raw === "") return undefined;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : undefined;
  };

  return dataRows.map((row) => ({
    sentenceId: value(row, "sentence_id"),
    block: value(row, "block"),
    expectedIntent: value(row, "expected_intent") as VoiceIntent,
    expectedAmountEur: number(row, "expected_amount_eur"),
    expectedQuantity: number(row, "expected_quantity"),
    expectedUnit: value(row, "expected_unit") || undefined,
    expectedProduct: value(row, "expected_product") || undefined,
    expectedShippingEur: number(row, "expected_shipping_eur"),
    expectedCountry: value(row, "expected_country") || undefined,
    expectedCategory: value(row, "expected_category") || undefined,
    expectedReference: value(row, "expected_reference") || undefined,
    expectedDatePhrase: value(row, "expected_date_phrase") || undefined,
    speakerId: value(row, "speaker_id"),
    region: value(row, "region"),
    gender: value(row, "gender"),
    goldTranscript: value(row, "gold_transcript_ar") || undefined,
    status: value(row, "status")
  }));
}

export function parseSpeakerCoverage(csv: string): BenchmarkSpeaker[] {
  const [headerRow, ...dataRows] = parseCsvRows(csv);
  if (!headerRow) return [];
  const header = headerRow.map((value) => value.trim());
  const value = (row: string[], key: string): string => {
    const index = header.indexOf(key);
    return index === -1 ? "" : (row[index] ?? "").trim();
  };

  return dataRows.map((row) => ({
    speakerId: value(row, "speaker_id"),
    region: value(row, "region"),
    gender: value(row, "gender"),
    condition: value(row, "condition") || undefined,
    sentenceIds: value(row, "sentence_ids")
      .split(";")
      .map((id) => id.trim())
      .filter(Boolean)
  }));
}

export function validateBenchmarkInventory(
  rows: readonly BenchmarkInventoryRow[],
  coverage: readonly BenchmarkSpeaker[] = []
): BenchmarkValidation {
  const errors: string[] = [];
  const ids = new Set<string>();
  const speakers = new Map<string, number>();
  const regions = new Set<string>();
  const genders = new Set<string>();
  const intents = new Map<string, number>();
  const speakerMeta = new Map(coverage.map((speaker) => [speaker.speakerId, speaker]));

  for (const row of rows) {
    if (!row.sentenceId) errors.push("a sentence has no ID");
    if (ids.has(row.sentenceId)) errors.push(`duplicate sentence ${row.sentenceId}`);
    ids.add(row.sentenceId);
    speakers.set(row.speakerId, (speakers.get(row.speakerId) ?? 0) + 1);
    const meta = speakerMeta.get(row.speakerId);
    const region = meta?.region || row.region;
    const gender = meta?.gender || row.gender;
    if (region) regions.add(region);
    if (gender) genders.add(gender);
    intents.set(row.expectedIntent, (intents.get(row.expectedIntent) ?? 0) + 1);
  }

  if (coverage.length > 0) {
    for (const speaker of coverage) {
      if (!speakers.has(speaker.speakerId)) {
        errors.push(`coverage speaker ${speaker.speakerId} has no sentences`);
      }
      if (speaker.sentenceIds.length !== 5) {
        errors.push(
          `coverage speaker ${speaker.speakerId} lists ${speaker.sentenceIds.length} sentences, expected 5`
        );
      }
    }
  }

  if (rows.length !== 100) errors.push(`expected 100 sentences, got ${rows.length}`);
  if (speakers.size < 20) errors.push(`expected at least 20 speakers, got ${speakers.size}`);
  for (const [speaker, count] of speakers) {
    if (count !== 5) errors.push(`speaker ${speaker} has ${count} sentences, expected 5`);
  }
  if (regions.size < 4) errors.push(`expected at least 4 regions, got ${regions.size}`);
  if (genders.size < 2) errors.push("expected both genders");

  const expectedIntents: Record<string, number> = {
    record_sale: 40,
    record_expense: 20,
    create_link: 20,
    check_order: 10,
    explain_fee: 10
  };
  for (const [intent, expected] of Object.entries(expectedIntents)) {
    const actual = intents.get(intent) ?? 0;
    if (actual !== expected) errors.push(`${intent}: expected ${expected}, got ${actual}`);
  }

  return {
    ok: errors.length === 0,
    total: rows.length,
    speakers: speakers.size,
    regions: regions.size,
    errors
  };
}

function normalizeWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
}

function editDistance<T>(left: readonly T[], right: readonly T[]): number {
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= right.length; j += 1) {
      current[j] = Math.min(
        (current[j - 1] ?? 0) + 1,
        (previous[j] ?? 0) + 1,
        (previous[j - 1] ?? 0) + (left[i - 1] === right[j - 1] ? 0 : 1)
      );
    }
    previous = current;
  }
  return previous[right.length] ?? 0;
}

export function wordErrorRate(reference: string, hypothesis: string): number {
  const gold = normalizeWords(reference);
  if (gold.length === 0) return hypothesis.trim() ? 1 : 0;
  return editDistance(gold, normalizeWords(hypothesis)) / gold.length;
}

export function characterErrorRate(reference: string, hypothesis: string): number {
  const gold = Array.from(reference.toLowerCase().replace(/\s+/g, " ").trim());
  if (gold.length === 0) return hypothesis.trim() ? 1 : 0;
  const actual = Array.from(hypothesis.toLowerCase().replace(/\s+/g, " ").trim());
  return editDistance(gold, actual) / gold.length;
}

function minorUnits(amountEur: number | undefined): number | undefined {
  return amountEur === undefined ? undefined : Math.round(amountEur * 100);
}

function expectedFields(
  row: BenchmarkInventoryRow,
  now: Date
): Record<string, unknown> {
  const fields: Record<string, unknown> = { intent: row.expectedIntent };
  const amountMinor = minorUnits(row.expectedAmountEur);
  if (amountMinor !== undefined) {
    fields.amountMinor = amountMinor;
    fields.currency = "EUR";
  }
  if (row.expectedQuantity !== undefined) fields.quantity = row.expectedQuantity;
  if (row.expectedProduct) fields.product = row.expectedProduct;
  const shippingMinor = minorUnits(row.expectedShippingEur);
  if (shippingMinor !== undefined) fields.shippingMinor = shippingMinor;
  if (row.expectedCountry) fields.country = row.expectedCountry;
  if (row.expectedCategory) fields.category = row.expectedCategory;
  if (row.expectedReference) fields.orderReference = row.expectedReference;
  if (row.expectedDatePhrase) {
    const date = parseUtterance(row.expectedDatePhrase, { now }).date;
    if (date) fields.date = date;
  }
  return fields;
}

export function scoreBenchmark(input: {
  inventory: readonly BenchmarkInventoryRow[];
  predictions: readonly BenchmarkPrediction[];
  now?: Date;
}): BenchmarkReport {
  const now = input.now ?? new Date();
  const predictions = new Map(input.predictions.map((item) => [item.sentenceId, item]));
  const failures: BenchmarkFailure[] = [];
  let intentCorrect = 0;
  let amountCorrect = 0;
  let allFieldsCorrect = 0;
  let dateApplicable = 0;
  let dateCorrect = 0;
  let werTotal = 0;
  let cerTotal = 0;
  let transcriptTotal = 0;

  for (const row of input.inventory) {
    const prediction = predictions.get(row.sentenceId);
    const parsed = prediction
      ? (prediction.parsed ?? parseUtterance(prediction.transcript, { now }))
      : undefined;
    const expected = expectedFields(row, now);
    const reasons: string[] = [];

    if (parsed?.intent === row.expectedIntent) intentCorrect += 1;
    else reasons.push(`intent: expected ${row.expectedIntent}, got ${parsed?.intent ?? "none"}`);

    if (expected.amountMinor === undefined || parsed?.amountMinor === expected.amountMinor) {
      amountCorrect += 1;
    } else {
      reasons.push(
        `amount: expected ${String(expected.amountMinor)}, got ${String(parsed?.amountMinor)}`
      );
    }

    let fieldsMatch = true;
    for (const [key, value] of Object.entries(expected)) {
      if ((parsed as Record<string, unknown> | undefined)?.[key] !== value) {
        fieldsMatch = false;
        reasons.push(
          `${key}: expected ${String(value)}, got ${String(
            (parsed as Record<string, unknown> | undefined)?.[key]
          )}`
        );
      }
    }
    if (fieldsMatch) allFieldsCorrect += 1;

    if (expected.date !== undefined) {
      dateApplicable += 1;
      if (parsed?.date === expected.date) dateCorrect += 1;
    }

    if (row.goldTranscript && prediction?.transcript) {
      werTotal += wordErrorRate(row.goldTranscript, prediction.transcript);
      cerTotal += characterErrorRate(row.goldTranscript, prediction.transcript);
      transcriptTotal += 1;
    }

    if (reasons.length > 0) failures.push({ sentenceId: row.sentenceId, reasons });
  }

  const total = input.inventory.length;
  const intentAmountRate = total === 0 ? 0 : Math.min(intentCorrect, amountCorrect) / total;
  const allFieldsRate = total === 0 ? 0 : allFieldsCorrect / total;
  const dateRate = dateApplicable === 0 ? 1 : dateCorrect / dateApplicable;
  const gate = {
    intentAmount: intentAmountRate >= 0.9,
    allFields: allFieldsRate >= 0.85,
    dates: dateRate >= 0.95,
    pass: false
  };
  gate.pass = gate.intentAmount && gate.allFields && gate.dates;

  return {
    total,
    predicted: predictions.size,
    intentCorrect,
    amountCorrect,
    allFieldsCorrect,
    dateApplicable,
    dateCorrect,
    intentAmountRate,
    allFieldsRate,
    dateRate,
    averageWer: transcriptTotal === 0 ? 0 : werTotal / transcriptTotal,
    averageCer: transcriptTotal === 0 ? 0 : cerTotal / transcriptTotal,
    gate,
    failures
  };
}

export function formatBenchmarkReport(
  report: BenchmarkReport,
  meta: { runId: string; provider: string; modelVersion: string }
): string {
  return [
    `# Darija benchmark ${meta.runId}`,
    "",
    `Provider: ${meta.provider} · Model: ${meta.modelVersion}`,
    "",
    "| Metric | Result | Gate |",
    "|---|---|---|",
    `| Correct intent and amount | ${report.intentCorrect}/${report.total} (${(report.intentAmountRate * 100).toFixed(1)}%) | ${report.gate.intentAmount ? "pass" : "fail"} |`,
    `| Correct all fields | ${report.allFieldsCorrect}/${report.total} (${(report.allFieldsRate * 100).toFixed(1)}%) | ${report.gate.allFields ? "pass" : "fail"} |`,
    `| Number/date | ${report.dateCorrect}/${report.dateApplicable} (${(report.dateRate * 100).toFixed(1)}%) | ${report.gate.dates ? "pass" : "fail"} |`,
    `| Word error rate | ${(report.averageWer * 100).toFixed(1)}% | - |`,
    `| Character error rate | ${(report.averageCer * 100).toFixed(1)}% | - |`,
    "",
    `Overall: **${report.gate.pass ? "PASS" : "FAIL"}**`,
    "",
    "## Failures",
    "",
    ...(report.failures.length === 0
      ? ["None."]
      : report.failures.map(
          (failure) => `- ${failure.sentenceId}: ${failure.reasons.join("; ")}`
        ))
  ].join("\n");
}
