import type { ToolName } from "./types.ts";

export interface ToolParameters {
  type: "object";
  properties: Record<string, unknown>;
  required?: readonly string[];
  additionalProperties: boolean;
}

function object(
  properties: Record<string, unknown>,
  required: readonly string[] = []
): ToolParameters {
  return {
    type: "object",
    properties,
    required,
    additionalProperties: false
  };
}

const money = {
  type: "integer",
  minimum: 0,
  description: "Amount in minor units: cents for EUR, millimes for TND."
};

const currency = {
  type: "string",
  enum: ["EUR", "TND"]
};

const localeDate = {
  type: "string",
  description: "ISO date YYYY-MM-DD."
};

export const TOOL_PARAMETERS: Record<ToolName, ToolParameters> = {
  get_order_status: object(
    { reference: { type: "string", description: "Order reference such as W-1042." } },
    ["reference"]
  ),
  list_my_orders: object({
    state: {
      type: "string",
      enum: [
        "CREATED",
        "PAID_HELD",
        "SHIPPED",
        "DELIVERED",
        "CONFIRMED",
        "RELEASED",
        "DISPUTED",
        "REFUNDED",
        "CANCELLED"
      ]
    }
  }),
  get_dashboard_summary: object({
    period: { type: "string", enum: ["week", "month", "year"] }
  }),
  explain_fee: object(
    {
      orderAmountMinor: money,
      currency
    },
    ["orderAmountMinor", "currency"]
  ),
  get_fx_rate: object({}),
  get_limits: object({}),
  get_books_summary: object(
    { period: { type: "string", enum: ["week", "month", "year"] } },
    ["period"]
  ),
  search_counterparties: object(
    { query: { type: "string", minLength: 1 } },
    ["query"]
  ),
  list_overdue_items: object({}),
  get_scores: object({}),
  get_cashflow_history: object({
    weeks: { type: "integer", minimum: 8, maximum: 52 }
  }),
  suggest_screen: object(
    {
      screen: {
        type: "string",
        description: "In-app screen code. Books is SC-28; Wallet is SC-24."
      }
    },
    ["screen"]
  ),
  get_dispute_case: object(
    { caseId: { type: "string", minLength: 1 } },
    ["caseId"]
  ),
  get_tracking_history: object(
    { orderReference: { type: "string", minLength: 1 } },
    ["orderReference"]
  ),
  get_order_events: object(
    { orderReference: { type: "string", minLength: 1 } },
    ["orderReference"]
  ),
  get_kyc_document_checks: object({
    sellerId: { type: "string" }
  }),
  create_link_draft: object(
    {
      product: { type: "string", minLength: 1 },
      amountMinor: { ...money, description: "Unit price in minor units." },
      currency,
      quantity: { type: "integer", minimum: 1 },
      unit: { type: "string", enum: ["litre", "kg", "piece", "box"] },
      shippingMinor: money,
      country: { type: "string", enum: ["France", "Italy", "Germany"] }
    },
    ["product", "amountMinor", "currency", "quantity", "shippingMinor", "country"]
  ),
  log_income: object(
    {
      amountMinor: money,
      currency,
      counterparty: { type: "string" },
      date: localeDate
    },
    ["amountMinor", "currency"]
  ),
  log_expense: object(
    {
      amountMinor: money,
      currency,
      category: { type: "string" },
      date: localeDate
    },
    ["amountMinor", "currency", "category"]
  ),
  create_counterparty: object(
    {
      name: { type: "string", minLength: 1 },
      type: { type: "string", enum: ["customer", "supplier"] }
    },
    ["name", "type"]
  ),
  record_stock_movement: object(
    {
      product: { type: "string", minLength: 1 },
      quantity: { type: "integer", minimum: 1 },
      direction: { type: "string", enum: ["in", "out"] }
    },
    ["product", "quantity", "direction"]
  ),
  prepare_reminder_batch: object(
    {
      templateKey: { type: "string", minLength: 1 },
      customerIds: { type: "array", items: { type: "string" }, minItems: 1 },
      scheduledAt: { type: "string", description: "ISO date-time." }
    },
    ["templateKey", "customerIds"]
  ),
  attach_dispute_recommendation: object(
    {
      caseId: { type: "string", minLength: 1 },
      outcome: { type: "string", enum: ["buyer", "seller", "split", "more_evidence"] },
      reasons: { type: "array", items: { type: "string" } },
      confidence: { type: "number", minimum: 0, maximum: 1 }
    },
    ["caseId", "outcome", "confidence"]
  ),
  attach_kyc_recommendation: object(
    {
      caseId: { type: "string", minLength: 1 },
      flags: { type: "array", items: { type: "string" } },
      confidence: { type: "number", minimum: 0, maximum: 1 }
    },
    ["caseId", "confidence"]
  )
};

export function getToolParameters(name: ToolName): ToolParameters {
  return TOOL_PARAMETERS[name];
}
