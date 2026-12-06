import { Money } from './money.js';
import type { CurrencyCode } from './currency.js';
import {
  InvalidAmountError,
  UnbalancedPostingError,
  ValidationError,
} from './errors.js';

/**
 * Double-entry ledger model (01-business-logic/04-wallet-and-ledger-rules.md).
 *
 * A posting is one business event with two or more lines. For every currency
 * it touches, debits equal credits. Amounts are positive; the direction says
 * which side moves. Nothing here is ever updated or deleted.
 */

export type AccountType = 'ASSET' | 'LIABILITY' | 'REVENUE' | 'EXPENSE';
export type NormalSide = 'DEBIT' | 'CREDIT';
export type AccountScope = 'PLATFORM' | 'SELLER';
export type LineDirection = 'DEBIT' | 'CREDIT';

export interface AccountDefinition {
  readonly code: string;
  readonly name: string;
  readonly type: AccountType;
  readonly normalSide: NormalSide;
  readonly scope: AccountScope;
  readonly allowNegative: boolean;
}

export const CHART_OF_ACCOUNTS = {
  'LA-101': {
    code: 'LA-101',
    name: 'Client funds at partner',
    type: 'ASSET',
    normalSide: 'DEBIT',
    scope: 'PLATFORM',
    allowNegative: false,
  },
  'LA-111': {
    code: 'LA-111',
    name: 'Wassla own cash',
    type: 'ASSET',
    normalSide: 'DEBIT',
    scope: 'PLATFORM',
    allowNegative: true,
  },
  'LA-121': {
    code: 'LA-121',
    name: 'Chargeback receivable',
    type: 'ASSET',
    normalSide: 'DEBIT',
    scope: 'SELLER',
    allowNegative: false,
  },
  'LA-201': {
    code: 'LA-201',
    name: 'Seller HELD',
    type: 'LIABILITY',
    normalSide: 'CREDIT',
    scope: 'SELLER',
    allowNegative: false,
  },
  'LA-202': {
    code: 'LA-202',
    name: 'Seller AVAILABLE',
    type: 'LIABILITY',
    normalSide: 'CREDIT',
    scope: 'SELLER',
    allowNegative: false,
  },
  'LA-203': {
    code: 'LA-203',
    name: 'Seller PENDING_OUT',
    type: 'LIABILITY',
    normalSide: 'CREDIT',
    scope: 'SELLER',
    allowNegative: false,
  },
  'LA-204': {
    code: 'LA-204',
    name: 'Seller RESERVE',
    type: 'LIABILITY',
    normalSide: 'CREDIT',
    scope: 'SELLER',
    allowNegative: false,
  },
  'LA-205': {
    code: 'LA-205',
    name: 'Seller CHARGEBACK HOLD',
    type: 'LIABILITY',
    normalSide: 'CREDIT',
    scope: 'SELLER',
    allowNegative: false,
  },
  'LA-206': {
    code: 'LA-206',
    name: 'Seller CARD HOLD',
    type: 'LIABILITY',
    normalSide: 'CREDIT',
    scope: 'SELLER',
    allowNegative: false,
  },
  'LA-211': {
    code: 'LA-211',
    name: 'Buyer refunds payable',
    type: 'LIABILITY',
    normalSide: 'CREDIT',
    scope: 'PLATFORM',
    allowNegative: false,
  },
  'LA-221': {
    code: 'LA-221',
    name: 'Suspense',
    type: 'LIABILITY',
    normalSide: 'CREDIT',
    scope: 'PLATFORM',
    allowNegative: false,
  },
  'LA-231': {
    code: 'LA-231',
    name: 'Partner payable',
    type: 'LIABILITY',
    normalSide: 'CREDIT',
    scope: 'PLATFORM',
    allowNegative: false,
  },
  'LA-301': {
    code: 'LA-301',
    name: 'Fee revenue',
    type: 'REVENUE',
    normalSide: 'CREDIT',
    scope: 'PLATFORM',
    allowNegative: false,
  },
  'LA-302': {
    code: 'LA-302',
    name: 'Card fee revenue',
    type: 'REVENUE',
    normalSide: 'CREDIT',
    scope: 'PLATFORM',
    allowNegative: false,
  },
  'LA-401': {
    code: 'LA-401',
    name: 'Partner cost',
    type: 'EXPENSE',
    normalSide: 'DEBIT',
    scope: 'PLATFORM',
    allowNegative: false,
  },
  'LA-402': {
    code: 'LA-402',
    name: 'Write-off',
    type: 'EXPENSE',
    normalSide: 'DEBIT',
    scope: 'PLATFORM',
    allowNegative: false,
  },
} as const satisfies Record<string, AccountDefinition>;

