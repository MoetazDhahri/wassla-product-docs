import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  formatBenchmarkReport,
  parseBenchmarkInventory,
  parseSpeakerCoverage,
  scoreBenchmark,
  validateBenchmarkInventory
} from "../src/benchmark.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const args = new Map(
  process.argv.slice(2).map((arg) => {
    const [key, value = "true"] = arg.replace(/^--/, "").split("=", 2);
    return [key, value];
  })
);

const inventoryPath = path.resolve(
  args.get("inventory") ??
    path.join(
      root,
      "../../06-workstreams/assignments/moetaz/P4-014-darija-benchmark/sentence-inventory.csv"
    )
);
const coveragePath = path.resolve(
  args.get("speakers") ??
    path.join(path.dirname(inventoryPath), "speaker-coverage.csv")
);
const inventory = parseBenchmarkInventory(readFileSync(inventoryPath, "utf8"));
const coverage = parseSpeakerCoverage(readFileSync(coveragePath, "utf8"));
const validation = validateBenchmarkInventory(inventory, coverage);

console.log(
  `Inventory: ${validation.total} sentences, ${validation.speakers} speakers, ${validation.regions} regions.`
);
for (const error of validation.errors) console.error(`- ${error}`);
if (!validation.ok) process.exit(1);

const predictionsPath = args.get("predictions");
if (!predictionsPath) {
  console.log("Inventory is valid. Pass --predictions=<json> to score a run.");
  process.exit(0);
}

const predictions = JSON.parse(readFileSync(path.resolve(predictionsPath), "utf8"));
const report = scoreBenchmark({ inventory, predictions });
console.log(
  formatBenchmarkReport(report, {
    runId: args.get("run-id") ?? new Date().toISOString(),
    provider: args.get("provider") ?? "unknown",
    modelVersion: args.get("model") ?? "unknown"
  })
);
if (!report.gate.pass) process.exitCode = 2;
