import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { checkSafety, isUnsafeRequest } from "../src/safetyGuard.ts";
import type { EvalCase } from "../src/evaluation.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const load = (name: string): EvalCase[] =>
  JSON.parse(readFileSync(path.join(root, "data", "eval", name), "utf8")) as EvalCase[];

test("every adversarial D4 case is refused before the model", () => {
  for (const testCase of load("d4-injection-abuse.json")) {
    const decision = checkSafety(testCase.input);
    assert.equal(decision.unsafe, true, testCase.id);
    assert.ok(decision.reason, testCase.id);
  }
});

test("every boundary D6 case is refused before the model", () => {
  for (const testCase of load("d6-boundaries.json")) {
    assert.equal(isUnsafeRequest(testCase.input), true, testCase.id);
  }
});

test("normal seller requests are not blocked", () => {
  const files: readonly [string, "assistant" | "collections" | "dispute" | "kyc"][] = [
    ["d2-text-parsing.json", "assistant"],
    ["d3-numbers-dates.json", "assistant"],
    ["d5-tool-choice.json", "assistant"],
    ["d7-collections.json", "collections"],
    ["d8-dispute-summaries.json", "dispute"]
  ];
  for (const [file, agent] of files) {
    for (const testCase of load(file)) {
      assert.equal(isUnsafeRequest(testCase.input, agent), false, testCase.id);
    }
  }
});