export type AccountCode = keyof typeof CHART_OF_ACCOUNTS;

export const ACCOUNT_CODES = Object.keys(CHART_OF_ACCOUNTS) as AccountCode[];

export function accountDefinition(code: AccountCode): AccountDefinition {
  return CHART_OF_ACCOUNTS[code];
}

export type PostingKind =
  | 'P-01'
  | 'P-02'
  | 'P-03'
  | 'P-04a'
  | 'P-04b'
  | 'P-05'
  | 'P-06a'
  | 'P-06b'
  | 'P-06c'
  | 'P-07a'
  | 'P-07b'
  | 'P-07c'
  | 'P-08'
  | 'P-09a'
  | 'P-09b'
  | 'P-09c'
  | 'P-09d'
  | 'P-10a'
  | 'P-10b'
  | 'P-10c'
  | 'P-10d'
  | 'P-11a'
  | 'P-11b'
  | 'P-12'
  | 'P-14';

export interface PostingLine {
  readonly accountCode: AccountCode;
  /** Seller id for seller-scoped accounts; omitted for platform accounts. */
  readonly ownerId?: string;
  readonly direction: LineDirection;
  readonly amount: Money;
}

export interface PostingDraft {
  readonly kind: PostingKind;
  readonly idempotencyRef: string;
  readonly currency: CurrencyCode;
  readonly orderId?: string;
  readonly operationId?: string;
  readonly effectiveAt: Date;
  readonly lines: readonly PostingLine[];
}

function line(
  accountCode: AccountCode,
  direction: LineDirection,
  amount: Money,
  ownerId?: string,
): PostingLine {
  return ownerId === undefined
    ? { accountCode, direction, amount }
    : { accountCode, direction, amount, ownerId };
}

/**
 * Validate a draft before it reaches the database. The database repeats these
 * checks, so a bug or a direct SQL statement cannot create an unbalanced book.
 */
export function validatePosting(draft: PostingDraft): void {
  if (draft.idempotencyRef.trim().length === 0) {
    throw new ValidationError('idempotencyRef is required');
  }
  if (draft.lines.length < 2) {
    throw new UnbalancedPostingError('a posting needs at least two lines');
  }
  const totals = new Map<CurrencyCode, { debit: number; credit: number }>();
  for (const postingLine of draft.lines) {
    const { amount } = postingLine;
    if (!amount.isPositive()) {
      throw new InvalidAmountError('every ledger line must be positive');
    }
    if (amount.currency !== draft.currency) {
      throw new UnbalancedPostingError(
        `line currency ${amount.currency} differs from posting currency ${draft.currency}`,
      );
    }
    const definition = CHART_OF_ACCOUNTS[postingLine.accountCode];
    if (definition === undefined) {
      throw new ValidationError(
        `unknown ledger account ${postingLine.accountCode}`,
      );
    }
    if (definition.scope === 'SELLER' && postingLine.ownerId === undefined) {
      throw new ValidationError(
        `${postingLine.accountCode} needs a seller ownerId`,
      );
    }
    if (definition.scope === 'PLATFORM' && postingLine.ownerId !== undefined) {
      throw new ValidationError(
        `${postingLine.accountCode} is a platform account and takes no ownerId`,
      );
    }
    const bucket = totals.get(amount.currency) ?? { debit: 0, credit: 0 };
    bucket[postingLine.direction === 'DEBIT' ? 'debit' : 'credit'] +=
      amount.minor;
    totals.set(amount.currency, bucket);
  }
  for (const [currency, { debit, credit }] of totals) {
    if (debit !== credit) {
      throw new UnbalancedPostingError(
        `${currency} debits ${debit} != credits ${credit}`,
      );
    }
  }
}

