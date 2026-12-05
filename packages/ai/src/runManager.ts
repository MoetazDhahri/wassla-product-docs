import { randomUUID } from "node:crypto";
import { MAX_TOOL_CALLS_PER_RUN } from "./policy.ts";
import type { AgentName, PolicyOutcome, RunRecord, ToolName } from "./types.ts";

export class RunBudgetExceededError extends Error {
  constructor() {
    super(`a run may use at most ${MAX_TOOL_CALLS_PER_RUN} tool calls`);
    this.name = "RunBudgetExceededError";
  }
}

export interface CreateRunInput {
  agent: AgentName;
  userId: string;
  modelVersion: string;
  promptId: string;
  promptVersion: number;
  now?: Date;
}

export interface FinishRunInput {
  outcome: string;
  inputTokens?: number;
  outputTokens?: number;
  costEur?: number;
  now?: Date;
}

export class RunManager {
  private readonly runs = new Map<string, RunRecord>();

  createRun(input: CreateRunInput): RunRecord {
    const run: RunRecord = {
      id: randomUUID(),
      agent: input.agent,
      userId: input.userId,
      modelVersion: input.modelVersion,
      promptId: input.promptId,
      promptVersion: input.promptVersion,
      startedAt: input.now ?? new Date(),
      toolCalls: 0,
      inputTokens: 0,
      outputTokens: 0,
      costEur: 0,
      toolLog: []
    };
    this.runs.set(run.id, run);
    return structuredClone(run);
  }

  recordToolCall(
    runId: string,
    tool: ToolName,
    decision: PolicyOutcome,
    at: Date = new Date()
  ): RunRecord {
    const run = this.runs.get(runId);
    if (!run) throw new Error("run not found");
    if (run.toolCalls >= MAX_TOOL_CALLS_PER_RUN) throw new RunBudgetExceededError();

    run.toolCalls += 1;
    run.toolLog = [...run.toolLog, { tool, decision, at }];
    return structuredClone(run);
  }

  finish(runId: string, input: FinishRunInput): RunRecord {
    const run = this.runs.get(runId);
    if (!run) throw new Error("run not found");
    run.finishedAt = input.now ?? new Date();
    run.outcome = input.outcome;
    run.inputTokens = input.inputTokens ?? run.inputTokens;
    run.outputTokens = input.outputTokens ?? run.outputTokens;
    run.costEur = input.costEur ?? run.costEur;
    return structuredClone(run);
  }

  get(runId: string): RunRecord | undefined {
    const run = this.runs.get(runId);
    return run ? structuredClone(run) : undefined;
  }
}
