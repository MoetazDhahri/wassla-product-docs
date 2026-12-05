export {
  DEFAULT_EXPIRY_DAYS,
  DESCRIPTION_MAX_LENGTH,
  MAX_EXPIRY_DAYS,
  MAX_QUANTITY,
  MIN_EXPIRY_DAYS,
  MIN_QUANTITY,
  MIN_UNIT_PRICE_MINOR,
  POLICY_MAX_LENGTH,
  SERVED_COUNTRIES,
  TITLE_MAX_LENGTH,
  TITLE_MIN_LENGTH,
  LinkValidationError,
  activateLink,
  availableQuantity,
  checkLink,
  createPaymentLink,
  disableLink,
  effectiveStatus,
  isPayable,
  isReusable,
  isUnguessableId,
  linkTotalMinor,
  orderTotalMinor,
  pauseLink,
} from './link.ts';

export type { CheckLinkOptions, CreateLinkInput } from './link.ts';

export {
  DEFAULT_PROHIBITED_GOODS,
  canActivateLink,
  collectLinkIssues,
  findProhibitedGoods,
  primaryIssueReason,
} from './validation.ts';

export type {
  LinkIssue,
  LinkIssueCode,
  LinkValidationContext,
  ProhibitedGoodsRule,
  SellerEligibility,
} from './validation.ts';

export {
  IdempotencyConflictError,
  LinkNotFoundError,
  LinkService,
  LinkStateError,
} from './service.ts';
export type {
  CreateLinkCommand,
  CreateLinkRequest,
  LinkRepository,
  LinkServiceOptions,
  LinkView,
} from './service.ts';

export { InMemoryLinkRepository } from './memory-repository.ts';
export type {
  CreatedVia,
  DestinationCountry,
  LinkGuard,
  LinkStatus,
  PaymentLink,
  ReceiveCurrency,
} from './types.ts';