export function postingCurrency(lines: readonly PostingLine[]): CurrencyCode {
  const first = lines[0];
  if (first === undefined) {
    throw new UnbalancedPostingError('a posting needs at least one line');
  }
  return first.amount.currency;
}

// ---------------------------------------------------------------------------
// Posting templates — the only way money moves.
// ---------------------------------------------------------------------------

interface BaseInput {
  readonly idempotencyRef: string;
  readonly effectiveAt: Date;
  readonly orderId?: string;
}

function draft(
  kind: PostingKind,
  input: BaseInput,
  lines: readonly PostingLine[],
): PostingDraft {
  const base = {
    kind,
    idempotencyRef: input.idempotencyRef,
    currency: postingCurrency(lines),
    effectiveAt: input.effectiveAt,
    lines,
  };
  const withOrder =
    input.orderId === undefined ? base : { ...base, orderId: input.orderId };
  validatePosting(withOrder);
  return withOrder;
}

/** P-01: a verified capture moves the buyer's money into the seller's HELD. */
export function capturePosting(input: {
  orderId: string;
  sellerId: string;
  amount: Money;
  idempotencyRef?: string;
  effectiveAt: Date;
}): PostingDraft {
  return draft(
    'P-01',
    {
      idempotencyRef: input.idempotencyRef ?? `capture:${input.orderId}`,
      orderId: input.orderId,
      effectiveAt: input.effectiveAt,
    },
    [
      line('LA-101', 'DEBIT', input.amount),
      line('LA-201', 'CREDIT', input.amount, input.sellerId),
    ],
  );
}

/** P-02: release the held amount, credit net to AVAILABLE and fee to revenue. */
export function releasePosting(input: {
  orderId: string;
  sellerId: string;
  gross: Money;
  fee: Money;
  net: Money;
  /** P-09d: part of the net clears an outstanding chargeback receivable first. */
  receivable?: Money;
  /** P-02/P-11a: reserve share withheld from the seller's net. */
  reserve?: Money;
  idempotencyRef?: string;
  effectiveAt: Date;
}): PostingDraft {
  const receivableMinor = Math.min(
    input.receivable?.minor ?? 0,
    input.net.minor,
  );
  const reserveMinor = Math.min(
    input.reserve?.minor ?? 0,
    input.net.minor - receivableMinor,
  );
  const availableMinor =
    input.net.minor - receivableMinor - reserveMinor;
  const lines: PostingLine[] = [
    line('LA-201', 'DEBIT', input.gross, input.sellerId),
  ];
  if (receivableMinor > 0) {
    lines.push(
      line(
        'LA-121',
        'CREDIT',
        Money.of(receivableMinor, input.net.currency),
        input.sellerId,
      ),
    );
  }
  if (reserveMinor > 0) {
    lines.push(
      line(
        'LA-204',
        'CREDIT',
        Money.of(reserveMinor, input.net.currency),
        input.sellerId,
      ),
    );
  }
  if (availableMinor > 0) {
    lines.push(
      line(
        'LA-202',
        'CREDIT',
        Money.of(availableMinor, input.net.currency),
        input.sellerId,
      ),
    );
  }
  if (input.fee.isPositive()) {
    lines.push(line('LA-301', 'CREDIT', input.fee));
  }
  return draft(
    'P-02',
    {
      idempotencyRef: input.idempotencyRef ?? `release:${input.orderId}`,
      orderId: input.orderId,
      effectiveAt: input.effectiveAt,
    },
    lines,
  );
}

/** P-11b: after the hold period, move the order's reserve to AVAILABLE. */
export function reserveReleasePosting(input: {
  reserveId: string;
  sellerId: string;
  amount: Money;
  idempotencyRef?: string;
  effectiveAt: Date;
}): PostingDraft {
  return draft(
    'P-11b',
    {
      idempotencyRef:
        input.idempotencyRef ?? `reserve-release:${input.reserveId}`,
      effectiveAt: input.effectiveAt,
    },
    [
      line('LA-204', 'DEBIT', input.amount, input.sellerId),
      line('LA-202', 'CREDIT', input.amount, input.sellerId),
    ],
  );
}

