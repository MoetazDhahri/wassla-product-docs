export type Currency = "EUR" | "TND";

export type BillerCategory =
  | "utility"
  | "supplier_invoice"
  | "own_bank"
  | "wassla_fee"
  | "other";

export interface Biller {
  id: string;
  name: string;
  category: BillerCategory;
  accountRefMasked: string;
  verified: boolean;
}

export type MandateStatus = "active" | "paused" | "revoked" | "expired";

export interface Mandate {
  id: string;
  sellerId: string;
  status: MandateStatus;
  source: "AVAILABLE";
  currencies: readonly Currency[];
  billers: readonly Biller[];
  categories: readonly BillerCategory[];
  perPaymentCapMinor: number;
  dailyCapMinor: number;
  monthlyCapMinor: number;
  maxPaymentsPerDay: number;
  stepUpThresholdMinor: number;
  firstPaymentStepUp: boolean;
  expiresAt: Date;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateMandateInput {
  sellerId: string;
  currencies: readonly Currency[];
  billers: readonly Biller[];
  categories: readonly BillerCategory[];
  perPaymentCapMinor: number;
  dailyCapMinor: number;
  monthlyCapMinor: number;
  maxPaymentsPerDay: number;
  stepUpThresholdMinor: number;
  firstPaymentStepUp?: boolean;
  expiresAt: Date;
}

export interface Bill {
  id: string;
  sellerId: string;
  billerId: string;
  amountMinor: number;
  currency: Currency;
  dueDate: Date;
  invoiceRef: string;
  verifiedAmountMinor?: number;
}

export type PaymentStatus = "paid" | "step_up_required" | "blocked";

export interface PaymentRecord {
  id: string;
  sellerId: string;
  mandateId: string;
  billId: string;
  billerId: string;
  amountMinor: number;
  currency: Currency;
  status: PaymentStatus;
  mandateVersion: number;
  idempotencyKey: string;
  at: Date;
  receiptId?: string;
  reasons: readonly string[];
}

export interface PaymentContext {
  riskBlocked?: boolean;
  accountFrozen?: boolean;
  unusualActivity?: boolean;
  killSwitch?: boolean;
  stepUpApproved?: boolean;
}

export interface PaymentAggregates {
  paidTodayMinor: number;
  paidThisMonthMinor: number;
  paymentsToday: number;
  hasPaidBiller: boolean;
}

export type BillPaymentOutcome = "execute" | "step_up" | "block";

export interface BillPaymentDecision {
  outcome: BillPaymentOutcome;
  reasons: readonly string[];
}

export interface AuditEntry {
  at: Date;
  actor: "agent" | "seller" | "system";
  action: string;
  mandateId?: string;
  billId?: string;
  paymentId?: string;
  detail: string;
}
