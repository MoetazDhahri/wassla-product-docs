/**
 * Typed domain errors. Every refusal path in the money modules maps to exactly
 * one stable code (P1-035) so clients can translate it and tests can assert it.
 */
export class DomainError extends Error {
  readonly code: string;
  readonly httpStatus: number;

  constructor(code: string, message: string, httpStatus = 422) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.httpStatus = httpStatus;
  }

  /** Stable key the three language files translate (P1-035). */
  get messageKey(): string {
    return `errors.${this.code.toLowerCase()}`;
  }
}

export class CurrencyMismatchError extends DomainError {
  constructor(left: string, right: string) {
    super(
      'MONEY_CURRENCY_MISMATCH',
      `Cannot combine ${left} with ${right}: mixed currencies are rejected.`,
    );
  }
}

export class InvalidAmountError extends DomainError {
  constructor(detail: string) {
    super('MONEY_INVALID_AMOUNT', `Invalid money amount: ${detail}.`);
  }
}

export class NegativeAmountError extends DomainError {
  constructor() {
    super('MONEY_NEGATIVE_AMOUNT', 'Money amounts cannot be negative.');
  }
}

export class UnsupportedCurrencyError extends DomainError {
  constructor(currency: string) {
    super('MONEY_UNSUPPORTED_CURRENCY', `Unsupported currency: ${currency}.`);
  }
}

export class InvalidRateError extends DomainError {
  constructor(detail: string) {
    super('FX_INVALID_RATE', `Invalid exchange rate: ${detail}.`);
  }
}

export class InvalidTransitionError extends DomainError {
  constructor(from: string, to: string) {
    super(
      'ORDER_INVALID_TRANSITION',
      `Transition ${from} -> ${to} is not allowed by the order state table.`,
    );
  }
}

export class GuardFailedError extends DomainError {
  constructor(guard: string) {
    super('ORDER_GUARD_FAILED', `Order transition guard failed: ${guard}.`);
  }
}

/** P1-014: shipping needs carrier, tracking, parcel photo and receipt photo. */
export class ShippingProofMissingError extends DomainError {
  constructor(items: readonly string[]) {
    const first = items[0] ?? 'item';
    super(
      `SHIPPING_PROOF_${first.toUpperCase()}_MISSING`,
      `Shipping proof is missing: ${items.join(', ')}.`,
    );
  }
}

export class UnbalancedPostingError extends DomainError {
  constructor(detail: string) {
    super('LEDGER_UNBALANCED_POSTING', `Posting is not balanced: ${detail}.`);
  }
}

export class InsufficientFundsError extends DomainError {
  constructor(account: string) {
    super(
      'LEDGER_INSUFFICIENT_FUNDS',
      `Account ${account} cannot go negative.`,
    );
  }
}

/**
 * P1-029: one refusal for an attempt to pay out money still held in escrow.
 * The same code is returned by every endpoint and read by the assistant.
 */
export class HeldFundsNotWithdrawableError extends DomainError {
  constructor() {
    super(
      'HELD_FUNDS_NOT_WITHDRAWABLE',
      'This money is still held in escrow and cannot be withdrawn yet.',
      409,
    );
  }
}

/** F-2: an open chargeback blocks withdrawals until it is resolved. */
export class ChargebackHoldError extends DomainError {
  constructor() {
    super(
      'CHARGEBACK_OPEN',
      'A chargeback is open on this account, so withdrawals are paused.',
      409,
    );
  }
}

/** BR-CHB-03: a receivable must be cleared before withdrawing again. */
export class ChargebackReceivableError extends DomainError {
  constructor() {
    super(
      'CHARGEBACK_RECEIVABLE',
      'A chargeback receivable must be cleared before withdrawing again.',
      409,
    );
  }
}

/** P1-039 / BR-ORD-22: a sensitive money action needs a valid step-up. */
export class StepUpRequiredError extends DomainError {
  constructor() {
    super(
      'STEP_UP_REQUIRED',
      'Confirm this action with a fresh OTP before continuing.',
      401,
    );
  }
}

