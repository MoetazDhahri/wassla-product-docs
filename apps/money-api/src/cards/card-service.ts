import { randomInt, randomUUID } from 'node:crypto';
import {
  LimitExceededError,
  Money,
  NotFoundError,
  TokenizationUnavailableError,
  ValidationError,
  cardExpirePosting,
  cardHoldPosting,
  cardRefundPosting,
  cardSettlePosting,
  type CurrencyCode,
} from '@wassla/domain';
import { withTransaction, type Db } from '../db/database.js';
import type { LedgerRepository } from '../ledger/ledger-repository.js';
import { emitOutbox } from '../orders/events.js';
import type { Clock } from '../platform/clock.js';
import { APP_CONFIG } from '../platform/config.js';
import { LEVEL_LIMITS, type KycLevel } from '../platform/limits.js';
import type { StepUpVerifier } from '../platform/step-up.js';

export type CardStatus = 'ACTIVE' | 'FROZEN' | 'TERMINATED';

export interface CardRecord {
  readonly id: string;
  readonly sellerId: string;
  readonly currency: CurrencyCode;
  readonly status: CardStatus;
  readonly partnerCardRef: string;
  readonly last4: string;
  readonly brand: string;
  readonly limitTxnMinor: number;
  readonly limitMonthMinor: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export type AuthorizationStatus =
  | 'AUTHORIZED'
  | 'SETTLED'
  | 'EXPIRED'
  | 'DECLINED';

export interface CardAuthorizationRecord {
  readonly id: string;
  readonly cardId: string;
  readonly sellerId: string;
  readonly amountMinor: number;
  readonly settledMinor: number | null;
  readonly currency: CurrencyCode;
  readonly merchantCategory: string;
  readonly status: AuthorizationStatus;
  readonly declineReason: string | null;
  readonly refundedMinor: number;
  readonly refundedAt: string | null;
  readonly createdAt: string;
  readonly settledAt: string | null;
}

export interface CardThreeDSChallenge {
  readonly id: string;
  readonly cardId: string;
  readonly sellerId: string;
  readonly amountMinor: number;
  readonly feeMinor: number;
  readonly totalMinor: number;
  readonly currency: CurrencyCode;
  readonly foreignCurrency: 'EUR' | 'TND' | null;
  readonly rateMicro: number | null;
  readonly feeBps: number;
  readonly merchantCategory: string;
  readonly status: 'PENDING' | 'APPROVED' | 'DECLINED' | 'EXPIRED';
  readonly authorizationId: string | null;
  readonly expiresAt: string;
  readonly createdAt: string;
  readonly decidedAt: string | null;
}

interface CardRow {
  id: string;
  seller_id: string;
  currency: CurrencyCode;
  status: CardStatus;
  partner_card_ref: string;
  last4: string;
  brand: string;
  limit_txn_minor: number;
  limit_month_minor: number;
  created_at: string;
  updated_at: string;
}

interface AuthorizationRow {
  id: string;
  card_id: string;
  seller_id: string;
  amount_minor: number;
  settled_minor: number | null;
  currency: CurrencyCode;
  merchant_category: string;
  status: AuthorizationStatus;
  decline_reason: string | null;
  refunded_minor: number;
  refunded_at: string | null;
  created_at: string;
  settled_at: string | null;
}

const CARD_LIMITS: Partial<
  Record<KycLevel, { txnMinor: number; monthMinor: number }>
> = {
  L2: {
    txnMinor: APP_CONFIG.cardLimitL2TxnMinor,
    monthMinor: APP_CONFIG.cardLimitL2MonthMinor,
  },
  L3: {
    txnMinor: APP_CONFIG.cardLimitL3TxnMinor,
    monthMinor: APP_CONFIG.cardLimitL3MonthMinor,
  },
};

const BLOCKED_CATEGORIES = APP_CONFIG.cardBlockedCategories;

function mapCard(row: CardRow): CardRecord {
  return {
    id: row.id,
    sellerId: row.seller_id,
    currency: row.currency,
    status: row.status,
    partnerCardRef: row.partner_card_ref,
    last4: row.last4,
    brand: row.brand,
    limitTxnMinor: row.limit_txn_minor,
    limitMonthMinor: row.limit_month_minor,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapAuthorization(row: AuthorizationRow): CardAuthorizationRecord {
  return {
    id: row.id,
    cardId: row.card_id,
    sellerId: row.seller_id,
    amountMinor: row.amount_minor,
    settledMinor: row.settled_minor,
    currency: row.currency,
    merchantCategory: row.merchant_category,
    status: row.status,
    declineReason: row.decline_reason,
    refundedMinor: row.refunded_minor,
    refundedAt: row.refunded_at,
    createdAt: row.created_at,
    settledAt: row.settled_at,
  };
}

interface ThreeDSRow {
  id: string;
  card_id: string;
  seller_id: string;
  amount_minor: number;
  fee_minor: number;
  total_minor: number;
  currency: CurrencyCode;
  foreign_currency: 'EUR' | 'TND' | null;
  rate_micro: number | null;
  fee_bps: number;
  merchant_category: string;
  status: 'PENDING' | 'APPROVED' | 'DECLINED' | 'EXPIRED';
  authorization_id: string | null;
  expires_at: string;
  created_at: string;
  decided_at: string | null;
}

function mapThreeDS(row: ThreeDSRow): CardThreeDSChallenge {
  return {
    id: row.id,
    cardId: row.card_id,
    sellerId: row.seller_id,
    amountMinor: row.amount_minor,
    feeMinor: row.fee_minor,
    totalMinor: row.total_minor,
    currency: row.currency,
    foreignCurrency: row.foreign_currency,
    rateMicro: row.rate_micro,
    feeBps: row.fee_bps,
    merchantCategory: row.merchant_category,
    status: row.status,
    authorizationId: row.authorization_id,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    decidedAt: row.decided_at,
  };
}

/**
 * C-01 virtual cards. The service never sees or stores a card number, expiry or
 * security code (BR-CRD-05); it keeps only the partner reference and last4.
 */
export class CardService {
  constructor(
    private readonly db: Db,
    private readonly ledger: LedgerRepository,
    private readonly clock: Clock,
    private readonly stepUp: StepUpVerifier,
  ) {}

  issueCard(
    sellerId: string,
    currency: CurrencyCode,
    options: { readonly replacing?: string } = {},
  ): CardRecord {
    const level = this.level(sellerId);
    const limits = CARD_LIMITS[level];
    if (limits === undefined) {
      throw new LimitExceededError(
        'level',
        'Virtual cards require KYC level L2 or higher.',
      );
    }
    const existing = this.db
      .prepare(
        "SELECT id FROM cards WHERE seller_id = ? AND currency = ? AND status = 'ACTIVE'",
      )
      .get(sellerId, currency) as { id: string } | undefined;
    if (
      existing !== undefined &&
      existing.id !== options.replacing
    ) {
      throw new ValidationError(
        'one active virtual card per currency is allowed',
      );
    }
    return withTransaction(this.db, () => {
      const now = this.clock.now();
      const id = `crd_${randomUUID()}`;
      const partnerCardRef = `sbx_card_${randomUUID()}`;
      const last4 = randomInt(0, 10_000).toString().padStart(4, '0');
      this.db
        .prepare(
          `INSERT INTO cards
             (id, seller_id, currency, status, partner_card_ref, last4, brand,
              limit_txn_minor, limit_month_minor, created_at, updated_at)
           VALUES (?, ?, ?, 'ACTIVE', ?, ?, 'Wassla Virtual', ?, ?, ?, ?)`,
        )
        .run(
          id,
          sellerId,
          currency,
          partnerCardRef,
          last4,
          limits.txnMinor,
          limits.monthMinor,
          now.toISOString(),
          now.toISOString(),
        );
      emitOutbox(this.db, {
        eventType: 'card.issued',
        aggregateType: 'CARD',
        aggregateId: id,
        aggregateVersion: 0,
        payload: { sellerId, currency, last4 },
        occurredAt: now,
      });
      return this.getCard(id);
    });
  }

  listCards(sellerId: string): readonly CardRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM cards WHERE seller_id = ? ORDER BY created_at')
      .all(sellerId) as unknown as CardRow[];
    return rows.map(mapCard);
  }

  getCard(cardId: string): CardRecord {
    return mapCard(this.requireCard(cardId));
  }

  freeze(cardId: string): CardRecord {
    return this.changeStatus(cardId, 'FROZEN');
  }

  unfreeze(cardId: string): CardRecord {
    return this.changeStatus(cardId, 'ACTIVE');
  }

  updateLimits(
    cardId: string,
    input: {
      readonly limitTxnMinor?: number;
      readonly limitMonthMinor?: number;
    },
  ): CardRecord {
    return withTransaction(this.db, () => {
      const card = this.requireCard(cardId);
      if (card.status === 'TERMINATED') {
        throw new ValidationError('a terminated card cannot change limits');
      }
      const limits = CARD_LIMITS[this.level(card.seller_id)];
      if (limits === undefined) {
        throw new LimitExceededError(
          'level',
          'Virtual cards require KYC level L2 or higher.',
        );
      }
      const txnMinor = input.limitTxnMinor ?? card.limit_txn_minor;
      const monthMinor = input.limitMonthMinor ?? card.limit_month_minor;
      if (
        !Number.isSafeInteger(txnMinor) ||
        txnMinor <= 0 ||
        !Number.isSafeInteger(monthMinor) ||
        monthMinor <= 0
      ) {
        throw new ValidationError(
          'card limits must be positive integers in minor units',
        );
      }
      if (txnMinor > limits.txnMinor || monthMinor > limits.monthMinor) {
        throw new ValidationError(
          'a card limit cannot exceed the level limit',
        );
      }
      const now = this.clock.now();
      this.db
        .prepare(
          `UPDATE cards
              SET limit_txn_minor = ?, limit_month_minor = ?, updated_at = ?
            WHERE id = ?`,
        )
        .run(txnMinor, monthMinor, now.toISOString(), cardId);
      emitOutbox(this.db, {
        eventType: 'card.limits.changed',
        aggregateType: 'CARD',
        aggregateId: cardId,
        aggregateVersion: 0,
        payload: { limitTxnMinor: txnMinor, limitMonthMinor: monthMinor },
        occurredAt: now,
      });
      return this.getCard(cardId);
    });
  }

  replace(cardId: string): {
    replaced: CardRecord;
    card: CardRecord;
  } {
    return withTransaction(this.db, () => {
      const old = this.requireCard(cardId);
      if (old.status === 'TERMINATED') {
        throw new ValidationError('this card is already terminated');
      }
      const now = this.clock.now();
      this.db
        .prepare(
          "UPDATE cards SET status = 'FROZEN', updated_at = ? WHERE id = ?",
        )
        .run(now.toISOString(), cardId);
      emitOutbox(this.db, {
        eventType: 'card.state.changed',
        aggregateType: 'CARD',
        aggregateId: cardId,
        aggregateVersion: 0,
        payload: { status: 'FROZEN', reason: 'replaced' },
        occurredAt: now,
      });
      const card = this.issueCard(old.seller_id, old.currency, {
        replacing: cardId,
      });
      emitOutbox(this.db, {
        eventType: 'card.replaced',
        aggregateType: 'CARD',
        aggregateId: card.id,
        aggregateVersion: 0,
        payload: { oldCardId: cardId, newCardId: card.id },
        occurredAt: now,
      });
      return { replaced: this.getCard(cardId), card };
    });
  }

  terminate(cardId: string): CardRecord {
    return withTransaction(this.db, () => {
      const card = this.requireCard(cardId);
      if (card.status === 'TERMINATED') return mapCard(card);
      const now = this.clock.now();
      this.db
        .prepare(
          "UPDATE cards SET status = 'TERMINATED', updated_at = ? WHERE id = ?",
        )
        .run(now.toISOString(), cardId);
      const open = this.db
        .prepare(
          "SELECT * FROM card_authorizations WHERE card_id = ? AND status = 'AUTHORIZED'",
        )
        .all(cardId) as unknown as AuthorizationRow[];
      for (const authorization of open) {
        this.expireAuthorizationRow(authorization, now);
      }
      emitOutbox(this.db, {
        eventType: 'card.state.changed',
        aggregateType: 'CARD',
        aggregateId: cardId,
        aggregateVersion: 0,
        payload: { status: 'TERMINATED' },
        occurredAt: now,
      });
      return this.getCard(cardId);
    });
  }

  authorize(
    cardId: string,
    input: { amountMinor: number; merchantCategory: string },
  ): CardAuthorizationRecord {
    return withTransaction(this.db, () => {
      const card = this.requireCard(cardId);
      const amount = Money.of(input.amountMinor, card.currency);
      const declineReason = this.authorizationDeclineReason(
        card,
        amount.minor,
        input.merchantCategory,
      );
      if (declineReason !== null) {
        return this.recordDecline(
          card,
          amount.minor,
          input.merchantCategory,
          declineReason,
        );
      }

      const now = this.clock.now();
      const id = `cau_${randomUUID()}`;
      this.ledger.post(
        cardHoldPosting({
          authorizationId: id,
          sellerId: card.seller_id,
          amount,
          effectiveAt: now,
        }),
        now,
      );
      this.db
        .prepare(
          `INSERT INTO card_authorizations
             (id, card_id, seller_id, amount_minor, currency, merchant_category,
              status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'AUTHORIZED', ?)`,
        )
        .run(
          id,
          cardId,
          card.seller_id,
          amount.minor,
          card.currency,
          input.merchantCategory,
          now.toISOString(),
        );
      emitOutbox(this.db, {
        eventType: 'card.authorization.decided',
        aggregateType: 'CARD',
        aggregateId: cardId,
        aggregateVersion: 0,
        payload: {
          authorizationId: id,
          amountMinor: amount.minor,
          decision: 'AUTHORIZED',
        },
        occurredAt: now,
      });
      return this.getAuthorization(id);
    });
  }

  private authorizationDeclineReason(
    card: CardRow,
    amountMinor: number,
    merchantCategory: string,
  ): string | null {
    if (card.status !== 'ACTIVE') return 'card_not_active';
    if (BLOCKED_CATEGORIES.has(merchantCategory.toUpperCase())) {
      return 'blocked_category';
    }
    if (amountMinor > card.limit_txn_minor) return 'limit_per_transaction';
    const month = this.clock.now().toISOString().slice(0, 7);
    const spent = this.db
      .prepare(
        `SELECT COALESCE(SUM(settled_minor), 0) AS total
           FROM card_authorizations
          WHERE card_id = ? AND status = 'SETTLED' AND created_at LIKE ?`,
      )
      .get(card.id, `${month}%`) as { total: number };
    if (spent.total + amountMinor > card.limit_month_minor) {
      return 'limit_monthly';
    }
    const available = this.ledger.getBalance(
      'LA-202',
      card.seller_id,
      card.currency,
    );
    if (amountMinor > available.minor) return 'insufficient_funds';
    return null;
  }

  private recordDecline(
    card: CardRow,
    amountMinor: number,
    merchantCategory: string,
    reason: string,
  ): CardAuthorizationRecord {
    const now = this.clock.now();
    const id = `cau_${randomUUID()}`;
    this.db
      .prepare(
        `INSERT INTO card_authorizations
           (id, card_id, seller_id, amount_minor, currency, merchant_category,
            status, decline_reason, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'DECLINED', ?, ?)`,
      )
      .run(
        id,
        card.id,
        card.seller_id,
        amountMinor,
        card.currency,
        merchantCategory,
        reason,
        now.toISOString(),
      );
    return this.getAuthorization(id);
  }

  authorizeOnline(
    cardId: string,
    input: {
      amountMinor: number;
      merchantCategory: string;
      foreignCurrency?: 'EUR' | 'TND';
    },
  ): CardThreeDSChallenge {
    const card = this.requireCard(cardId);
    const amount = Money.of(input.amountMinor, card.currency);
    const feeBps = input.foreignCurrency === undefined ? 0 : APP_CONFIG.cardFxFeeBps;
    const feeMinor =
      input.foreignCurrency === undefined
        ? 0
        : Math.floor((amount.minor * feeBps) / 10_000);
    const totalMinor = amount.minor + feeMinor;
    const reason = this.authorizationDeclineReason(
      card,
      totalMinor,
      input.merchantCategory,
    );
    if (reason !== null) throw new ValidationError(reason);

    return withTransaction(this.db, () => {
      const now = this.clock.now();
      const id = `c3d_${randomUUID()}`;
      const expiresAt = new Date(
        now.getTime() + APP_CONFIG.cardThreeDsWindowMs,
      ).toISOString();
      this.db
        .prepare(
          `INSERT INTO card_3ds_challenges
             (id, card_id, seller_id, amount_minor, fee_minor, total_minor,
              currency, foreign_currency, rate_micro, fee_bps,
              merchant_category, status, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?)`,
        )
        .run(
          id,
          card.id,
          card.seller_id,
          amount.minor,
          feeMinor,
          totalMinor,
          card.currency,
          input.foreignCurrency ?? null,
          input.foreignCurrency === undefined
            ? null
            : APP_CONFIG.cardFxRateMicro,
          feeBps,
          input.merchantCategory,
          expiresAt,
          now.toISOString(),
        );
      emitOutbox(this.db, {
        eventType: 'card.3ds.started',
        aggregateType: 'CARD',
        aggregateId: card.id,
        aggregateVersion: 0,
        payload: {
          challengeId: id,
          amountMinor: amount.minor,
          feeMinor,
          totalMinor,
          foreignCurrency: input.foreignCurrency ?? null,
        },
        occurredAt: now,
      });
      return this.getThreeDS(id);
    });
  }

  approveThreeDS(challengeId: string): CardAuthorizationRecord {
    return withTransaction(this.db, () => {
      const challenge = this.requireThreeDS(challengeId);
      if (challenge.status === 'APPROVED' && challenge.authorizationId !== null) {
        return this.getAuthorization(challenge.authorizationId);
      }
      if (challenge.status !== 'PENDING') {
        throw new ValidationError('this 3-D Secure challenge is not pending');
      }
      const now = this.clock.now();
      if (Date.parse(challenge.expiresAt) <= now.getTime()) {
        return this.expireChallengeRow(challenge, '3ds_timeout');
      }
      const authorization = this.authorize(challenge.cardId, {
        amountMinor: challenge.totalMinor,
        merchantCategory: challenge.merchantCategory,
      });
      const status =
        authorization.status === 'AUTHORIZED' ? 'APPROVED' : 'DECLINED';
      this.db
        .prepare(
          `UPDATE card_3ds_challenges
              SET status = ?, authorization_id = ?, decided_at = ?
            WHERE id = ? AND status = 'PENDING'`,
        )
        .run(
          status,
          authorization.id,
          now.toISOString(),
          challengeId,
        );
      emitOutbox(this.db, {
        eventType: 'card.3ds.decided',
        aggregateType: 'CARD',
        aggregateId: challenge.cardId,
        aggregateVersion: 0,
        payload: {
          challengeId,
          decision: status,
          authorizationId: authorization.id,
          reason: authorization.declineReason,
        },
        occurredAt: now,
      });
      return authorization;
    });
  }

  declineThreeDS(
    challengeId: string,
    reason = '3ds_declined',
  ): CardAuthorizationRecord {
    return withTransaction(this.db, () => {
      const challenge = this.requireThreeDS(challengeId);
      if (challenge.status !== 'PENDING') {
        if (challenge.authorizationId !== null) {
          return this.getAuthorization(challenge.authorizationId);
        }
        throw new ValidationError('this 3-D Secure challenge is not pending');
      }
      const card = this.requireCard(challenge.cardId);
      const authorization = this.recordDecline(
        card,
        challenge.totalMinor,
        challenge.merchantCategory,
        reason,
      );
      const now = this.clock.now();
      this.db
        .prepare(
          `UPDATE card_3ds_challenges
              SET status = 'DECLINED', authorization_id = ?, decided_at = ?
            WHERE id = ? AND status = 'PENDING'`,
        )
        .run(authorization.id, now.toISOString(), challengeId);
      emitOutbox(this.db, {
        eventType: 'card.3ds.decided',
        aggregateType: 'CARD',
        aggregateId: challenge.cardId,
        aggregateVersion: 0,
        payload: { challengeId, decision: 'DECLINED', reason },
        occurredAt: now,
      });
      return authorization;
    });
  }

  expireThreeDS(challengeId: string): CardAuthorizationRecord {
    return withTransaction(this.db, () => {
      const challenge = this.requireThreeDS(challengeId);
      if (challenge.status !== 'PENDING') {
        if (challenge.authorizationId !== null) {
          return this.getAuthorization(challenge.authorizationId);
        }
        throw new ValidationError('this 3-D Secure challenge is not pending');
      }
      if (Date.parse(challenge.expiresAt) > this.clock.now().getTime()) {
        throw new ValidationError('this 3-D Secure challenge has not expired');
      }
      return this.expireChallengeRow(challenge, '3ds_timeout');
    });
  }

  runThreeDSExpiry(): readonly string[] {
    const due = this.db
      .prepare(
        "SELECT id FROM card_3ds_challenges WHERE status = 'PENDING' AND expires_at <= ? ORDER BY expires_at",
      )
      .all(this.clock.now().toISOString()) as Array<{ id: string }>;
    for (const row of due) {
      this.expireThreeDS(row.id);
    }
    return due.map((row) => row.id);
  }

  getThreeDS(challengeId: string): CardThreeDSChallenge {
    return this.requireThreeDS(challengeId);
  }

  private expireChallengeRow(
    challenge: CardThreeDSChallenge,
    reason: string,
  ): CardAuthorizationRecord {
    const card = this.requireCard(challenge.cardId);
    const authorization = this.recordDecline(
      card,
      challenge.totalMinor,
      challenge.merchantCategory,
      reason,
    );
    const now = this.clock.now();
    this.db
      .prepare(
        `UPDATE card_3ds_challenges
            SET status = 'EXPIRED', authorization_id = ?, decided_at = ?
          WHERE id = ? AND status = 'PENDING'`,
      )
      .run(authorization.id, now.toISOString(), challenge.id);
    emitOutbox(this.db, {
      eventType: 'card.3ds.expired',
      aggregateType: 'CARD',
      aggregateId: challenge.cardId,
      aggregateVersion: 0,
      payload: {
        challengeId: challenge.id,
        authorizationId: authorization.id,
        reason,
      },
      occurredAt: now,
    });
    return authorization;
  }

  private requireThreeDS(challengeId: string): CardThreeDSChallenge {
    const row = this.db
      .prepare('SELECT * FROM card_3ds_challenges WHERE id = ?')
      .get(challengeId) as unknown as ThreeDSRow | undefined;
    if (row === undefined) {
      throw new NotFoundError(`3-D Secure challenge ${challengeId}`);
    }
    return mapThreeDS(row);
  }

  settle(
    authorizationId: string,
    settledAmountMinor: number,
  ): CardAuthorizationRecord {
    return withTransaction(this.db, () => {
      const authorization = this.requireAuthorization(authorizationId);
      if (authorization.status !== 'AUTHORIZED') return authorization;
      const held = Money.of(
        authorization.amountMinor,
        authorization.currency,
      );
      const settled = Money.of(settledAmountMinor, authorization.currency);
      if (!settled.isPositive() || settled.compare(held) > 0) {
        throw new ValidationError(
          'the settled amount must be above zero and at most the hold',
        );
      }
      const now = this.clock.now();
      this.ledger.post(
        cardSettlePosting({
          authorizationId,
          sellerId: authorization.sellerId,
          held,
          settled,
          effectiveAt: now,
        }),
        now,
      );
      this.db
        .prepare(
          `UPDATE card_authorizations
              SET status = 'SETTLED', settled_minor = ?, settled_at = ?
            WHERE id = ? AND status = 'AUTHORIZED'`,
        )
        .run(settled.minor, now.toISOString(), authorizationId);
      emitOutbox(this.db, {
        eventType: 'card.spend.settled',
        aggregateType: 'CARD',
        aggregateId: authorization.cardId,
        aggregateVersion: 0,
        payload: {
          authorizationId,
          amountMinor: settled.minor,
          currency: authorization.currency,
          merchantCategory: authorization.merchantCategory,
        },
        occurredAt: now,
      });
      return this.getAuthorization(authorizationId);
    });
  }

  /**
   * P1-055 / P-10d: a merchant refund returns settled money to AVAILABLE and
   * emits the matching reversal event. A partner refund reference dedupes the
   * posting; partial refunds are allowed up to the settled amount.
   */
  refundSettlement(
    authorizationId: string,
    input: { amountMinor?: number; refundRef?: string } = {},
  ): CardAuthorizationRecord {
    return withTransaction(this.db, () => {
      const authorization = this.requireAuthorization(authorizationId);
      if (authorization.status !== 'SETTLED') {
        throw new ValidationError('only a settled card spend can be refunded');
      }
      const settledMinor = authorization.settledMinor ?? 0;
      const alreadyRefunded = authorization.refundedMinor;
      if (input.refundRef !== undefined) {
        const existing = this.db
          .prepare('SELECT id FROM card_refunds WHERE refund_ref = ?')
          .get(input.refundRef);
        if (existing !== undefined) {
          return this.getAuthorization(authorizationId);
        }
      }
      const remaining = settledMinor - alreadyRefunded;
      const amountMinor = input.amountMinor ?? remaining;
      if (
        !Number.isSafeInteger(amountMinor) ||
        amountMinor <= 0 ||
        amountMinor > remaining
      ) {
        throw new ValidationError(
          'the refund must be above zero and at most the unrefunded settled amount',
        );
      }
      const now = this.clock.now();
      const refundId = `crf_${randomUUID()}`;
      const refundRef =
        input.refundRef ??
        `auto:${authorizationId}:${alreadyRefunded + amountMinor}`;
      const amount = Money.of(amountMinor, authorization.currency);
      this.ledger.post(
        cardRefundPosting({
          authorizationId,
          refundId,
          sellerId: authorization.sellerId,
          amount,
          effectiveAt: now,
        }),
        now,
      );
      this.db
        .prepare(
          `INSERT INTO card_refunds
             (id, authorization_id, refund_ref, amount_minor, currency, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run(
          refundId,
          authorizationId,
          refundRef,
          amountMinor,
          authorization.currency,
          now.toISOString(),
        );
      this.db
        .prepare(
          `UPDATE card_authorizations
              SET refunded_minor = refunded_minor + ?, refunded_at = ?
            WHERE id = ?`,
        )
        .run(amountMinor, now.toISOString(), authorizationId);
      emitOutbox(this.db, {
        eventType: 'card.spend.reversed',
        aggregateType: 'CARD',
        aggregateId: authorization.cardId,
        aggregateVersion: 0,
        payload: {
          authorizationId,
          refundId,
          refundRef,
          amountMinor,
          currency: authorization.currency,
          merchantCategory: authorization.merchantCategory,
          settledMinor,
          reversedAt: now.toISOString(),
        },
        occurredAt: now,
      });
      return this.getAuthorization(authorizationId);
    });
  }

  expire(authorizationId: string): CardAuthorizationRecord {
    return withTransaction(this.db, () => {
      const authorization = this.requireAuthorization(authorizationId);
      if (authorization.status !== 'AUTHORIZED') return authorization;
      this.expireAuthorizationRow(
        {
          id: authorization.id,
          card_id: authorization.cardId,
          seller_id: authorization.sellerId,
          amount_minor: authorization.amountMinor,
          settled_minor: authorization.settledMinor,
          currency: authorization.currency,
          merchant_category: authorization.merchantCategory,
          status: authorization.status,
          decline_reason: authorization.declineReason,
          refunded_minor: authorization.refundedMinor,
          refunded_at: authorization.refundedAt,
          created_at: authorization.createdAt,
          settled_at: authorization.settledAt,
        },
        this.clock.now(),
      );
      return this.getAuthorization(authorizationId);
    });
  }

  listAuthorizations(cardId: string): readonly CardAuthorizationRecord[] {
    const rows = this.db
      .prepare(
        'SELECT * FROM card_authorizations WHERE card_id = ? ORDER BY created_at',
      )
      .all(cardId) as unknown as AuthorizationRow[];
    return rows.map(mapAuthorization);
  }

  /** BR-CRD-05: the secret widget is on the partner; Wassla stores nothing. */
  secretSession(cardId: string, stepUpId?: string): {
    cardId: string;
    widgetUrl: string;
    expiresAt: string;
  } {
    const card = this.requireCard(cardId);
    this.stepUp.assertVerified(stepUpId, 'CARD_REVEAL');
    if (card.status === 'TERMINATED') {
      throw new ValidationError('this card is terminated');
    }
    const now = this.clock.now();
    const expiresAt = new Date(now.getTime() + 5 * 60_000).toISOString();
    emitOutbox(this.db, {
      eventType: 'card.secret.session.opened',
      aggregateType: 'CARD',
      aggregateId: cardId,
      aggregateVersion: 0,
      payload: { cardId, expiresAt },
      occurredAt: now,
    });
    return {
      cardId,
      widgetUrl: `https://sandbox.partner.example/card/${card.partner_card_ref}/secrets`,
      expiresAt,
    };
  }

  /** C-13: the partner sandbox has no tokenization API. Fail closed. */
  tokenize(cardId: string): never {
    this.requireCard(cardId);
    throw new TokenizationUnavailableError();
  }

  private changeStatus(cardId: string, status: CardStatus): CardRecord {
    return withTransaction(this.db, () => {
      const card = this.requireCard(cardId);
      if (card.status === 'TERMINATED') {
        throw new ValidationError('this card is terminated');
      }
      if (card.status === status) return mapCard(card);
      const now = this.clock.now();
      this.db
        .prepare('UPDATE cards SET status = ?, updated_at = ? WHERE id = ?')
        .run(status, now.toISOString(), cardId);
      emitOutbox(this.db, {
        eventType: 'card.state.changed',
        aggregateType: 'CARD',
        aggregateId: cardId,
        aggregateVersion: 0,
        payload: { status },
        occurredAt: now,
      });
      return this.getCard(cardId);
    });
  }

  private expireAuthorizationRow(
    authorization: AuthorizationRow,
    now: Date,
  ): void {
    this.ledger.post(
      cardExpirePosting({
        authorizationId: authorization.id,
        sellerId: authorization.seller_id,
        amount: Money.of(authorization.amount_minor, authorization.currency),
        effectiveAt: now,
      }),
      now,
    );
    this.db
      .prepare(
        "UPDATE card_authorizations SET status = 'EXPIRED' WHERE id = ? AND status = 'AUTHORIZED'",
      )
      .run(authorization.id);
  }

  private level(sellerId: string): KycLevel {
    const row = this.db
      .prepare('SELECT kyc_level FROM seller_settings WHERE seller_id = ?')
      .get(sellerId) as { kyc_level: KycLevel } | undefined;
    return row?.kyc_level ?? 'L1';
  }

  private requireCard(cardId: string): CardRow {
    const row = this.db
      .prepare('SELECT * FROM cards WHERE id = ?')
      .get(cardId) as unknown as CardRow | undefined;
    if (row === undefined) throw new NotFoundError(`card ${cardId}`);
    return row;
  }

  private getAuthorization(id: string): CardAuthorizationRecord {
    return this.requireAuthorization(id);
  }

  private requireAuthorization(id: string): CardAuthorizationRecord {
    const row = this.db
      .prepare('SELECT * FROM card_authorizations WHERE id = ?')
      .get(id) as unknown as AuthorizationRow | undefined;
    if (row === undefined) {
      throw new NotFoundError(`card authorization ${id}`);
    }
    return mapAuthorization(row);
  }
}