/** P-04a: full refund decided before release. No fee. */
export function refundHeldPosting(input: {
  orderId: string;
  sellerId: string;
  amount: Money;
  idempotencyRef?: string;
  effectiveAt: Date;
}): PostingDraft {
  return draft(
    'P-04a',
    {
      idempotencyRef: input.idempotencyRef ?? `refund-held:${input.orderId}`,
      orderId: input.orderId,
      effectiveAt: input.effectiveAt,
    },
    [
      line('LA-201', 'DEBIT', input.amount, input.sellerId),
      line('LA-211', 'CREDIT', input.amount),
    ],
  );
}

/** P-04b: the partner paid the refund to the buyer. */
export function refundPaidPosting(input: {
  orderId: string;
  amount: Money;
  idempotencyRef?: string;
  effectiveAt: Date;
}): PostingDraft {
  return draft(
    'P-04b',
    {
      idempotencyRef: input.idempotencyRef ?? `refund-paid:${input.orderId}`,
      orderId: input.orderId,
      effectiveAt: input.effectiveAt,
    },
    [
      line('LA-211', 'DEBIT', input.amount),
      line('LA-101', 'CREDIT', input.amount),
    ],
  );
}

/** P-05: partial refund plus release of the remainder; fee on the released part. */
export function partialRefundPosting(input: {
  orderId: string;
  sellerId: string;
  gross: Money;
  refund: Money;
  net: Money;
  fee: Money;
  idempotencyRef?: string;
  effectiveAt: Date;
}): PostingDraft {
  const lines: PostingLine[] = [
    line('LA-201', 'DEBIT', input.gross, input.sellerId),
  ];
  if (input.refund.isPositive()) {
    lines.push(line('LA-211', 'CREDIT', input.refund));
  }
  if (input.net.isPositive()) {
    lines.push(line('LA-202', 'CREDIT', input.net, input.sellerId));
  }
  if (input.fee.isPositive()) {
    lines.push(line('LA-301', 'CREDIT', input.fee));
  }
  return draft(
    'P-05',
    {
      idempotencyRef: input.idempotencyRef ?? `partial-refund:${input.orderId}`,
      orderId: input.orderId,
      effectiveAt: input.effectiveAt,
    },
    lines,
  );
}

/** P-06a: seller asks for a withdrawal; AVAILABLE -> PENDING_OUT. */
export function payoutRequestPosting(input: {
  payoutId: string;
  sellerId: string;
  amount: Money;
  effectiveAt: Date;
}): PostingDraft {
  return draft(
    'P-06a',
    {
      idempotencyRef: `payout-request:${input.payoutId}`,
      effectiveAt: input.effectiveAt,
    },
    [
      line('LA-202', 'DEBIT', input.amount, input.sellerId),
      line('LA-203', 'CREDIT', input.amount, input.sellerId),
    ],
  );
}

/** P-06b: the partner confirms the transfer. */
export function payoutPaidPosting(input: {
  payoutId: string;
  sellerId: string;
  amount: Money;
  effectiveAt: Date;
}): PostingDraft {
  return draft(
    'P-06b',
    {
      idempotencyRef: `payout-paid:${input.payoutId}`,
      effectiveAt: input.effectiveAt,
    },
    [
      line('LA-203', 'DEBIT', input.amount, input.sellerId),
      line('LA-101', 'CREDIT', input.amount),
    ],
  );
}

/** P-06c: a failed or returned payout goes back to AVAILABLE. */
export function payoutFailedPosting(input: {
  payoutId: string;
  sellerId: string;
  amount: Money;
  effectiveAt: Date;
}): PostingDraft {
  return draft(
    'P-06c',
    {
      idempotencyRef: `payout-failed:${input.payoutId}`,
      effectiveAt: input.effectiveAt,
    },
    [
      line('LA-203', 'DEBIT', input.amount, input.sellerId),
      line('LA-202', 'CREDIT', input.amount, input.sellerId),
    ],
  );
}

/** P-03: daily fee sweep from client funds to Wassla's own cash. */
export function feeSweepPosting(input: {
  sweepId: string;
  amount: Money;
  effectiveAt: Date;
}): PostingDraft {
  return draft(
    'P-03',
    {
      idempotencyRef: `fee-sweep:${input.sweepId}`,
      effectiveAt: input.effectiveAt,
    },
    [
      line('LA-111', 'DEBIT', input.amount),
      line('LA-101', 'CREDIT', input.amount),
    ],
  );
}

