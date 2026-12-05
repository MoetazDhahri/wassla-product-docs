export interface OrderSummary {
  reference: string;
  state: string;
  buyerFirstName: string;
  totalMinor: number;
  currency: "EUR" | "TND";
  deadline?: string;
}

export interface WalletSummary {
  availableMinor: number;
  heldMinor: number;
  currency: "EUR" | "TND";
}

export interface BooksSummary {
  period: string;
  incomeMinor: number;
  expenseMinor: number;
  currency: "EUR" | "TND";
}

export interface ScoresSummary {
  businessHealth?: number;
  financingReadiness?: number;
  partial: boolean;
}

export interface FeeQuote {
  totalMinor: number;
  feeMinor: number;
  netMinor: number;
  currency: "EUR" | "TND";
}

export interface LinkDraftInput {
  product: string;
  priceMinor: number;
  quantity: number;
  unit?: "litre" | "kg" | "piece" | "box";
  shippingMinor: number;
  country: "France" | "Italy" | "Germany";
  expiryDays?: number;
}

export interface IncomeDraftInput {
  amountMinor: number;
  currency: "EUR" | "TND";
  product?: string;
  counterparty?: string;
  date?: string;
}

export interface ExpenseDraftInput {
  amountMinor: number;
  currency: "EUR" | "TND";
  category: string;
  note?: string;
  date?: string;
}

export interface AssistantBackend {
  getOrder(userId: string, reference: string): OrderSummary | undefined;
  listOrders(userId: string): readonly OrderSummary[];
  getWallet(userId: string): WalletSummary;
  getBooks(userId: string, period: string): BooksSummary;
  getScores(userId: string): ScoresSummary;
  quoteFee(totalMinor: number, currency: "EUR" | "TND"): FeeQuote;
  quoteLink(input: LinkDraftInput): FeeQuote;
}

export interface OverdueItem {
  customerId: string;
  customerName: string;
  amountMinor: number;
  currency: "EUR" | "TND";
  dueDate: string;
  disputed: boolean;
  reminderCount: number;
  lastReminderAt?: Date;
}

export interface CollectionsBackend {
  listOverdue(userId: string): readonly OverdueItem[];
}

export interface ReminderRecipient {
  customerId: string;
  customerName: string;
  amountMinor: number;
  currency: "EUR" | "TND";
  dueDate: string;
}

export type DisputeReason =
  | "not_received"
  | "not_as_described"
  | "broken"
  | "changed_mind";

export interface DisputeEvidence {
  trackingPresent: boolean;
  carrierDelivered: boolean;
  sellerProof: boolean;
  buyerPhotos: number;
  sellerPhotos: number;
}

export interface DisputeCase {
  id: string;
  orderReference: string;
  reason: DisputeReason;
  amountMinor: number;
  currency: "EUR" | "TND";
  evidence: DisputeEvidence;
  buyerText?: string;
  sellerText?: string;
}

export type DisputeRecommendationOutcome =
  | "release"
  | "refund"
  | "partial_refund"
  | "seller_policy"
  | "needs_human";

export interface DisputeRecommendation {
  summary: readonly string[];
  missingEvidence: readonly string[];
  decisionRows: readonly string[];
  recommendation: DisputeRecommendationOutcome;
  confidence: "low" | "medium" | "high";
  decision: "recommendation_only";
  humanDecides: true;
}

export type DocumentQuality = "good" | "blurry" | "glare" | "cropped";

export interface KycCheckInput {
  documentType: "id_card" | "passport" | "unknown";
  idFrontQuality: DocumentQuality;
  idBackQuality: DocumentQuality;
  selfieQuality: DocumentQuality;
  nameMatchesId: boolean;
  nameMatchesRib: boolean;
  idExpiryValid: boolean;
}

export interface KycCheck {
  name: string;
  status: "pass" | "doubt" | "fail";
  reason: string;
}

export interface KycPrecheckResult {
  checks: readonly KycCheck[];
  recommendation: "retake" | "review" | "likely_approve";
  humanDecides: true;
  readsImages: false;
}
