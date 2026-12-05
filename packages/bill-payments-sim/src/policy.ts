import type {
  Bill,
  BillPaymentDecision,
  Mandate,
  PaymentAggregates,
  PaymentContext
} from "./types.ts";

export interface EvaluateBillPaymentInput {
  mandate: Mandate | undefined;
  bill: Bill;
  availableMinor: number;
  aggregates: PaymentAggregates;
  context?: PaymentContext;
  now: Date;
}

const unique = (values: readonly string[]): string[] => [...new Set(values)];

export function evaluateBillPayment(
  input: EvaluateBillPaymentInput
): BillPaymentDecision {
  const blocks: string[] = [];
  const steps: string[] = [];
  const context = input.context ?? {};
  const { mandate, bill, aggregates, availableMinor, now } = input;

  if (!mandate) {
    blocks.push("no mandate for this seller");
  } else {
    if (mandate.sellerId !== bill.sellerId) blocks.push("mandate belongs to another seller");
    if (mandate.status !== "active") blocks.push(`mandate is ${mandate.status}`);
    if (now.getTime() >= mandate.expiresAt.getTime()) blocks.push("mandate has expired");
    if (!mandate.currencies.includes(bill.currency)) {
      blocks.push(`currency ${bill.currency} is not allowed by the mandate`);
    }

    const biller = mandate.billers.find((item) => item.id === bill.billerId);
    if (!biller) {
      blocks.push("biller is not in the mandate; the seller must update the mandate");
    } else {
      if (!biller.verified) blocks.push("biller is not verified");
      if (!mandate.categories.includes(biller.category)) {
        blocks.push(`category ${biller.category} is not allowed by the mandate`);
      }
    }
  }

  if (!Number.isInteger(bill.amountMinor) || bill.amountMinor <= 0) {
    blocks.push("bill amount must be a positive integer in minor units");
  }
  if (
    bill.verifiedAmountMinor !== undefined &&
    bill.verifiedAmountMinor !== bill.amountMinor &&
    !context.stepUpApproved
  ) {
    steps.push("bill amount differs from the verified biller source");
  }
  if (availableMinor < bill.amountMinor) {
    blocks.push("insufficient AVAILABLE balance");
  }
  if (context.riskBlocked) blocks.push("risk rules blocked the payment");
  if (context.accountFrozen) blocks.push("account is frozen");
  if (context.killSwitch) blocks.push("kill switch is on");

  if (mandate) {
    if (
      aggregates.paidTodayMinor + bill.amountMinor >
      mandate.dailyCapMinor
    ) {
      blocks.push("daily cap would be exceeded");
    }
    if (
      aggregates.paidThisMonthMinor + bill.amountMinor >
      mandate.monthlyCapMinor
    ) {
      blocks.push("monthly cap would be exceeded");
    }
    if (aggregates.paymentsToday >= mandate.maxPaymentsPerDay) {
      blocks.push("maximum payments per day reached");
    }
    if (
      bill.amountMinor > mandate.perPaymentCapMinor &&
      !context.stepUpApproved
    ) {
      steps.push("amount is above the per-payment cap");
    }
    if (
      mandate.firstPaymentStepUp &&
      !aggregates.hasPaidBiller &&
      !context.stepUpApproved
    ) {
      steps.push("first payment to this biller");
    }
    if (
      bill.amountMinor > mandate.stepUpThresholdMinor &&
      !context.stepUpApproved
    ) {
      steps.push("amount is above the step-up threshold");
    }
  }

  if (context.unusualActivity && !context.stepUpApproved) {
    steps.push("unusual activity");
  }

  if (blocks.length > 0) {
    return { outcome: "block", reasons: unique(blocks) };
  }
  if (steps.length > 0) {
    return { outcome: "step_up", reasons: unique(steps) };
  }
  return { outcome: "execute", reasons: ["every mandate and policy check passed"] };
}
