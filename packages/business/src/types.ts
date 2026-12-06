export type Currency = 'EUR' | 'TND';
export type EntryType = 'income' | 'expense';
export type EvidenceGrade = 1 | 2 | 3;
export type EntrySource =
  'manual' | 'voice' | 'order' | 'card' | 'linked_account' | 'system' | 'refund';
export type EntryStatus = 'draft' | 'queued' | 'saved' | 'voided';

export interface EntryLink {
  kind: 'order' | 'card' | 'refund' | 'client';
  id: string;
}

export interface BookEntry {
  id: string;
  sellerId: string;
  clientId?: string;
  type: EntryType;
  category: string;
  amountMinor: number;
  currency: Currency;
  occurredAt: Date;
  createdAt: Date;
  product?: string;
  counterparty?: string;
  note?: string;
  attachments: readonly string[];
  grade: EvidenceGrade;
  source: EntrySource;
  status: EntryStatus;
  link?: EntryLink;
  warning?: string;
}

export interface CreateManualEntryInput {
  sellerId: string;
  type: EntryType;
  category: string;
  amountMinor: number;
  currency: Currency;
  occurredAt: Date;
  product?: string;
  counterparty?: string;
  note?: string;
  attachments?: readonly string[];
  source?: 'manual' | 'voice';
  clientId?: string;
  now?: Date;
}

export interface OrderReleaseEvent {
  sellerId: string;
  orderId: string;
  grossMinor: number;
  feeMinor: number;
  netMinor: number;
  currency: Currency;
  releasedAt: Date;
  product?: string;
  counterparty?: string;
}

export interface CardSpendEvent {
  sellerId: string;
  transactionId: string;
  amountMinor: number;
  currency: Currency;
  merchantGroup: string;
  settledAt: Date;
  sectorMode?: SectorMode;
}

export interface MonthlySummary {
  sellerId: string;
  currency: Currency;
  year: number;
  month: number;
  incomeMinor: number;
  expensesMinor: number;
  netMinor: number;
  entryCount: number;
  byGrade: Record<'grade1' | 'grade2' | 'grade3', number>;
}

export type SectorMode = 'food' | 'crafts' | 'trade' | 'services' | 'other';

export interface Product {
  id: string;
  sellerId: string;
  name: string;
  unit: 'piece' | 'kg' | 'litre' | 'box';
  priceMinor: number;
  currency: Currency;
  stock: number;
  lowStockThreshold: number;
  lastCostMinor?: number;
}

export type StockReason = 'purchase' | 'sale' | 'adjustment' | 'loss' | 'production' | 'correction';

export interface StockMovement {
  id: string;
  sellerId: string;
  productId: string;
  quantity: number;
  reason: StockReason;
  source: 'manual' | 'order' | 'system';
  at: Date;
  note?: string;
  warning?: string;
}

export interface Customer {
  id: string;
  sellerId: string;
  name: string;
  phone?: string;
}

export interface CreditItem {
  id: string;
  sellerId: string;
  customerId: string;
  amountMinor: number;
  currency: Currency;
  issuedAt: Date;
  dueAt: Date;
  paidMinor: number;
}

export interface AgingBucket {
  current: number;
  days1to30: number;
  days31to60: number;
  over60: number;
}

export interface CustomerLedger {
  customer: Customer;
  balanceMinor: number;
  overdueMinor: number;
  aging: AgingBucket;
  items: readonly CreditItem[];
}

export interface ConsentShare {
  id: string;
  sellerId: string;
  recipient: string;
  fields: readonly string[];
  createdAt: Date;
  expiresAt: Date;
  withdrawnAt?: Date;
  status: 'active' | 'withdrawn' | 'expired';
  passportDocumentId?: string;
}

export interface ConsentAccessLog {
  consentId: string;
  at: Date;
  action: 'created' | 'accessed' | 'withdrawn';
  fields: readonly string[];
}

export interface StepUpProof {
  purpose: 'consent_share';
  verifiedAt: Date;
  expiresAt: Date;
}

export interface PassportSeller {
  id: string;
  name: string;
  activityType: string;
  governorate: string;
  initials: string;
}

export interface PassportDocument {
  id: string;
  sellerId: string;
  version: number;
  issuedAt: Date;
  fields: {
    identity: { name: string; activityType: string; governorate: string };
    activityMonths: number;
    transactions: number;
    averageMonthlyIncomeMinor: number;
    averageMonthlyExpensesMinor: number;
    incomeShares: readonly { grade: EvidenceGrade; percent: number }[];
    topProducts: readonly { product: string; amountMinor: number; sales: number }[];
    scores?: { bhs: ScoreResult; frs: ScoreResult };
    verificationToken: string;
  };
  status: 'valid' | 'superseded' | 'withdrawn';
  hash: string;
  fixedSentence: string;
  scoresVisible: boolean;
}

export interface ScoreIndicator {
  key: string;
  value: number;
  weight: number;
  points: number;
  undefined?: boolean;
}

export interface ScoreResult {
  available: boolean;
  partial: boolean;
  rawScore: number;
  score: number;
  level: 'Start' | 'Improving' | 'Strong' | 'Excellent';
  indicators: readonly ScoreIndicator[];
  missing?: readonly string[];
  fixedSentence: 'Readiness indicator, not a financing decision.';
}

export interface BhsInput {
  weeklyIncomeMinor: readonly number[];
  expensesMinor: number;
  weeksWithEntry: number;
  grade23Share: number;
  paymentsDue: number;
  paymentsOnTime: number;
}

export interface FrsInput {
  bhs: ScoreResult;
  monthsSinceFirstEntry: number;
  shares: { grade3: number; grade2: number; grade1: number };
  declaredInstallmentsMinor: number;
  averageMonthlyProfitMinor: number;
  fileItemsCompleted: number;
}

export interface ImprovementItem {
  indicator: string;
  currentValue: number;
  potentialPoints: number;
  actions: readonly string[];
}

export interface AcademyLesson {
  id: string;
  indicator: string;
  title: string;
  durationSeconds: number;
  audioAvailable: boolean;
  textAvailable: boolean;
  quiz: readonly { question: string; answer: string }[];
  nativeReview: 'pending' | 'approved';
}

export interface FinancingCard {
  id: string;
  title: string;
  body: string;
  disclaimer: 'not an offer';
}

export interface MonthlyPaymentSimulation {
  principalMinor: number;
  months: number;
  annualRateBps: number;
  interestMinor: number;
  totalMinor: number;
  monthlyPaymentMinor: number;
  assumptions: readonly string[];
  disclaimer: 'not an offer';
}
