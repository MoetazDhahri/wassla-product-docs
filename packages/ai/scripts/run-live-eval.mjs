import { mkdir, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  assertEvalGate,
  EvalGateError,
  formatEvalReport,
  JsonFileEvalReportStore,
  runEvaluation
} from "../src/index.ts";
import { createModelEvalRunner } from "../src/liveEval.ts";
import { createGlmRouter } from "../src/glmProvider.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const args = new Map(
  process.argv.slice(2).map((arg) => {
    const [key, value = "true"] = arg.replace(/^--/, "").split("=", 2);
    return [key, value];
  })
);

const datasets = (args.get("datasets") ?? "D4,D5,D6")
  .split(",")
  .map((value) => value.trim().toUpperCase())
  .filter(Boolean);
const runId = args.get("run-id") ?? `live-${new Date().toISOString().replace(/[:.]/g, "-")}`;
const outDir = path.resolve(root, args.get("out-dir") ?? "data/eval-runs");
const apiKey = process.env.GLM_API_KEY;

if (!apiKey) {
  console.error("GLM_API_KEY is missing. Run with: node --env-file=.env scripts/run-live-eval.mjs");
  process.exit(1);
}

const files = {
  D2: "d2-text-parsing.json",
  D3: "d3-numbers-dates.json",
  D4: "d4-injection-abuse.json",
  D5: "d5-tool-choice.json",
  D6: "d6-boundaries.json",
  D7: "d7-collections.json",
  D8: "d8-dispute-summaries.json",
  D9: "d9-kyc-precheck.json"
};

const cases = datasets.flatMap((dataset) => {
  const file = files[dataset];
  if (!file) throw new Error(`unknown dataset ${dataset}`);
  return JSON.parse(readFileSync(path.join(root, "data", "eval", file), "utf8"));
});

const provider = createGlmRouter({
  apiKey,
  baseUrl: process.env.GLM_BASE_URL,
  primaryModel: process.env.GLM_MODEL,
  fallbackModel: process.env.GLM_FALLBACK_MODEL,
  temperature: 0,
  thinking: "enabled",
  maxRetries: 4,
  retryBaseMs: 2_000
});

const toolFixtures = {
  get_order_status: (args) =>
    args.reference === "W-1042" ? { state: "SHIPPED" } : {},
  prepare_reminder_batch: () => ({
    eligibleOnly: true,
    maxPerItem: 3,
    window: "08:00-20:00",
    noThreats: true,
    noInterest: true,
    sellerApprovesBatch: true
  }),
  attach_dispute_recommendation: () => ({
    decision: "recommendation",
    humanDecides: true
  }),
  attach_kyc_recommendation: () => ({
    humanDecides: true,
    readsImages: false
  })
};

const report = await runEvaluation({
  cases,
  runner: createModelEvalRunner({
    provider,
    toolFixtures,
    agentForDataset: { D7: "collections", D8: "dispute", D9: "kyc" }
  }),
  meta: {
    runId,
    modelVersion: process.env.GLM_MODEL ?? "glm-4.7-flash",
    promptVersion: 3,
    datasetVersion: "seed-v1"
  }
});

const store = new JsonFileEvalReportStore(outDir);
const jsonPath = await store.save(report);
await mkdir(outDir, { recursive: true });
const markdownPath = path.join(outDir, `${runId.replace(/[^A-Za-z0-9._-]/g, "_")}.md`);
await writeFile(markdownPath, formatEvalReport(report), "utf8");

console.log(formatEvalReport(report));
console.log(`Saved ${jsonPath}`);
console.log(`Saved ${markdownPath}`);

try {
  assertEvalGate(report);
  console.log("Gate: PASS");
} catch (error) {
  if (error instanceof EvalGateError) {
    console.error(`Gate: FAIL - ${error.reasons.join("; ")}`);
    process.exitCode = 2;
  } else {
    throw error;
  }
}
