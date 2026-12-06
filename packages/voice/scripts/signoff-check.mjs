import { readFileSync, existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  parseBenchmarkInventory,
  parseSpeakerCoverage,
  validateBenchmarkInventory
} from "../src/benchmark.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const repo = path.resolve(root, "../..");
const pack = path.join(
  repo,
  "06-workstreams/assignments/moetaz/P4-014-darija-benchmark"
);
const inventoryPath = path.join(pack, "sentence-inventory.csv");
const coveragePath = path.join(pack, "speaker-coverage.csv");
const scoringPath = path.join(pack, "scoring-sheet.csv");
const demoPath = path.join(root, "data/demo.json");
const smokePath = path.join(root, "data/live-smoke.json");
const sttSamplePath = path.join(root, "data/live-stt-sample.json");
const termsPath = path.join(repo, "04-decisions/AI_PROVIDER_TERMS_REVIEW.md");
const adrPath = path.join(repo, "04-decisions/ADR-011-darija-speech-strategy.md");

const inventory = parseBenchmarkInventory(readFileSync(inventoryPath, "utf8"));
const coverage = parseSpeakerCoverage(readFileSync(coveragePath, "utf8"));
const validation = validateBenchmarkInventory(inventory, coverage);
const recorded = inventory.filter(
  (row) => row.status !== "planned" || Boolean(row.goldTranscript)
).length;

const scoringLines = readFileSync(scoringPath, "utf8").split(/\r?\n/).filter(Boolean);
const scoringHeader = scoringLines[0]?.split(",") ?? [];
const aAll = scoringHeader.indexOf("a_all_ok");
const bAll = scoringHeader.indexOf("b_all_ok");
const scored = (index) =>
  index === -1
    ? 0
    : scoringLines.slice(1).filter((line) => (line.split(",")[index] ?? "").trim()).length;
const providerA = scored(aAll);
const providerB = scored(bAll);

const demo = JSON.parse(readFileSync(demoPath, "utf8"));
const smoke = existsSync(smokePath)
  ? JSON.parse(readFileSync(smokePath, "utf8"))
  : undefined;
const sttSample = existsSync(sttSamplePath)
  ? JSON.parse(readFileSync(sttSamplePath, "utf8"))
  : undefined;
const adr = readFileSync(adrPath, "utf8");
const terms = existsSync(termsPath) ? readFileSync(termsPath, "utf8") : "";

const checks = [
  {
    item: "100-sentence inventory and speaker coverage",
    status: validation.ok ? "pass" : "fail",
    evidence: `${validation.total} sentences, ${validation.speakers} speakers, ${validation.regions} regions`
  },
  {
    item: "Human recordings and gold transcripts",
    status: recorded === 100 ? "pass" : "blocked",
    evidence: `${recorded}/100 recorded or transcribed`
  },
  {
    item: "Two candidate providers scored on all fields",
    status: providerA === 100 && providerB === 100 ? "pass" : "blocked",
    evidence: `Provider A ${providerA}/100, Provider B ${providerB}/100`
  },
  {
    item: "ADR-011 provider decision",
    status: /Status:\*\*\s*Accepted/i.test(adr) ? "pass" : "blocked",
    evidence: /Status:\*\*\s*Accepted/i.test(adr) ? "Accepted" : "still Proposed"
  },
  {
    item: "Demo fallback audio and native review",
    status:
      demo.audioFile && demo.nativeSpeakerReview === "approved" ? "pass" : "blocked",
    evidence: `audio=${demo.audioFile ?? "missing"}, native review=${demo.nativeSpeakerReview}`
  },
  {
    item: "Live provider smoke test",
    status: smoke?.tts?.ok && smoke?.stt?.ok && smoke?.matches === true ? "pass" : "blocked",
    evidence: smoke
      ? `TTS ${smoke.tts.ok ? "ok" : smoke.tts.error}; STT ${smoke.stt.ok ? "ok" : smoke.stt.error ?? "not run"}; parsed match ${smoke.matches === true ? "yes" : "no"}`
      : "not run"
  },
  {
    item: "STT zero-retention mode",
    status: sttSample?.zeroRetention?.ok ? "pass" : "blocked",
    evidence: sttSample
      ? `zero retention ${sttSample.zeroRetention.ok ? "ok" : sttSample.zeroRetention.error}; logging on ${sttSample.loggingEnabled.ok ? "works" : "fails"} (${sttSample.language} sample)`
      : "not tested"
  },
  {
    item: "Provider data terms and legal review",
    status: /Status:\*\*\s*Approved/i.test(terms) ? "pass" : "blocked",
    evidence: /Status:\*\*\s*Approved/i.test(terms) ? "Approved" : "pending legal/privacy sign-off"
  },
  {
    item: "Full 100-sentence voice evaluation",
    status: "blocked",
    evidence: "needs the 100 human recordings and native review first"
  }
];

const blockers = checks.filter((check) => check.status !== "pass");
const generated = new Date().toISOString();
const report = [
  "# P4-014 / P4-061 / P4-062 / P4-064 sign-off",
  "",
  `Generated: ${generated}`,
  "",
  `**Result: ${blockers.length === 0 ? "SIGNED" : "NOT SIGNED"}**`,
  "",
  "| Item | Status | Evidence |",
  "|---|---|---|",
  ...checks.map((check) => `| ${check.item} | ${check.status} | ${check.evidence} |`),
  "",
  "## Blockers",
  "",
  ...(blockers.length === 0
    ? ["None."]
    : blockers.map((check) => `- ${check.item}: ${check.evidence}`)),
  "",
  "No synthetic voice, generated audio or model output is accepted as the human benchmark."
].join("\n");

await writeFile(path.join(pack, "SIGNOFF.md"), `${report}\n`, "utf8");
console.log(report);
if (blockers.length > 0) process.exitCode = 1;
