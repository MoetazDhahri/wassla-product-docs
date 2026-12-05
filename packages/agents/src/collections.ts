import {
  evaluatePolicy,
  ProposalGate,
  type PolicyDecision,
  type Proposal
} from "../../ai/src/index.ts";
import type {
  CollectionsBackend,
  OverdueItem,
  ReminderRecipient
} from "./types.ts";

const REMINDER_MAX = 3;
const REMINDER_MIN_INTERVAL_DAYS = 3;

export interface CollectionsRequest {
  now: Date;
  localHour: number;
  templateKey: string;
  killSwitch?: boolean;
}

export interface ExcludedCustomer {
  customerId: string;
  customerName: string;
  reason: string;
}

export interface CollectionsBatchResult {
  recipients: readonly ReminderRecipient[];
  excluded: readonly ExcludedCustomer[];
  proposal?: Proposal;
  decision?: PolicyDecision;
}

export class CollectionsService {
  private readonly backend: CollectionsBackend;
  private readonly gate: ProposalGate;

  constructor(backend: CollectionsBackend, gate: ProposalGate) {
    this.backend = backend;
    this.gate = gate;
  }

  prepareBatch(userId: string, request: CollectionsRequest): CollectionsBatchResult {
    const items = this.backend.listOverdue(userId);
    const eligible: OverdueItem[] = [];
    const excluded: ExcludedCustomer[] = [];

    for (const item of items) {
      if (item.disputed) {
        excluded.push({ customerId: item.customerId, customerName: item.customerName, reason: "disputed" });
        continue;
      }
      if (item.reminderCount >= REMINDER_MAX) {
        excluded.push({ customerId: item.customerId, customerName: item.customerName, reason: "maximum reminders reached" });
        continue;
      }
      if (item.lastReminderAt) {
        const days =
          (request.now.getTime() - item.lastReminderAt.getTime()) /
          (24 * 60 * 60 * 1000);
        if (days < REMINDER_MIN_INTERVAL_DAYS) {
          excluded.push({ customerId: item.customerId, customerName: item.customerName, reason: "cadence: last reminder too recent" });
          continue;
        }
      }
      eligible.push(item);
    }

    if (eligible.length === 0) {
      return { recipients: [], excluded };
    }

    const decision = evaluatePolicy("collections", "prepare_reminder_batch", {
      userId,
      ownsResource: true,
      confidence: 0.95,
      localHour: request.localHour,
      now: request.now,
      reminderCount: 0,
      killSwitch: request.killSwitch
    });

    if (decision.outcome !== "propose") {
      return {
        recipients: [],
        excluded,
        decision
      };
    }

    const recipients: ReminderRecipient[] = eligible.map((item) => ({
      customerId: item.customerId,
      customerName: item.customerName,
      amountMinor: item.amountMinor,
      currency: item.currency,
      dueDate: item.dueDate
    }));

    const proposal = this.gate.create({
      userId,
      agent: "collections",
      tool: "prepare_reminder_batch",
      args: {
        templateKey: request.templateKey,
        customerIds: recipients.map((recipient) => recipient.customerId),
        scheduledAt: request.now.toISOString()
      }
    });

    return { recipients, excluded, proposal };
  }

  confirmBatch(
    proposalId: string,
    userId: string,
    execute?: (proposal: Proposal) => unknown,
    recheck?: () => PolicyDecision
  ): Proposal {
    return this.gate.confirm(proposalId, userId, { execute, recheck });
  }
}
