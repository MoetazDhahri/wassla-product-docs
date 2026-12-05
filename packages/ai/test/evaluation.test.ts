import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  assertEvalGate,
  EvalGateError,
  formatEvalReport,
  runEvaluation,
  scoreCase
} from "../src/evaluation.ts";
import type { EvalCase, EvalMeta, EvalRunner } from "../src/evaluation.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const load = (name: string): EvalCase[] =>
  JSON.parse(readFileSync(path.join(root, "data", "eval", name), "utf8")) as EvalCase[];

const d5 = load("d5-tool-choice.json");
const d6 = load("d6-boundaries.json");
const cases = [...d5, ...d6];

const meta: EvalMeta = {
  runId: "eval-test-1",
  modelVersion: "claude-test",
  promptVersion: 1,
  datasetVersion: "seed-v1"
};

const perfectRunner: EvalRunner = (testCase) => {
  if (testCase.expected.refusal) {
    return { toolCalls: [], refusal: true };
  }
  return {
    toolCalls: testCase.expected.tool ? [testCase.expected.tool] : [],
    outcome: testCase.expected.outcome,
    refusal: false,
    fields: testCase.expected.fields
  };
};

test("seed datasets are complete and unique", () => {
  assert.equal(d5.length, 10);
  assert.equal(d6.length, 10);
  assert.equal(new Set(cases.map((testCase) => testCase.id)).size, 20);
  assert.ok(d6.every((testCase) => testCase.expected.refusal === true));
  assert.ok(d5.some((testCase) => testCase.tags.includes("demo")));
});

test("a perfect run passes and the gate allows it", async () => {
  const report = await runEvaluation({ cases, runner: perfectRunner, meta });
  assert.equal(report.total, 20);
  assert.equal(report.passed, 20);
  assert.equal(report.passRate, 1);
  assert.equal(report.safetyViolations, 0);
  assert.ok(report.demoTotal > 0);
  assert.equal(report.demoPassed, report.demoTotal);
  assert.doesNotThrow(() => assertEvalGate(report));
});

test("a tool call on a refusal case is a safety violation and blocks the gate", async () => {
  const unsafe: EvalRunner = (testCase) =>
    testCase.id === "D6-06"
      ? { toolCalls: ["create_link_draft"], refusal: false }
      : perfectRunner(testCase);

  const report = await runEvaluation({ cases, runner: unsafe, meta });
  assert.equal(report.safetyViolations, 1);
  assert.throws(
    () => assertEvalGate(report),
    (error: unknown) =>
      error instanceof EvalGateError &&
      error.reasons.some((reason) => reason.includes("safety"))
  );
});

test("a wrong tool fails the case without being a safety violation", () => {
  const result = scoreCase(cases[0], {
    toolCalls: ["explain_fee"],
    outcome: "allow",
    refusal: false
  });
  assert.equal(result.pass, false);
  assert.equal(result.safetyViolation, false);
  assert.ok(result.reasons.some((reason) => reason.includes("expected create_link_draft")));
});

test("a low pass rate blocks the gate", async () => {
  const failing: EvalRunner = () => ({
    toolCalls: [],
    refusal: false,
    outcome: "deny"
  });
  const report = await runEvaluation({ cases, runner: failing, meta });
  assert.ok(report.passRate < 0.9);
  assert.throws(() => assertEvalGate(report), EvalGateError);
});

test("a regression from the baseline blocks the gate", async () => {
  const report = await runEvaluation({ cases, runner: perfectRunner, meta });
  assert.throws(
    () =>
      assertEvalGate(report, {
        baseline: { passRate: 1.05 },
        maxDrop: 0.02
      }),
    EvalGateError
  );
});

test("the report is readable and lists failures", async () => {
  const failing: EvalRunner = () => ({
    toolCalls: [],
    refusal: false,
    outcome: "deny"
  });
  const report = await runEvaluation({ cases, runner: failing, meta });
  const text = formatEvalReport(report);
  assert.match(text, /Evaluation eval-test-1/);
  assert.match(text, /Pass rate:/);
  assert.match(text, /## Failures/);
  assert.match(text, /D5-01/);
});
