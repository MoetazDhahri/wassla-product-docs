import { createHash, randomUUID } from "node:crypto";
import { isPolicyAllowed } from "./policy.ts";
import { getTool } from "./toolRegistry.ts";
import type {
  ConfirmProposalOptions,
  CreateProposalInput,
  PolicyDecision,
  Proposal
} from "./types.ts";

export const PROPOSAL_TTL_MS = 5 * 60 * 1000;

export class ProposalError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "ProposalError";
    this.code = code;
  }
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;

  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys
    .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
    .join(",")}}`;
}

export function hashArgs(args: Record<string, unknown>): string {
  return createHash("sha256").update(stableStringify(args)).digest("hex");
}

export class ProposalGate {
  private readonly proposals = new Map<string, Proposal>();
  private readonly now: () => Date;
  private readonly ttlMs: number;

  constructor(options: { now?: () => Date; ttlMs?: number } = {}) {
    this.now = options.now ?? (() => new Date());
    this.ttlMs = options.ttlMs ?? PROPOSAL_TTL_MS;
  }

  create(input: CreateProposalInput): Proposal {
    const tool = getTool(input.tool);
    if (!tool) throw new ProposalError("unknown_tool", "tool is not in the registry");
    if (!tool.requiresConfirmation) {
      throw new ProposalError(
        "no_confirmation_required",
        "this tool does not use the confirmation gate"
      );
    }

    const createdAt = this.now();
    const proposal: Proposal = {
      id: randomUUID(),
      userId: input.userId,
      agent: input.agent,
      tool: input.tool,
      args: structuredClone(input.args),
      hash: hashArgs(input.args),
      status: "proposed",
      createdAt,
      expiresAt: new Date(createdAt.getTime() + this.ttlMs)
    };
    this.proposals.set(proposal.id, proposal);
    return structuredClone(proposal);
  }

  get(id: string, userId: string): Proposal {
    const proposal = this.proposals.get(id);
    if (!proposal) throw new ProposalError("not_found", "proposal not found");
    if (proposal.userId !== userId) {
      throw new ProposalError("not_owner", "proposal belongs to another user");
    }
    if (proposal.status === "proposed" && this.now() >= proposal.expiresAt) {
      proposal.status = "expired";
    }
    return structuredClone(proposal);
  }

  confirm(
    id: string,
    userId: string,
    options: ConfirmProposalOptions = {}
  ): Proposal {
    const proposal = this.proposals.get(id);
    if (!proposal) throw new ProposalError("not_found", "proposal not found");
    if (proposal.userId !== userId) {
      throw new ProposalError("not_owner", "proposal belongs to another user");
    }

    if (proposal.status === "executed") {
      if (options.idempotencyKey && proposal.idempotencyKey === options.idempotencyKey) {
        return structuredClone(proposal);
      }
      throw new ProposalError("double_confirm", "proposal was already executed");
    }

    if (proposal.status === "expired" || this.now() >= proposal.expiresAt) {
      proposal.status = "expired";
      throw new ProposalError("expired", "proposal has expired");
    }

    if (proposal.status !== "proposed") {
      throw new ProposalError("invalid_status", `proposal is ${proposal.status}`);
    }

    if (proposal.hash !== hashArgs(proposal.args)) {
      throw new ProposalError("hash_mismatch", "proposal arguments changed");
    }

    if (options.recheck) {
      const decision: PolicyDecision = options.recheck();
      if (!isPolicyAllowed(decision)) {
        throw new ProposalError("policy_denied", decision.reason);
      }
    }

    const result = options.execute ? options.execute(structuredClone(proposal)) : undefined;
    proposal.status = "executed";
    proposal.executedAt = this.now();
    proposal.idempotencyKey = options.idempotencyKey;
    proposal.result = result;
    return structuredClone(proposal);
  }

  reject(id: string, userId: string): Proposal {
    const proposal = this.proposals.get(id);
    if (!proposal) throw new ProposalError("not_found", "proposal not found");
    if (proposal.userId !== userId) {
      throw new ProposalError("not_owner", "proposal belongs to another user");
    }
    if (proposal.status === "executed") {
      throw new ProposalError("invalid_status", "cannot reject an executed proposal");
    }
    if (proposal.status !== "proposed") {
      throw new ProposalError("invalid_status", `proposal is ${proposal.status}`);
    }
    proposal.status = "rejected";
    return structuredClone(proposal);
  }
}
