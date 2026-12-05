import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ERROR_CATALOG, errorEntry } from './error-catalog.js';
import {
  ChargebackHoldError,
  ChargebackReceivableError,
  ConcurrencyConflictError,
  CurrencyMismatchError,
  GuardFailedError,
  HeldFundsNotWithdrawableError,
  IdempotencyConflictError,
  InsufficientFundsError,
  InvalidAmountError,
  InvalidRateError,
  InvalidTransitionError,
  LimitExceededError,
  NegativeAmountError,
  NotFoundError,
  OtpExpiredError,
  OtpInvalidError,
  PartnerOperationFailedError,
  PassportNotEligibleError,
  ReconciliationFreezeError,
  RiskBlockedError,
  RiskReviewHoldError,
  StepUpRequiredError,
  TokenizationUnavailableError,
  UnbalancedPostingError,
  UnsupportedCurrencyError,
  ValidationError,
} from './errors.js';

const SAMPLES = [
  new CurrencyMismatchError('EUR', 'TND'),
  new InvalidAmountError('not an integer'),
  new NegativeAmountError(),
  new UnsupportedCurrencyError('USD'),
  new InvalidRateError('zero'),
  new InvalidTransitionError('CREATED', 'RELEASED'),
  new GuardFailedError('always'),
  new UnbalancedPostingError('debits != credits'),
  new InsufficientFundsError('LA-202'),
  new HeldFundsNotWithdrawableError(),
  new ChargebackHoldError(),
  new ChargebackReceivableError(),
  new IdempotencyConflictError('key'),
  new ConcurrencyConflictError('order'),
  new StepUpRequiredError(),
  new OtpInvalidError(),
  new OtpExpiredError(),
  new PartnerOperationFailedError('release', 'DECLINED'),
  new ReconciliationFreezeError(),
  new LimitExceededError('level', 'not eligible'),
  new LimitExceededError('per_order', 'too high'),
  new LimitExceededError('monthly', 'too high'),
  new RiskBlockedError(),
  new RiskReviewHoldError(),
  new TokenizationUnavailableError(),
  new PassportNotEligibleError(1, 2),
  new ValidationError('bad input'),
  new NotFoundError('order'),
];

test('every DomainError code has exactly one catalog entry', () => {
  for (const sample of SAMPLES) {
    const entry = errorEntry(sample.code);
    assert.ok(entry !== undefined, `missing catalog entry for ${sample.code}`);
    assert.equal(entry.messageKey, sample.messageKey);
    assert.equal(entry.httpStatus, sample.httpStatus);
    assert.equal(entry.code, sample.code);
  }
});

test('catalog codes and message keys are unique', () => {
  const codes = new Set<string>();
  const keys = new Set<string>();
  for (const entry of ERROR_CATALOG) {
    assert.equal(codes.has(entry.code), false, `duplicate code ${entry.code}`);
    assert.equal(
      keys.has(entry.messageKey),
      false,
      `duplicate key ${entry.messageKey}`,
    );
    codes.add(entry.code);
    keys.add(entry.messageKey);
    assert.match(entry.messageKey, /^errors\.[a-z0-9_]+$/);
    assert.ok(entry.httpStatus >= 400 && entry.httpStatus <= 599);
  }
});

test('the three limit reasons are separate codes', () => {
  assert.ok(errorEntry('LIMIT_LEVEL'));
  assert.ok(errorEntry('LIMIT_PER_ORDER'));
  assert.ok(errorEntry('LIMIT_MONTHLY'));
});
