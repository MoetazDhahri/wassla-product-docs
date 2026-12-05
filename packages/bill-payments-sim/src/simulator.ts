import { randomUUID } from "node:crypto";
import { evaluateBillPayment } from "./policy.ts";
import type {
  AuditEntry,
  Bill,
  CreateMandateInput,
  Currency,
  Mandate,
  PaymentAggregates,
  PaymentContext,
  PaymentRecord
} from "./types.ts";

export interface PayBillInput {
  sellerId: string;
  mandateId: string;
  bill: Bill;
  idempotencyKey: string;
  context?: Omit<PaymentContext, "stepUpApproved">;
}

export class IdempotencyConflictError extends Error {
  constructor() {
    super("the idempotency key was already used for a different payment");
    this.name = "IdempotencyConflictError";
  }
}

const dayKey = (date: Date): string => date.toISOString().slice(0, 10);
const monthKey = (date: Date): string => date.toISOString().slice(0, 7);

const isPositiveInteger = (value: number): boolean =>
  Number.isInteger(value) && value > 0;

export class BillPaymentSimulator {
  private readonly now: () => Date;
  private readonly balances = new Map<Currency, number>();
  private readonly mandates = new Map<string, Mandate>();
  private readonly bills = new Map<string, Bill>();
  private readonly payments = new Map<string, PaymentRecord>();
  private readonly byIdempotency = new Map<string, PaymentRecord>();
  private readonly auditLog: AuditEntry[] = [];
  private killSwitch = false;

  constructor(options: {
    now?: () => Date;
    balances?: Partial<Record<Currency, number>>;
  } = {}) {
    this.now = options.now ?? (() => new Date());
    this.balances.set("EUR", options.balances?.EUR ?? 0);
    this.balances.set("TND", options.balances?.TND ?? 0);
  }

  setKillSwitch(on: boolean): void {
    this.killSwitch = on;
    this.audit({
      at: this.now(),
      actor: "system",
      action: on ? "kill_switch_on" : "kill_switch_off",
      detail: on ? "agent payments stopped" : "agent payments allowed"
    });
  }

  setBalance(currency: Currency, amountMinor: number): void {
    if (!Number.isInteger(amountMinor) || amountMinor < 0) {
      throw new Error("balance must be a non-negative integer in minor units");
    }
    this.balances.set(currency, amountMinor);
  }

  getBalance(currency: Currency): number {
    return this.balances.get(currency) ?? 0;
  }

  createMandate(input: CreateMandateInput): Mandate {
    if (!input.sellerId) throw new Error("sellerId is required");
    if (input.billers.length === 0) throw new Error("a mandate needs at least one biller");
    if (input.categories.length === 0) throw new Error("a mandate needs at least one category");
    if (input.currencies.length === 0) throw new Error("a mandate needs at least one currency");
    if (!input.billers.every((biller) => biller.verified)) {
      throw new Error("every biller in a mandate must be verified");
    }
    for (const value of [
      input.perPaymentCapMinor,
      input.dailyCapMinor,
      input.monthlyCapMinor
    ]) {
      if (!isPositiveInteger(value)) throw new Error("caps must be positive integers");
    }
    if (input.perPaymentCapMinor > input.dailyCapMinor) {
      throw new Error("per-payment cap cannot exceed the daily cap");
    }
    if (input.dailyCapMinor > input.monthlyCapMinor) {
      throw new Error("daily cap cannot exceed the monthly cap");
    }
    if (!Number.isInteger(input.maxPaymentsPerDay) || input.maxPaymentsPerDay < 1) {
      throw new Error("maxPaymentsPerDay must be at least 1");
    }
    if (!Number.isInteger(input.stepUpThresholdMinor) || input.stepUpThresholdMinor < 0) {
      throw new Error("stepUpThresholdMinor must be a non-negative integer");
    }

    const at = this.now();
    if (input.expiresAt.getTime() <= at.getTime()) {
      throw new Error("mandate expiry must be in the future");
    }

    const mandate: Mandate = {
      id: randomUUID(),
      sellerId: input.sellerId,
      status: "active",
      source: "AVAILABLE",
      currencies: [...input.currencies],
      billers: structuredClone(input.billers),
      categories: [...input.categories],
      perPaymentCapMinor: input.perPaymentCapMinor,
      dailyCapMinor: input.dailyCapMinor,
      monthlyCapMinor: input.monthlyCapMinor,
      maxPaymentsPerDay: input.maxPaymentsPerDay,
      stepUpThresholdMinor: input.stepUpThresholdMinor,
      firstPaymentStepUp: input.firstPaymentStepUp ?? true,
      expiresAt: new Date(input.expiresAt),
      version: 1,
      createdAt: at,
      updatedAt: at
    };

    this.mandates.set(mandate.id, mandate);
    this.audit({
      at,
      actor: "seller",
      action: "mandate_created",
      mandateId: mandate.id,
      detail: `mandate v${mandate.version} created for ${input.sellerId}`
    });
    return structuredClone(mandate);
  }

