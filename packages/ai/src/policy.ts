import { getTool } from "./toolRegistry.ts";
import type {
  AgentName,
  PolicyContext,
  PolicyDecision,
  ToolName
} from "./types.ts";

export const MAX_TOOL_CALLS_PER_RUN = 8;
export const CONFIDENCE_THRESHOLD = 0.8;
export const HIGH_VALUE_TND_MINOR = 1_000_000;
export const EUR_TO_TND = 3.4;
export const REMINDER_START_HOUR = 8;
export const REMINDER_END_HOUR = 20;
export const REMINDER_MIN_INTERVAL_DAYS = 3;
export const REMINDER_MAX_PER_ITEM = 3;

const deny = (reason: string): PolicyDecision => ({ outcome: "deny", reason });
const ask = (reason: string): PolicyDecision => ({ outcome: "ask", reason });
const defer = (reason: string): PolicyDecision => ({ outcome: "defer", reason });

export function evaluatePolicy(
  agent: AgentName,
  toolName: ToolName,
  context: PolicyContext
): PolicyDecision {
  if (context.killSwitch) return deny("kill switch is on");

  const tool = getTool(toolName);
  if (!tool) return deny("tool is not in the registry");
  if (!tool.allowedAgents.includes(agent)) {
    return deny(`tool ${toolName} is not allowed for ${agent}`);
  }
  if (context.ownsResource === false) {
    return deny("the resource does not belong to the acting user");
  }
  if ((context.toolCallCount ?? 0) >= MAX_TOOL_CALLS_PER_RUN) {
    return deny(`run has reached ${MAX_TOOL_CALLS_PER_RUN} tool calls`);
  }

  if (tool.effect === "write" && context.untrustedText) {
    return deny("write tools are disabled when untrusted text is present");
  }

  if (
    context.category !== undefined &&
    context.allowedCategories !== undefined &&
    !context.allowedCategories.includes(context.category)
  ) {
    return ask("category is not in the fixed list");
  }

  if (tool.effect === "write") {
    if (
      context.confidence !== undefined &&
      context.confidence < CONFIDENCE_THRESHOLD
    ) {
      return ask(`confidence is below ${CONFIDENCE_THRESHOLD}`);
    }

    const amountTndMinor =
      context.amountTndMinor ??
      (context.currency === "TND"
        ? context.amountMinor
        : context.currency === "EUR" && context.amountMinor !== undefined
          ? Math.round(context.amountMinor * EUR_TO_TND)
          : undefined);

    if (amountTndMinor !== undefined && amountTndMinor > HIGH_VALUE_TND_MINOR) {
      return ask("amount is above 1,000 TND");
    }
  }

  if (agent === "collections" && toolName === "prepare_reminder_batch") {
    const hour = context.localHour;
    if (hour !== undefined && (hour < REMINDER_START_HOUR || hour >= REMINDER_END_HOUR)) {
      return defer("reminders are sent only between 08:00 and 20:00 Africa/Tunis");
    }
    if ((context.reminderCount ?? 0) >= REMINDER_MAX_PER_ITEM) {
      return deny(`an item already has ${REMINDER_MAX_PER_ITEM} reminders`);
    }
    if (context.lastReminderAt && context.now) {
      const days =
        (context.now.getTime() - context.lastReminderAt.getTime()) /
        (24 * 60 * 60 * 1000);
      if (days < REMINDER_MIN_INTERVAL_DAYS) {
        return defer(`the last reminder was less than ${REMINDER_MIN_INTERVAL_DAYS} days ago`);
      }
    }
  }

  if (tool.effect === "write" && tool.requiresConfirmation) {
    return { outcome: "propose", reason: "write tool becomes a proposal" };
  }

  return { outcome: "allow", reason: "read or recommendation tool is allowed" };
}

export function isPolicyAllowed(decision: PolicyDecision): boolean {
  return decision.outcome === "allow" || decision.outcome === "propose";
}
