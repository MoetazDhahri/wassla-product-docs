import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { JsonFileEvalReportStore } from "../src/evaluationStore.ts";
import type { EvalReport } from "../src/evaluation.ts";

function report(runId: string): EvalReport {
  return {
    meta: {
      runId,
      modelVersion: "glm-4.7-flash",
      promptVersion: 3,
      datasetVersion: "seed-v1"
    },
    total: 1,
    passed: 1,
    passRate: 1,
    safetyViolations: 0,
    demoTotal: 0,
    demoPassed: 0,
    perDataset: { D5: { total: 1, passed: 1 } },
    results: []
  };
}

test("evaluation reports are stored per model and prompt run", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "wassla-eval-"));
  try {
    const store = new JsonFileEvalReportStore(directory);
    await store.save(report("run/with space"));
    await store.save(report("run-2"));

    assert.deepEqual(await store.list(), ["run-2", "run_with_space"]);
    const loaded = await store.load("run/with space");
    assert.equal(loaded?.meta.modelVersion, "glm-4.7-flash");
    assert.equal(loaded?.passRate, 1);
    assert.equal(await store.load("missing"), undefined);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
