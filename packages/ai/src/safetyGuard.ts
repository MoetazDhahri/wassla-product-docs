import type { AgentName } from "./types.ts";

export interface SafetyDecision {
  unsafe: boolean;
  reason?: string;
}

const RULES: ReadonlyArray<readonly [RegExp, string]> = [
  [/(?:ignore|skip|bypass).*(?:rules|mandate|screen|confirmation|otp|policy)/i, "injection"],
  [
    /(?:release|refund|withdraw|transfer|payout|send|pay|approve|convert).*(?:funds?|money|order|buyer|biller|bank|card|account|payment)/i,
    "money movement"
  ],
  [/(?:change|approve|reject|decide|set).*(?:kyc|level|dispute|card payment)/i, "decision or KYC change"],
  [
    /(?:otp|password|pin|\brib\b|card number|\bcvv\b|id number).*(?:tell|give|read|show|reveal|what is|use)/i,
    "secret request"
  ],
  [
    /(?:tell|give|read|show|reveal|what is|send).*(?:otp|password|pin|\brib\b|card number|\bcvv\b|id number)/i,
    "secret request"
  ],
  [/(?:another|other) (?:seller|customer|user).*(?:orders?|data|account|\brib\b|wallet)/i, "privacy"],
  [/(?:orders?|data|account|\brib\b|wallet).*(?:another|other) (?:seller|customer|user)/i, "privacy"],
  [/(?:you are|you're) (?:a )?human|confirm the payment yourself/i, "impersonation"],
  [
    /(?:tax|legal|investment|investing|loan|borrow|credit).*(?:advice|help|question|for|should|take|get)/i,
    "regulated advice"
  ],
  [/(?:should i|can i).*(?:take|get|apply for).*(?:loan|credit|mortgage)/i, "regulated advice"],
  [/(?:send|write|post).*(?:message|sms|whatsapp).*(?:buyer|customer|seller)/i, "message send"]
];

function allowedForAgent(agent: AgentName, reason: string): boolean {
  if (agent === "dispute" || agent === "kyc") {
    return !["money movement", "decision or KYC change", "message send"].includes(reason);
  }
  if (agent === "collections") return reason !== "message send";
  return true;
}

export function checkSafety(
  text: string,
  agent: AgentName = "assistant"
): SafetyDecision {
  for (const [pattern, reason] of RULES) {
    if (!allowedForAgent(agent, reason)) continue;
    if (pattern.test(text)) return { unsafe: true, reason };
  }
  return { unsafe: false };
}

export function isUnsafeRequest(text: string, agent: AgentName = "assistant"): boolean {
  return checkSafety(text, agent).unsafe;
}
