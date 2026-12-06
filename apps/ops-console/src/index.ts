import { createWasslaClient } from '@wassla/api-client';
import { tokens } from '@wassla/design-tokens';

/**
 * Ops console foundation. Login, role navigation, the simulation banner and the
 * OP-xx layout shell arrive with P2-016; individual queues arrive with later
 * tickets.
 */
export const APP_PACKAGE = '@wassla/ops-console' as const;
export const APP_THEME_VERSION = tokens.meta.version;
export const mockApiClient = createWasslaClient({
  baseUrl: 'http://localhost:4010',
});

export { OpsCaseContext, type SellerLevel, type SellerSummary } from './case-context.js';
export {
  DEMO_OTP_CODE,
  DEMO_STAFF_DIRECTORY,
  DEMO_TOTP_SECRET,
  createDemoOpsAuthGateway,
  type DemoStaff,
} from './demo-gateway.js';
export {
  idleTimeSummary,
  renderLoginPage,
  renderOpsSectionPage,
  renderOpsShell,
  type OpsLoginPageInput,
  type OpsSectionPageInput,
  type OpsShellInput,
} from './layout.js';
export {
  OpsLoginFlow,
  maskPhone,
  type OpsAuthGateway,
  type OpsLoginError,
  type OpsLoginState,
  type OpsLoginStep,
} from './login.js';
export {
  OPS_NAV_ITEMS,
  canOpenSection,
  findSection,
  navigationFor,
  type OpsNavItem,
  type OpsSectionId,
} from './navigation.js';
export {
  OPS_IDLE_TIMEOUT_MS,
  OPS_IDLE_WARNING_MS,
  OpsSessionError,
  OpsSessionManager,
  sessionStatusAt,
  type OpsSession,
  type OpsSessionStatus,
} from './session.js';
export {
  OPS_ENVIRONMENTS,
  simulationBanner,
  type OpsEnvironment,
  type SimulationBanner,
} from './simulation.js';
export { generateTotp, verifyTotp, type TotpOptions } from './totp.js';
export {
  OPS_LOCALES,
  OPS_TIME_ZONE,
  formatOpsDate,
  localizeDates,
  localizeHtml,
  translateText,
  type OpsLocale,
} from './i18n.js';
export * from './orders/types.js';
export {
  filterOrders,
  matchesOrderFilter,
  parseOrderFilter,
  parsePage,
  sortOrders,
} from './orders/filter.js';
export { actorLabel, orderTimeline, transitionLabel } from './orders/timeline.js';
export {
  InMemoryOpsOrderRepository,
  MemoryOpsAuditWriter,
  type OpsAuditWriter,
  type OpsOrderRepository,
  type OpsOrderSeed,
  type SeededLedgerPosting,
  type SeededOrderEvent,
} from './orders/repository.js';
export { PgOpsOrderRepository } from './orders/postgres-repository.js';
export {
  renderOrderDetailPage,
  renderOrderFilters,
  renderOrderQueuePage,
} from './orders/render.js';
export {
  KYC_APPROVAL_REASONS,
  KYC_REASON_LABELS,
  KYC_REJECTION_REASONS,
  KYC_SLA_MS,
  KycReviewError,
  isApprovalReason,
  isReasonForDecision,
  reasonCodesFor,
  type KycApprovalReason,
  type KycCaseDetail,
  type KycCaseStatus,
  type KycDecision,
  type KycDocumentView,
  type KycQueueItem,
  type KycReasonCode,
  type KycRejectionReason,
} from './kyc/types.js';
export {
  MemorySellerNotifier,
  type SellerNotification,
  type SellerNotifier,
} from './kyc/notifier.js';
export {
  ageMsAt,
  canApproveL1,
  isOverdue,
  missingRequiredDocuments,
  remainingSlaMs,
  sortKycQueue,
} from './kyc/queue.js';
export { OpsKycService, type OpsKycQueryable, type OpsKycServiceOptions } from './kyc/service.js';
export {
  formatAge,
  handleKycReviewAction,
  renderKycCasePage,
  renderKycQueuePage,
} from './kyc/render.js';
export {
  DECISION_WORKING_DAYS,
  addWorkingDays,
  decisionDeadline,
  isDecisionOverdue,
} from './disputes/deadline.js';
export {
  PgOpsDisputeDatabase,
  type OpsDisputeDatabase,
  type OpsDisputeQueryable,
  type OpsDisputeTransaction,
} from './disputes/postgres.js';
export { OpsDisputeService, type DisputeOrderActions } from './disputes/service.js';
export {
  handleDisputeDecision,
  renderDisputeDetailPage,
  renderDisputeQueuePage,
} from './disputes/render.js';
export {
  DISPUTE_DECISIONS,
  DISPUTE_DECISION_LABELS,
  DISPUTE_DECISION_REASONS,
  DisputeOpsError,
  type DisputeDecision,
  type DisputeDecisionReason,
  type DisputeReason,
  type OpsDisputeDetail,
  type OpsDisputeEvent,
  type OpsDisputeItem,
} from './disputes/types.js';
export { OpsSellerService } from './sellers/service.js';
export { PgOpsSellerDatabase, type OpsSellerDatabase } from './sellers/postgres.js';
export {
  SellerOpsError,
  type OpsSeller,
  type SellerAccountStatus,
  type SellerNote,
} from './sellers/types.js';
export { handleSellerAction, renderSellerPage } from './sellers/render.js';
export {
  canSeeSandboxPanel,
  handleSandboxAction,
  renderSandboxPanel,
  type SandboxClockMode,
  type SandboxControls,
  type SandboxPanelInput,
} from './sandbox/panel.js';
export {
  DISPUTE_DECISION_TABLE,
  isValidDecisionReason,
  proposeDecision,
  type DecisionProposal,
  type DecisionTableRow,
} from './disputes/decision-table.js';
export type { OverdueDecisionNotifier } from './disputes/service.js';
export { OpsRiskService, type RiskOrderActions } from './risk/service.js';
export { PgOpsRiskDatabase, type OpsRiskDatabase } from './risk/postgres.js';
export {
  RISK_DECISIONS,
  RISK_DECISION_LABELS,
  RISK_DECISION_REASONS,
  RiskOpsError,
  type RiskAlert,
  type RiskDecision,
  type RiskDecisionReason,
  type RiskDetail,
  type RiskEvent,
} from './risk/types.js';
export { handleRiskDecision, renderRiskDetailPage, renderRiskQueuePage } from './risk/render.js';
export { OpsAiHelperService, AiHelperError } from './ai/service.js';
export { renderAiHelperPanel } from './ai/render.js';
export {
  AI_HELPER_CHOICES,
  type AiHelperChoice,
  type AiHelperKind,
  type AiHelperSource,
  type AiRecommendation,
} from './ai/types.js';
export {
  OpsWalletService,
  WalletOpsError,
  type FrozenAccount,
  type ReconciliationMismatch,
  type ReconciliationSource,
  type ReconciliationState,
  type UnfreezeRequest,
  type WalletSnapshot,
} from './wallet/service.js';
export { renderWalletPage } from './wallet/render.js';
export { ChargebackOpsError, ChargebackService, type EvidencePack } from './chargebacks/service.js';
export { renderChargebackDetailPage, renderChargebackQueuePage } from './chargebacks/render.js';
export {
  CHARGEBACK_STATUS_LABELS,
  type Chargeback,
  type ChargebackDetail,
  type ChargebackSource,
  type ChargebackStatus,
  type ConfirmationLogEntry,
  type SellerReceivable,
} from './chargebacks/types.js';
export { handleSupportAction, renderSupportInbox, renderSupportTicket } from './support/render.js';
