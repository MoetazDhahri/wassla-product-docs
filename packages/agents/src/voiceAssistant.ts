import {
  AgentDecisionError,
  type AssistantService
} from "./assistant.ts";
import type {
  ExpenseDraftInput,
  FeeQuote,
  IncomeDraftInput,
  LinkDraftInput,
  OrderSummary
} from "./types.ts";
import { parseUtterance } from "../../voice/src/index.ts";
import type {
  ParseOptions,
  ParsedVoiceInput,
  VoicePipeline
} from "../../voice/src/index.ts";
import type { PolicyDecision, Proposal } from "../../ai/src/index.ts";

export type VoiceAssistantResult =
  | { outcome: "proposal"; parsed: ParsedVoiceInput; proposal: Proposal; quote?: FeeQuote }
  | { outcome: "read"; parsed: ParsedVoiceInput; order?: OrderSummary; quote?: FeeQuote }
  | { outcome: "needs_clarification"; parsed: ParsedVoiceInput; missing: readonly string[] }
  | { outcome: "blocked"; parsed: ParsedVoiceInput; decision: PolicyDecision }
  | { outcome: "unavailable"; reason: "speech" | "assistant" };

export class VoiceAssistant {
  private readonly assistant: AssistantService;
  private readonly pipeline: VoicePipeline | undefined;
  private readonly options: ParseOptions;

  constructor(
    assistant: AssistantService,
    pipeline?: VoicePipeline,
    options: ParseOptions = {}
  ) {
    this.assistant = assistant;
    this.pipeline = pipeline;
    this.options = options;
  }

  handleText(userId: string, text: string): VoiceAssistantResult {
    return this.route(userId, parseUtterance(text, this.options));
  }

  async handleAudio(userId: string, audio: Uint8Array): Promise<VoiceAssistantResult> {
    if (!this.pipeline) return { outcome: "unavailable", reason: "speech" };
    const safe = await this.pipeline.processSafely(audio);
    if (!safe.ok) return { outcome: "unavailable", reason: "speech" };
    return this.route(userId, safe.result.parsed);
  }

  private route(userId: string, parsed: ParsedVoiceInput): VoiceAssistantResult {
    if (parsed.intent === "unknown" || parsed.missing.length > 0) {
      return { outcome: "needs_clarification", parsed, missing: parsed.missing };
    }

    try {
      switch (parsed.intent) {
        case "create_link": {
          if (
            parsed.amountMinor === undefined ||
            parsed.currency === undefined ||
            parsed.quantity === undefined ||
            parsed.product === undefined ||
            parsed.shippingMinor === undefined ||
            parsed.country === undefined
          ) {
            return { outcome: "needs_clarification", parsed, missing: parsed.missing };
          }
          const input: LinkDraftInput = {
            product: parsed.product,
            priceMinor: parsed.amountMinor,
            quantity: parsed.quantity,
            unit: parsed.unit,
            shippingMinor: parsed.shippingMinor,
            country: parsed.country
          };
          const result = this.assistant.draftLink(userId, input);
          return { outcome: "proposal", parsed, proposal: result.proposal, quote: result.quote };
        }
        case "record_sale": {
          if (parsed.amountMinor === undefined || parsed.currency === undefined) {
            return { outcome: "needs_clarification", parsed, missing: parsed.missing };
          }
          const input: IncomeDraftInput = {
            amountMinor: parsed.amountMinor,
            currency: parsed.currency,
            product: parsed.product,
            counterparty: parsed.counterparty,
            date: parsed.date
          };
          return {
            outcome: "proposal",
            parsed,
            proposal: this.assistant.draftSale(userId, input)
          };
        }
        case "record_expense": {
          if (
            parsed.amountMinor === undefined ||
            parsed.currency === undefined ||
            parsed.category === undefined
          ) {
            return { outcome: "needs_clarification", parsed, missing: parsed.missing };
          }
          const input: ExpenseDraftInput = {
            amountMinor: parsed.amountMinor,
            currency: parsed.currency,
            category: parsed.category,
            date: parsed.date
          };
          return {
            outcome: "proposal",
            parsed,
            proposal: this.assistant.draftExpense(userId, input)
          };
        }
        case "check_order": {
          if (!parsed.orderReference) {
            return { outcome: "needs_clarification", parsed, missing: parsed.missing };
          }
          return {
            outcome: "read",
            parsed,
            order: this.assistant.orderStatus(userId, parsed.orderReference)
          };
        }
        case "explain_fee": {
          if (parsed.amountMinor === undefined || parsed.currency === undefined) {
            return { outcome: "needs_clarification", parsed, missing: parsed.missing };
          }
          return {
            outcome: "read",
            parsed,
            quote: this.assistant.explainFee(parsed.amountMinor, parsed.currency)
          };
        }
        default:
          return { outcome: "needs_clarification", parsed, missing: ["intent"] };
      }
    } catch (error) {
      if (error instanceof AgentDecisionError) {
        return { outcome: "blocked", parsed, decision: error.decision };
      }
      throw error;
    }
  }
}
