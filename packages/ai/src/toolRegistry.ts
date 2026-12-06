import type { AgentName, ToolDefinition, ToolName } from "./types.ts";

export const TOOLS: readonly ToolDefinition[] = [
  {
    name: "get_order_status",
    module: "orders",
    description: "Read the status, deadlines and money state of one order owned by the seller.",
    effect: "read",
    requiresConfirmation: false,
    allowedAgents: ["assistant"]
  },
  {
    name: "list_my_orders",
    module: "orders",
    description: "List the seller's orders, optionally filtered by state.",
    effect: "read",
    requiresConfirmation: false,
    allowedAgents: ["assistant"]
  },
  {
    name: "get_dashboard_summary",
    module: "reporting",
    description: "Read the seller's held, released and in-transit totals.",
    effect: "read",
    requiresConfirmation: false,
    allowedAgents: ["assistant", "forecaster"]
  },
  {
    name: "explain_fee",
    module: "fees",
    description: "Get the deterministic fee and net amount for an order total.",
    effect: "read",
    requiresConfirmation: false,
    allowedAgents: ["assistant"]
  },
  {
    name: "get_fx_rate",
    module: "fx",
    description: "Read the indicative EUR/TND rate and its timestamp.",
    effect: "read",
    requiresConfirmation: false,
    allowedAgents: ["assistant"]
  },
  {
    name: "get_limits",
    module: "kyc",
    description: "Read the seller's level, per-order limit and remaining monthly limit.",
    effect: "read",
    requiresConfirmation: false,
    allowedAgents: ["assistant"]
  },
  {
    name: "get_books_summary",
    module: "books",
    description:
      "Read the seller's income, expenses and net for a period. Do not use this to open the Books screen.",
    effect: "read",
    requiresConfirmation: false,
    allowedAgents: ["assistant", "forecaster", "coach"]
  },
  {
    name: "search_counterparties",
    module: "books",
    description: "Search the seller's customers and suppliers by name.",
    effect: "read",
    requiresConfirmation: false,
    allowedAgents: ["assistant", "collections"]
  },
  {
    name: "list_overdue_items",
    module: "books",
    description: "List the seller's overdue customer items with amounts and dates.",
    effect: "read",
    requiresConfirmation: false,
    allowedAgents: ["collections"]
  },
  {
    name: "get_scores",
    module: "scores",
    description: "Read the seller's Business Health and Financing Readiness scores.",
    effect: "read",
    requiresConfirmation: false,
    allowedAgents: ["assistant", "coach"]
  },
  {
    name: "get_cashflow_history",
    module: "books",
    description: "Read the seller's historical cash-flow series.",
    effect: "read",
    requiresConfirmation: false,
    allowedAgents: ["forecaster"]
  },
  {
    name: "suggest_screen",
    module: "none",
    description:
      "Open or navigate to an in-app screen such as Books (SC-28) or Wallet (SC-24); never an external URL.",
    effect: "read",
    requiresConfirmation: false,
    allowedAgents: ["assistant", "coach"]
  },
  {
    name: "get_dispute_case",
    module: "disputes",
    description: "Read a redacted dispute case and its evidence summary.",
    effect: "read",
    requiresConfirmation: false,
    allowedAgents: ["dispute"]
  },
  {
    name: "get_tracking_history",
    module: "shipping",
    description: "Read the tracking history for the order in a dispute.",
    effect: "read",
    requiresConfirmation: false,
    allowedAgents: ["dispute"]
  },
  {
    name: "get_order_events",
    module: "orders",
    description: "Read the immutable order events for a dispute.",
    effect: "read",
    requiresConfirmation: false,
    allowedAgents: ["dispute"]
  },
  {
    name: "get_kyc_document_checks",
    module: "kyc",
    description: "Read document quality results and declared profile fields; no document images in v1.",
    effect: "read",
    requiresConfirmation: false,
    allowedAgents: ["kyc"]
  },
  {
    name: "create_link_draft",
    module: "links",
    description: "Prepare a payment-link draft. Nothing is created until the seller confirms.",
    effect: "write",
    requiresConfirmation: true,
    allowedAgents: ["assistant"]
  },
  {
    name: "log_income",
    module: "books",
    description: "Prepare an income entry. Nothing is saved until the seller confirms.",
    effect: "write",
    requiresConfirmation: true,
    allowedAgents: ["assistant"]
  },
  {
    name: "log_expense",
    module: "books",
    description: "Prepare an expense entry. Nothing is saved until the seller confirms.",
    effect: "write",
    requiresConfirmation: true,
    allowedAgents: ["assistant"]
  },
  {
    name: "create_counterparty",
    module: "books",
    description: "Prepare a customer or supplier. Nothing is saved until the seller confirms.",
    effect: "write",
    requiresConfirmation: true,
    allowedAgents: ["assistant"]
  },
  {
    name: "record_stock_movement",
    module: "inventory",
    description: "Prepare a stock movement. Nothing is saved until the seller confirms.",
    effect: "write",
    requiresConfirmation: true,
    allowedAgents: ["assistant"]
  },
  {
    name: "prepare_reminder_batch",
    module: "books",
    description: "Prepare reminder messages for eligible overdue customers. The seller approves the batch.",
    effect: "write",
    requiresConfirmation: true,
    allowedAgents: ["collections"]
  },
  {
    name: "attach_dispute_recommendation",
    module: "disputes",
    description: "Attach a recommendation object for Ops. It never decides the case.",
    effect: "recommend",
    requiresConfirmation: false,
    allowedAgents: ["dispute"]
  },
  {
    name: "attach_kyc_recommendation",
    module: "kyc",
    description: "Attach a pre-check recommendation object for Ops. It never changes the level.",
    effect: "recommend",
    requiresConfirmation: false,
    allowedAgents: ["kyc"]
  }
];

export const FORBIDDEN_TOOL_PATTERN = /(release|refund|withdraw|convert|approve|send|decide|payout|transfer|set_kyc)/i;

export const FORBIDDEN_TOOL_NAMES = [
  "release_funds",
  "refund_payment",
  "withdraw_funds",
  "convert_currency",
  "approve_card_payment",
  "send_message",
  "decide_dispute",
  "set_kyc_level"
] as const;

const byName = new Map<ToolName, ToolDefinition>(
  TOOLS.map((tool) => [tool.name, tool])
);

export function getTool(name: string): ToolDefinition | undefined {
  return byName.get(name as ToolName);
}

export function isToolAllowed(agent: AgentName, tool: ToolName): boolean {
  return getTool(tool)?.allowedAgents.includes(agent) ?? false;
}

export function toolsForAgent(agent: AgentName): readonly ToolDefinition[] {
  return TOOLS.filter((tool) => tool.allowedAgents.includes(agent));
}

export function isForbiddenToolName(name: string): boolean {
  return (
    (FORBIDDEN_TOOL_NAMES as readonly string[]).includes(name) ||
    FORBIDDEN_TOOL_PATTERN.test(name)
  );
}

export function hasMoneyOrSendTool(): boolean {
  return TOOLS.some((tool) => isForbiddenToolName(tool.name));
}
