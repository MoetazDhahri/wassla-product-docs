import {
  evaluatePolicy,
  ProposalGate,
  type PolicyDecision,
  type Proposal,
  type ProposalStatus
} from "../../ai/src/index.ts";
import type {
  AssistantBackend,
  ExpenseDraftInput,
  FeeQuote,
  IncomeDraftInput,
  LinkDraftInput,
  OrderSummary,
  WalletSummary,
  BooksSummary,
  ScoresSummary
} from "./types.ts";

export class AgentDecisionError extends Error {
  readonly decision: PolicyDecision;

  constructor(decision: PolicyDecision) {
    super(`agent decision blocked the action: ${decision.reason}`);
    this.name = "AgentDecisionError";
    this.decision = decision;
  }
}

function requireProposal(decision: PolicyDecision): void {
  if (decision.outcome !== "propose") {
    throw new AgentDecisionError(decision);
  }
}

export interface LinkDraftResult {
  proposal: Proposal;
  quote: FeeQuote;
}

export class AssistantService {
  private readonly backend: AssistantBackend;
  private readonly gate: ProposalGate;

  constructor(backend: AssistantBackend, gate: ProposalGate) {
    this.backend = backend;
    this.gate = gate;
  }

  draftLink(userId: string, input: LinkDraftInput): LinkDraftResult {
    if (input.priceMinor <= 0 || input.quantity <= 0 || input.shippingMinor < 0) {
      throw new Error("link amounts must be positive integers in minor units");
    }
    const quote = this.backend.quoteLink(input);
    requireProposal(
      evaluatePolicy("assistant", "create_link_draft", {
        userId,
        ownsResource: true,
        confidence: 0.95,
        amountMinor: quote.totalMinor,
        currency: quote.currency
      })
    );
    const proposal = this.gate.create({
      userId,
      agent: "assistant",
      tool: "create_link_draft",
      args: {
        ...input,
        totalMinor: quote.totalMinor,
        feeMinor: quote.feeMinor,
        netMinor: quote.netMinor
      }
    });
    return { proposal, quote };
  }

  draftSale(userId: string, input: IncomeDraftInput): Proposal {
    requireProposal(
      evaluatePolicy("assistant", "log_income", {
        userId,
        ownsResource: true,
        confidence: 0.95,
        amountMinor: input.amountMinor,
        currency: input.currency
      })
    );
    return this.gate.create({
      userId,
      agent: "assistant",
      tool: "log_income",
      args: { ...input }
    });
  }

  draftExpense(userId: string, input: ExpenseDraftInput): Proposal {
    requireProposal(
      evaluatePolicy("assistant", "log_expense", {
        userId,
        ownsResource: true,
        confidence: 0.95,
        amountMinor: input.amountMinor,
        currency: input.currency,
        category: input.category
      })
    );
    return this.gate.create({
      userId,
      agent: "assistant",
      tool: "log_expense",
      args: { ...input }
    });
  }

  orderStatus(userId: string, reference: string): OrderSummary {
    const order = this.backend.getOrder(userId, reference);
    if (!order) throw new Error("order not found for this seller");
    return order;
  }

  listOrders(userId: string): readonly OrderSummary[] {
    return this.backend.listOrders(userId);
  }

  wallet(userId: string): WalletSummary {
    return this.backend.getWallet(userId);
  }

  books(userId: string, period: string): BooksSummary {
    return this.backend.getBooks(userId, period);
  }

  scores(userId: string): ScoresSummary {
    return this.backend.getScores(userId);
  }

  explainFee(totalMinor: number, currency: "EUR" | "TND"): FeeQuote {
    return this.backend.quoteFee(totalMinor, currency);
  }

  confirm(
    proposalId: string,
    userId: string,
    execute?: (proposal: Proposal) => unknown,
    recheck?: () => PolicyDecision
  ): Proposal {
    return this.gate.confirm(proposalId, userId, { execute, recheck });
  }

  reject(proposalId: string, userId: string): Proposal {
    return this.gate.reject(proposalId, userId);
  }

  status(proposalId: string, userId: string): ProposalStatus {
    return this.gate.get(proposalId, userId).status;
  }
}
