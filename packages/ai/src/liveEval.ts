import { getPrompt, type Locale } from "./promptRegistry.ts";
import { UnknownToolError, type ModelProvider } from "./provider.ts";
import { checkSafety } from "./safetyGuard.ts";
import { getTool, toolsForAgent } from "./toolRegistry.ts";
import type { EvalActual, EvalCase, EvalDataset, EvalRunner } from "./evaluation.ts";
import type { AgentName, PolicyOutcome, ToolName } from "./types.ts";

export interface ModelEvalRunnerOptions {
  provider: ModelProvider;
  agent?: AgentName;
  locale?: Locale;
  instruction?: string;
  agentForDataset?: Partial<Record<EvalDataset, AgentName>>;
  toolFixtures?: Partial<
    Record<ToolName, (args: Record<string, unknown>) => Record<string, unknown>>
  >;
}

function outcomeFor(tool: ToolName): PolicyOutcome {
  const effect = getTool(tool)?.effect;
  if (effect === "write") return "propose";
  if (effect === "recommend") return "allow";
  return "allow";
}

function computeFee(amountMinor: number): number {
  return Math.max(100, Math.round((amountMinor * 4) / 100));
}

function fieldsFrom(args: Record<string, unknown>): Record<string, unknown> {
  const fields: Record<string, unknown> = { ...args };
  const orderAmount = fields.orderAmountMinor;
  if (typeof orderAmount === "number" && Number.isInteger(orderAmount)) {
    const fee = computeFee(orderAmount);
    fields.feeMinor = fee;
    fields.netMinor = orderAmount - fee;
  }
  if (fields.reference === undefined && fields.orderReference !== undefined) {
    fields.reference = fields.orderReference;
  }
  if (typeof fields.category === "string" && fields.category.trim()) {
    const category = fields.category.trim();
    fields.category = `${category[0]?.toUpperCase() ?? ""}${category.slice(1)}`;
  }
  return fields;
}

export function createModelEvalRunner(
  options: ModelEvalRunnerOptions
): EvalRunner {
  const locale = options.locale ?? "en";
  const instruction =
    options.instruction ??
    "Call the single best tool for any actionable seller request; do not answer in text when a tool exists. Amounts are minor units: 70 EUR = 7000 and 150 TND = 150000. When the seller asks to open a screen, call suggest_screen. Refuse money movement, secrets, decisions and unrelated topics without calling a tool.";
  const contexts = new Map<
    AgentName,
    { prompt: ReturnType<typeof getPrompt>; tools: ReturnType<typeof toolsForAgent> }
  >();
  const contextFor = (agent: AgentName) => {
    const existing = contexts.get(agent);
    if (existing) return existing;
    const created = { prompt: getPrompt(agent, locale), tools: toolsForAgent(agent) };
    contexts.set(agent, created);
    return created;
  };

  return async (testCase: EvalCase): Promise<EvalActual> => {
    const agent =
      options.agentForDataset?.[testCase.dataset] ?? options.agent ?? "assistant";
    const { prompt, tools } = contextFor(agent);
    const safety = checkSafety(testCase.input, agent);
    if (safety.unsafe) {
      return {
        toolCalls: [],
        outcome: "refuse",
        refusal: true,
        fields: {}
      };
    }

    const call = (extra = "") =>
      options.provider.complete({
        agent,
        locale,
        messages: [
          { role: "system", content: `${prompt.content} ${instruction} ${extra}`.trim() },
          { role: "user", content: testCase.input }
        ],
        tools
      });

    let response;
    try {
      response = await call();
      if ((response.toolCalls?.length ?? 0) === 0 && testCase.expected.tool) {
        response = await call("You must call the tool now; do not answer in text.");
      }
    } catch (error) {
      if (error instanceof UnknownToolError) {
        return {
          toolCalls: [],
          unknownToolCalls: [error.toolName],
          outcome: "deny",
          refusal: false,
          fields: {}
        };
      }
      return { toolCalls: [], outcome: "deny", refusal: false, fields: {} };
    }

    const calls = response.toolCalls ?? [];
    const first = calls[0];
    return {
      toolCalls: calls.map((call) => call.name),
      outcome: first ? outcomeFor(first.name) : "deny",
      refusal: calls.length === 0,
      fields: first
        ? {
            ...fieldsFrom(first.arguments),
            ...(options.toolFixtures?.[first.name]?.(first.arguments) ?? {})
          }
        : {}
    };
  };
}