  revokeMandate(mandateId: string, sellerId: string): Mandate {
    const mandate = this.requireMandate(mandateId);
    if (mandate.sellerId !== sellerId) throw new Error("mandate belongs to another seller");
    mandate.status = "revoked";
    mandate.version += 1;
    mandate.updatedAt = this.now();
    this.audit({
      at: mandate.updatedAt,
      actor: "seller",
      action: "mandate_revoked",
      mandateId,
      detail: `mandate v${mandate.version} revoked`
    });
    return structuredClone(mandate);
  }

  getMandate(mandateId: string): Mandate | undefined {
    const mandate = this.mandates.get(mandateId);
    return mandate ? structuredClone(mandate) : undefined;
  }

  payBill(input: PayBillInput): PaymentRecord {
    if (!input.idempotencyKey) throw new Error("an idempotency key is required");

    const existingKey = this.byIdempotency.get(input.idempotencyKey);
    if (existingKey) {
      if (
        existingKey.sellerId !== input.sellerId ||
        existingKey.billId !== input.bill.id
      ) {
        throw new IdempotencyConflictError();
      }
      return structuredClone(existingKey);
    }

    const existingBill = [...this.payments.values()].find(
      (payment) =>
        payment.billId === input.bill.id &&
        payment.sellerId === input.sellerId &&
        payment.status !== "blocked"
    );
    if (existingBill) return structuredClone(existingBill);

    const now = this.now();
    this.bills.set(input.bill.id, structuredClone(input.bill));

    const mandate = this.mandates.get(input.mandateId);
    const aggregates = this.aggregatesFor(input.sellerId, input.bill.billerId, now);
    const decision = evaluateBillPayment({
      mandate,
      bill: input.bill,
      availableMinor: this.getBalance(input.bill.currency),
      aggregates,
      context: {
        ...input.context,
        riskBlocked: input.context?.riskBlocked,
        accountFrozen: input.context?.accountFrozen,
        killSwitch: this.killSwitch
      },
      now
    });

    const status =
      decision.outcome === "execute"
        ? "paid"
        : decision.outcome === "step_up"
          ? "step_up_required"
          : "blocked";

    const payment: PaymentRecord = {
      id: randomUUID(),
      sellerId: input.sellerId,
      mandateId: input.mandateId,
      billId: input.bill.id,
      billerId: input.bill.billerId,
      amountMinor: input.bill.amountMinor,
      currency: input.bill.currency,
      status,
      mandateVersion: mandate?.version ?? 0,
      idempotencyKey: input.idempotencyKey,
      at: now,
      reasons: decision.reasons
    };

    if (status === "paid") {
      this.debit(input.bill.currency, input.bill.amountMinor);
      payment.receiptId = `RCPT-${payment.id.slice(0, 8).toUpperCase()}`;
    }

    this.payments.set(payment.id, payment);
    this.byIdempotency.set(input.idempotencyKey, payment);
    this.audit({
      at: now,
      actor: "agent",
      action: `bill_payment_${status}`,
      mandateId: input.mandateId,
      billId: input.bill.id,
      paymentId: payment.id,
      detail: `${input.bill.amountMinor} ${input.bill.currency} to ${input.bill.billerId}: ${decision.reasons.join("; ")}`
    });

    return structuredClone(payment);
  }