/** P-07a: an identified top-up from the seller's own account. */
export function topUpPosting(input: {
  topUpId: string;
  sellerId: string;
  amount: Money;
  effectiveAt: Date;
}): PostingDraft {
  return draft(
    'P-07a',
    {
      idempotencyRef: `top-up:${input.topUpId}`,
      effectiveAt: input.effectiveAt,
    },
    [
      line('LA-101', 'DEBIT', input.amount),
      line('LA-202', 'CREDIT', input.amount, input.sellerId),
    ],
  );
}

/** P-07b: incoming money that cannot be matched to an own-name account. */
export function topUpSuspensePosting(input: {
  topUpId: string;
  amount: Money;
  effectiveAt: Date;
}): PostingDraft {
  return draft(
    'P-07b',
    {
      idempotencyRef: `top-up-suspense:${input.topUpId}`,
      effectiveAt: input.effectiveAt,
    },
    [
      line('LA-101', 'DEBIT', input.amount),
      line('LA-221', 'CREDIT', input.amount),
    ],
  );
}

/** P-07c credit: Ops matched the transfer to the seller. */
export function suspenseCreditPosting(input: {
  topUpId: string;
  sellerId: string;
  amount: Money;
  effectiveAt: Date;
}): PostingDraft {
  return draft(
    'P-07c',
    {
      idempotencyRef: `top-up-credit:${input.topUpId}`,
      effectiveAt: input.effectiveAt,
    },
    [
      line('LA-221', 'DEBIT', input.amount),
      line('LA-202', 'CREDIT', input.amount, input.sellerId),
    ],
  );
}

/** P-07c return: Ops sends the unmatched money back to the sender. */
export function suspenseReturnPosting(input: {
  topUpId: string;
  amount: Money;
  effectiveAt: Date;
}): PostingDraft {
  return draft(
    'P-07c',
    {
      idempotencyRef: `top-up-return:${input.topUpId}`,
      effectiveAt: input.effectiveAt,
    },
    [
      line('LA-221', 'DEBIT', input.amount),
      line('LA-101', 'CREDIT', input.amount),
    ],
  );
}

/** P-10a: a card authorization holds part of the seller's AVAILABLE. */
export function cardHoldPosting(input: {
  authorizationId: string;
  sellerId: string;
  amount: Money;
  effectiveAt: Date;
}): PostingDraft {
  return draft(
    'P-10a',
    {
      idempotencyRef: `card-hold:${input.authorizationId}`,
      effectiveAt: input.effectiveAt,
    },
    [
      line('LA-202', 'DEBIT', input.amount, input.sellerId),
      line('LA-206', 'CREDIT', input.amount, input.sellerId),
    ],
  );
}

/** P-10b: settlement pays the merchant and returns any unused hold. */
export function cardSettlePosting(input: {
  authorizationId: string;
  sellerId: string;
  held: Money;
  settled: Money;
  effectiveAt: Date;
}): PostingDraft {
  const difference = input.held.subtract(input.settled);
  const lines: PostingLine[] = [
    line('LA-206', 'DEBIT', input.held, input.sellerId),
    line('LA-101', 'CREDIT', input.settled),
  ];
  if (difference.isPositive()) {
    lines.push(line('LA-202', 'CREDIT', difference, input.sellerId));
  }
  return draft(
    'P-10b',
    {
      idempotencyRef: `card-settle:${input.authorizationId}`,
      effectiveAt: input.effectiveAt,
    },
    lines,
  );
}

/** P-10d: a merchant refund returns the settled amount to AVAILABLE. */
export function cardRefundPosting(input: {
  authorizationId: string;
  refundId: string;
  sellerId: string;
  amount: Money;
  effectiveAt: Date;
}): PostingDraft {
  return draft(
    'P-10d',
    {
      idempotencyRef: `card-refund:${input.refundId}`,
      effectiveAt: input.effectiveAt,
    },
    [
      line('LA-101', 'DEBIT', input.amount),
      line('LA-202', 'CREDIT', input.amount, input.sellerId),
    ],
  );
}

