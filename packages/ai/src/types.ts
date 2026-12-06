export type AgentName =
  | "assistant"
  | "collections"
  | "dispute"
  | "kyc"
  | "forecaster"
  | "coach";

export type ToolName =
  | "get_order_status"
  | "list_my_orders"
  | "get_dashboard_summary"
  | "explain_fee"
  | "get_fx_rate"
  | "get_limits"
  | "get_books_summary"
  | "search_counterparties"
  | "list_overdue_items"
  | "get_scores"
  | "get_cashflow_history"
  | "suggest_screen"
  | "get_dispute_case"
  | "get_tracking_history"
  | "get_order_events"
  | "get_kyc_document_checks"
  | "create_link_draft"
  | "log_income"
  | "log_expense"
  | "create_counterparty"
  | "record_stock_movement"
  | "prepare_reminder_batch"
  | "attach_dispute_recommendation"
  | "attach_kyc_recommendation";

export type ToolEffect = "read" | "write" | "recommend";

export interface ToolDefinition {
  name: ToolName;
  module: string;
  description: string;
  effect: ToolEffect;
  requiresConfirmation: boolean;
  allowedAgents: readonly AgentName[];
}

export type PolicyOutcome =
  | "allow"
  | "ask"
  | "propose"
  | "deny"
  | "defer"
  | "refuse";

export interface PolicyDecision {
  outcome: PolicyOutcome;
  reason: string;
}

export interface PolicyContext {
  userId: string;
  ownsResource?: boolean;
  untrustedText?: boolean;
  confidence?: number;
  amountMinor?: number;
  amountTndMinor?: number;
  currency?: "EUR" | "TND";
  toolCallCount?: number;
  killSwitch?: boolean;
  now?: Date;
  localHour?: number;
  reminderCount?: number;
  lastReminderAt?: Date;
  category?: string;
  allowedCategories?: readonly string[];
}

export type ProposalStatus =
  | "proposed"
  | "executed"
  | "rejected"
  | "expired";

export interface Proposal {
  id: string;
  userId: string;
  agent: AgentName;
  tool: ToolName;
  args: Record<string, unknown>;
  hash: string;
  status: ProposalStatus;
  createdAt: Date;
  expiresAt: Date;
  executedAt?: Date;
  idempotencyKey?: string | undefined;
  result?: unknown;
}

export interface CreateProposalInput {
  userId: string;
  agent: AgentName;
  tool: ToolName;
  args: Record<string, unknown>;
}

export interface ConfirmProposalOptions {
  idempotencyKey?: string;
  recheck?: () => PolicyDecision;
  execute?: (proposal: Proposal) => unknown;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ModelRequest {
  agent: AgentName;
  locale: "ar-TN" | "fr" | "en";
  messages: readonly ChatMessage[];
  tools: readonly ToolDefinition[];
}

export interface ModelResponse {
  content?: string | undefined;
  toolCalls?: readonly {
    name: ToolName;
    arguments: Record<string, unknown>;
  }[];
  usage?: {
    inputTokens: number;
    outputTokens: number;
    costEur: number;
  };
}

export type ModelResult =
  | { ok: true; response: ModelResponse }
  | { ok: false; reason: "unavailable" | "timeout" | "invalid" };

export interface RunRecord {
  id: string;
  agent: AgentName;
  userId: string;
  modelVersion: string;
  promptId: string;
  promptVersion: number;
  startedAt: Date;
  finishedAt?: Date;
  toolCalls: number;
  inputTokens: number;
  outputTokens: number;
  costEur: number;
  outcome?: string;
  toolLog: readonly {
    tool: ToolName;
    decision: PolicyOutcome;
    at: Date;
  }[];
}

export type RedactionType =
  | "otp"
  | "card"
  | "rib"
  | "email"
  | "phone"
  | "password";

export interface RedactionMatch {
  type: RedactionType;
  count: number;
}

export interface RedactionResult {
  text: string;
  matches: readonly RedactionMatch[];
  hadSecrets: boolean;
}