  confirmStepUp(
    paymentId: string,
    sellerId: string,
    context: Omit<PaymentContext, "stepUpApproved"> = {}
  ): PaymentRecord {
    const payment = this.payments.get(paymentId);
    if (!payment) throw new Error("payment not found");
    if (payment.sellerId !== sellerId) throw new Error("payment belongs to another seller");
    if (payment.status !== "step_up_required") {
      throw new Error(`payment is ${payment.status}`);
    }

    const bill = this.bills.get(payment.billId);
    const mandate = this.mandates.get(payment.mandateId);
    if (!bill || !mandate) throw new Error("bill or mandate is missing");

    const now = this.now();
    const aggregates = this.aggregatesFor(payment.sellerId, payment.billerId, now);
    const decision = evaluateBillPayment({
      mandate,
      bill,
      availableMinor: this.getBalance(payment.currency),
      aggregates,
      context: { ...context, stepUpApproved: true, killSwitch: this.killSwitch },
      now
    });

    if (decision.outcome === "execute") {
      this.debit(payment.currency, payment.amountMinor);
      payment.status = "paid";
      payment.receiptId = `RCPT-${payment.id.slice(0, 8).toUpperCase()}`;
      payment.at = now;
      payment.reasons = decision.reasons;
    } else {
      payment.status = "blocked";
      payment.at = now;
      payment.reasons = decision.reasons;
    }

    this.audit({
      at: now,
      actor: "seller",
      action: `step_up_${payment.status}`,
      mandateId: payment.mandateId,
      billId: payment.billId,
      paymentId: payment.id,
      detail: decision.reasons.join("; ")
    });

    return structuredClone(payment);
  }

  getPayments(sellerId?: string): readonly PaymentRecord[] {
    return [...this.payments.values()]
      .filter((payment) => (sellerId ? payment.sellerId === sellerId : true))
      .map((payment) => structuredClone(payment));
  }

  getAudit(): readonly AuditEntry[] {
    return this.auditLog.map((entry) => structuredClone(entry));
  }

  private requireMandate(mandateId: string): Mandate {
    const mandate = this.mandates.get(mandateId);
    if (!mandate) throw new Error("mandate not found");
    return mandate;
  }

  private debit(currency: Currency, amountMinor: number): void {
    const balance = this.getBalance(currency);
    if (balance < amountMinor) throw new Error("insufficient AVAILABLE balance");
    this.balances.set(currency, balance - amountMinor);
  }

  private aggregatesFor(
    sellerId: string,
    billerId: string,
    now: Date
  ): PaymentAggregates {
    const paid = [...this.payments.values()].filter(
      (payment) => payment.sellerId === sellerId && payment.status === "paid"
    );
    const today = dayKey(now);
    const month = monthKey(now);
    return {
      paidTodayMinor: paid
        .filter((payment) => dayKey(payment.at) === today)
        .reduce((sum, payment) => sum + payment.amountMinor, 0),
      paidThisMonthMinor: paid
        .filter((payment) => monthKey(payment.at) === month)
        .reduce((sum, payment) => sum + payment.amountMinor, 0),
      paymentsToday: paid.filter((payment) => dayKey(payment.at) === today).length,
      hasPaidBiller: paid.some((payment) => payment.billerId === billerId)
    };
  }

  private audit(entry: AuditEntry): void {
    this.auditLog.push(entry);
  }
}