/** P-10c: an expired or reversed authorization returns the hold. */
export function cardExpirePosting(input: {
  authorizationId: string;
  sellerId: string;
  amount: Money;
  effectiveAt: Date;
}): PostingDraft {
  return draft(
    'P-10c',
    {
      idempotencyRef: `card-expire:${input.authorizationId}`,
      effectiveAt: input.effectiveAt,
    },
    [
      line('LA-206', 'DEBIT', input.amount, input.sellerId),
      line('LA-202', 'CREDIT', input.amount, input.sellerId),
    ],
  );
}
export function conversionPostings(input: {
  quoteId: string;
  sellerId: string;
  from: Money;
  to: Money;
  effectiveAt: Date;
}): { source: PostingDraft; target: PostingDraft } {
  const source = draft(
    'P-08',
    {
      idempotencyRef: `fx-quote:${input.quoteId}:source`,
      effectiveAt: input.effectiveAt,
    },
    [
      line('LA-202', 'DEBIT', input.from, input.sellerId),
      line('LA-101', 'CREDIT', input.from),
    ],
  );
  const target = draft(
    'P-08',
    {
      idempotencyRef: `fx-quote:${input.quoteId}:target`,
      effectiveAt: input.effectiveAt,
    },
    [
      line('LA-101', 'DEBIT', input.to),
      line('LA-202', 'CREDIT', input.to, input.sellerId),
    ],
  );
  return { source, target };
}

/** P-09a: a chargeback freezes part of AVAILABLE into CHARGEBACK HOLD. */
export function chargebackFreezePosting(input: {
  chargebackId: string;
  sellerId: string;
  amount: Money;
  effectiveAt: Date;
}): PostingDraft {
  return draft(
    'P-09a',
    {
      idempotencyRef: `chargeback-freeze:${input.chargebackId}`,
      effectiveAt: input.effectiveAt,
    },
    [
      line('LA-202', 'DEBIT', input.amount, input.sellerId),
      line('LA-205', 'CREDIT', input.amount, input.sellerId),
    ],
  );
}

/** P-09b: a lost chargeback leaves the seller; Wassla advances any shortfall. */
export function chargebackLostPosting(input: {
  chargebackId: string;
  sellerId: string;
  frozen: Money;
  shortfall: Money;
  effectiveAt: Date;
}): PostingDraft {
  const currency = input.frozen.currency;
  const lines: PostingLine[] = [];
  if (input.frozen.isPositive()) {
    lines.push(line('LA-205', 'DEBIT', input.frozen, input.sellerId));
    lines.push(line('LA-101', 'CREDIT', input.frozen));
  }
  if (input.shortfall.isPositive()) {
    lines.push(line('LA-121', 'DEBIT', input.shortfall, input.sellerId));
    lines.push(line('LA-111', 'CREDIT', input.shortfall));
  }
  if (lines.length < 2) {
    throw new UnbalancedPostingError(
      'a lost chargeback needs a frozen amount or a shortfall',
    );
  }
  return draft(
    'P-09b',
    {
      idempotencyRef: `chargeback-lost:${input.chargebackId}`,
      effectiveAt: input.effectiveAt,
    },
    lines.map((postingLine) => ({ ...postingLine, amount: Money.of(postingLine.amount.minor, currency) })),
  );
}

/** P-09c: a won chargeback returns the frozen money to AVAILABLE. */
export function chargebackWonPosting(input: {
  chargebackId: string;
  sellerId: string;
  amount: Money;
  effectiveAt: Date;
}): PostingDraft {
  return draft(
    'P-09c',
    {
      idempotencyRef: `chargeback-won:${input.chargebackId}`,
      effectiveAt: input.effectiveAt,
    },
    [
      line('LA-205', 'DEBIT', input.amount, input.sellerId),
      line('LA-202', 'CREDIT', input.amount, input.sellerId),
    ],
  );
}

/**
 * P-09d cash leg: when a later release clears a receivable, the cash Wassla
 * advanced moves from client funds back to Wassla's own cash.
 */
export function receivableRecoveryPosting(input: {
  recoveryId: string;
  amount: Money;
  effectiveAt: Date;
}): PostingDraft {
  return draft(
    'P-09d',
    {
      idempotencyRef: `receivable-recovery:${input.recoveryId}`,
      effectiveAt: input.effectiveAt,
    },
    [
      line('LA-111', 'DEBIT', input.amount),
      line('LA-101', 'CREDIT', input.amount),
    ],
  );
}
