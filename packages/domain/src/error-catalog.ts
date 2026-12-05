/**
 * P1-035: one catalog for every refusal the money modules can return. The HTTP
 * layer emits only `code` and `messageKey`; clients translate the key. The
 * OpenAPI `ErrorCode` enum and this list are checked against each other.
 */
export interface ErrorCatalogEntry {
  readonly code: string;
  readonly messageKey: string;
  readonly httpStatus: number;
}

const ENTRIES: ReadonlyArray<readonly [string, number]> = [
  ['MONEY_CURRENCY_MISMATCH', 422],
  ['MONEY_INVALID_AMOUNT', 422],
  ['MONEY_NEGATIVE_AMOUNT', 422],
  ['MONEY_UNSUPPORTED_CURRENCY', 422],
  ['FX_INVALID_RATE', 422],
  ['ORDER_INVALID_TRANSITION', 422],
  ['ORDER_GUARD_FAILED', 422],
  ['SHIPPING_PROOF_CARRIER_MISSING', 422],
  ['SHIPPING_PROOF_TRACKING_MISSING', 422],
  ['SHIPPING_PROOF_PARCEL_PHOTO_MISSING', 422],
  ['SHIPPING_PROOF_RECEIPT_PHOTO_MISSING', 422],
  ['LEDGER_UNBALANCED_POSTING', 422],
  ['LEDGER_INSUFFICIENT_FUNDS', 422],
  ['HELD_FUNDS_NOT_WITHDRAWABLE', 409],
  ['CHARGEBACK_OPEN', 409],
  ['CHARGEBACK_RECEIVABLE', 409],
  ['IDEMPOTENCY_CONFLICT', 409],
  ['ORDER_VERSION_CONFLICT', 409],
  ['STEP_UP_REQUIRED', 401],
  ['OTP_INVALID', 422],
  ['OTP_EXPIRED', 422],
  ['PARTNER_OPERATION_FAILED', 502],
  ['WITHDRAWALS_FROZEN', 409],
  ['LIMIT_LEVEL', 422],
  ['LIMIT_PER_ORDER', 422],
  ['LIMIT_MONTHLY', 422],
  ['RISK_BLOCKED', 422],
  ['RISK_REVIEW_HOLD', 409],
  ['TOKENIZATION_UNAVAILABLE', 501],
  ['WEBHOOK_TIMESTAMP_INVALID', 422],
  ['PARTNER_STATEMENT_MISSING', 422],
  ['OPS_TOKEN_INVALID', 401],
  ['PASSPORT_NOT_ELIGIBLE', 422],
  ['VALIDATION_FAILED', 400],
  ['NOT_FOUND', 404],
  ['INTERNAL_ERROR', 500],
];

export const ERROR_CATALOG: readonly ErrorCatalogEntry[] = ENTRIES.map(
  ([code, httpStatus]) => ({
    code,
    messageKey: `errors.${code.toLowerCase()}`,
    httpStatus,
  }),
);

const BY_CODE = new Map(ERROR_CATALOG.map((entry) => [entry.code, entry]));

export function errorEntry(code: string): ErrorCatalogEntry | undefined {
  return BY_CODE.get(code);
}

export const ERROR_CODES: readonly string[] = ERROR_CATALOG.map(
  (entry) => entry.code,
);
