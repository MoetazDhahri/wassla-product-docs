import { randomInt, randomUUID } from 'node:crypto';
import {
  LimitExceededError,
  Money,
  NotFoundError,
  TokenizationUnavailableError,
  ValidationError,
  cardExpirePosting,
  cardHoldPosting,
  cardSettlePosting,
  type CurrencyCode,
} from '@wassla/domain';
import { withTransaction, type Db } from '../db/database.js';
import type { LedgerRepository } from '../ledger/ledger-repository.js';
import { emitOutbox } from '../orders/events.js';
import type { Clock } from '../platform/clock.js';
import { LEVEL_LIMITS, type KycLevel } from '../platform/limits.js';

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
  readonly createdAt: string;
  readonly settledAt: string | null;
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
  created_at: string;
  settled_at: string | null;
}

const CARD_LIMITS: Partial<
  Record<KycLevel, { txnMinor: number; monthMinor: number }>
> = {
  L2: { txnMinor: 30_000, monthMinor: 100_000 },
  L3: { txnMinor: 100_000, monthMinor: 500_000 },
};

const BLOCKED_CATEGORIES = new Set(['GAMBLING', 'CRYPTO', 'ADULT']);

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
    createdAt: row.created_at,
    settledAt: row.settled_at,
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
  ) {}

  issueCard(sellerId: string, currency: CurrencyCode): CardRecord {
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
        "SELECT id FROM cards WHERE seller_id = ? AND currency = ? AND status IN ('ACTIVE','FROZEN')",
      )
      .get(sellerId, currency);
    if (existing !== undefined) {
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
      const decline = (reason: string): CardAuthorizationRecord => {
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
            cardId,
            card.seller_id,
            amount.minor,
            card.currency,
            input.merchantCategory,
            reason,
            now.toISOString(),
          );
        return this.getAuthorization(id);
      };

      if (card.status !== 'ACTIVE') return decline('card_not_active');
      if (BLOCKED_CATEGORIES.has(input.merchantCategory.toUpperCase())) {
        return decline('blocked_category');
      }
      if (amount.minor > card.limit_txn_minor) {
        return decline('limit_per_transaction');
      }
      const month = this.clock.now().toISOString().slice(0, 7);
      const spent = this.db
        .prepare(
          `SELECT COALESCE(SUM(settled_minor), 0) AS total
             FROM card_authorizations
            WHERE card_id = ? AND status = 'SETTLED' AND created_at LIKE ?`,
        )
        .get(cardId, `${month}%`) as { total: number };
      if (spent.total + amount.minor > card.limit_month_minor) {
        return decline('limit_monthly');
      }
      const available = this.ledger.getBalance(
        'LA-202',
        card.seller_id,
        card.currency,
      );
      if (amount.compare(available) > 0) return decline('insufficient_funds');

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
  secretSession(cardId: string): {
    cardId: string;
    widgetUrl: string;
    expiresAt: string;
  } {    const card = this.requireCard(cardId);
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