export class OtpInvalidError extends DomainError {
  constructor() {
    super('OTP_INVALID', 'The confirmation code is not correct.', 422);
  }
}

export class OtpExpiredError extends DomainError {
  constructor() {
    super('OTP_EXPIRED', 'The confirmation code expired. Request a new one.', 422);
  }
}

/** BR-PAS-01: at least 8 weeks and 30 transactions before a Passport. */
export class PassportNotEligibleError extends DomainError {
  constructor(missingWeeks: number, missingTransactions: number) {
    super(
      'PASSPORT_NOT_ELIGIBLE',
      `The Passport needs ${missingWeeks} more week(s) and ${missingTransactions} more transaction(s).`,
      422,
    );
  }
}

/** A sandbox partner outcome refused a release, refund or payout. */
export class PartnerOperationFailedError extends DomainError {
  constructor(operation: string, status: string) {
    super(
      'PARTNER_OPERATION_FAILED',
      `The partner ${operation} operation returned ${status}.`,
      502,
    );
  }
}

/** BR-LED-06: a reconciliation mismatch freezes withdrawals. */
export class ReconciliationFreezeError extends DomainError {
  constructor() {
    super(
      'WITHDRAWALS_FROZEN',
      'Withdrawals are paused while the daily reconciliation is being fixed.',
      409,
    );
  }
}

/** P1-030: a limit check refused the order or checkout. */
export class LimitExceededError extends DomainError {
  readonly reason: string;

  constructor(reason: string, detail: string) {
    super(`LIMIT_${reason.toUpperCase()}`, detail, 422);
    this.reason = reason;
  }
}

/** P1-031: the risk verdict blocks the payment before capture. */
export class RiskBlockedError extends DomainError {
  constructor() {
    super(
      'RISK_BLOCKED',
      'This payment cannot proceed. Please contact support.',
      422,
    );
  }
}

/** P1-031: a review verdict holds the money until Ops clears it. */
export class RiskReviewHoldError extends DomainError {
  constructor() {
    super(
      'RISK_REVIEW_HOLD',
      'This order needs an Ops review before the funds can be released.',
      409,
    );
  }
}

/** C-13: the partner sandbox does not expose wallet-pay tokenization. */
export class TokenizationUnavailableError extends DomainError {
  constructor() {
    super(
      'TOKENIZATION_UNAVAILABLE',
      'Wallet-pay tokenization is not available in the partner sandbox.',
      501,
    );
  }
}

/** P1-018 / BR-SEC-09: a webhook outside the five-minute window. */
export class WebhookTimestampError extends DomainError {
  constructor() {
    super(
      'WEBHOOK_TIMESTAMP_INVALID',
      'The partner webhook timestamp is invalid or older than five minutes.',
      422,
    );
  }
}

/** P1-044: the sandbox partner statement file is missing or malformed. */
export class PartnerStatementMissingError extends DomainError {
  constructor(detail: string) {
    super(
      'PARTNER_STATEMENT_MISSING',
      `The partner statement is unavailable: ${detail}.`,
      422,
    );
  }
}

/** Sandbox Ops guard; TODO(P2) replace with real authentication. */
export class OpsTokenInvalidError extends DomainError {
  constructor() {
    super(
      'OPS_TOKEN_INVALID',
      'The Ops token is missing or invalid.',
      401,
    );
  }
}

export class IdempotencyConflictError extends DomainError {
  constructor(key: string) {
    super(
      'IDEMPOTENCY_CONFLICT',
      `Idempotency key ${key} was already used with a different request.`,
      409,
    );
  }
}

export class ConcurrencyConflictError extends DomainError {
  constructor(what: string) {
    super(
      'ORDER_VERSION_CONFLICT',
      `${what} was changed by another request. Re-read it and retry.`,
      409,
    );
  }
}

export class ValidationError extends DomainError {
  constructor(detail: string) {
    super('VALIDATION_FAILED', detail, 400);
  }
}

export class NotFoundError extends DomainError {
  constructor(what: string) {
    super('NOT_FOUND', `${what} was not found.`, 404);
  }
}
