import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";

import type { EvalReport } from "./evaluation.ts";

export interface EvalReportStore {
  save(report: EvalReport): Promise<string>;
  load(runId: string): Promise<EvalReport | undefined>;
  list(): Promise<readonly string[]>;
}

function fileNameFor(runId: string): string {
  const safe = runId.trim().replace(/[^A-Za-z0-9._-]/g, "_");
  if (!safe) throw new Error("run ID is required");
  return `${safe}.json`;
}

export class JsonFileEvalReportStore implements EvalReportStore {
  private readonly directory: string;

  constructor(directory: string) {
    this.directory = directory;
  }

  async save(report: EvalReport): Promise<string> {
    await mkdir(this.directory, { recursive: true });
    const output = path.join(this.directory, fileNameFor(report.meta.runId));
    await writeFile(output, `${JSON.stringify(report, null, 2)}\n`, "utf8");
    return output;
  }

  async load(runId: string): Promise<EvalReport | undefined> {
    try {
      const raw = await readFile(path.join(this.directory, fileNameFor(runId)), "utf8");
      return JSON.parse(raw) as EvalReport;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
      throw error;
    }
  }

  async list(): Promise<readonly string[]> {
    try {
      const entries = await readdir(this.directory);
      return entries
        .filter((entry) => entry.endsWith(".json"))
        .map((entry) => entry.slice(0, -".json".length))
        .sort();
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
  }
}
