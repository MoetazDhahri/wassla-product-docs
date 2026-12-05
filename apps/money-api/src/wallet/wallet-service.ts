import { randomUUID } from 'node:crypto';
import {
  InsufficientFundsError,
  Money,
  NotFoundError,
  PLANNING_RATE_EUR_TND,
  ValidationError,
  accountDefinition,
  conversionPostings,
  convert,
  suspenseCreditPosting,
  suspenseReturnPosting,
  tndToEur,
  topUpPosting,
  topUpSuspensePosting,
  type AccountCode,
  type CurrencyCode,
} from '@wassla/domain';
import { withTransaction, type Db } from '../db/database.js';
import type { LedgerRepository } from '../ledger/ledger-repository.js';
import { emitOutbox } from '../orders/events.js';
import type { OrderService, PayoutRecord } from '../orders/order-service.js';
import { type Clock, DURATION } from '../platform/clock.js';

export type KycLevel = 'L0' | 'L1' | 'L2' | 'L3';

export interface SellerSettings {
  readonly sellerId: string;
  readonly kycLevel: KycLevel;
  readonly receiveCurrency: 'EUR' | 'TND';
  readonly autoPayoutEnabled: boolean;
  readonly autoPayoutThresholdMinor: number;
  readonly autoPayoutCurrency: 'EUR' | 'TND';
  readonly reserveBps: number;
  readonly lastAutoPayoutAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface SettingsView {
  readonly settings: SellerSettings;
  readonly capMinorEur: number;
  readonly projectedMinorEur: number;
  readonly remainingMinorEur: number;
}

export interface FxQuote {
  readonly id: string;
  readonly sellerId: string;
  readonly fromCurrency: 'EUR' | 'TND';
  readonly toCurrency: 'EUR' | 'TND';
  readonly rateMicro: number;
  readonly amountMinor: number;
  readonly convertedMinor: number;
  readonly status: 'ACTIVE' | 'USED' | 'EXPIRED';
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly usedAt: string | null;
}

export interface TopUpRecord {
  readonly id: string;
  readonly sellerId: string;
  readonly amountMinor: number;
  readonly currency: 'EUR' | 'TND';
  readonly reference: string | null;
  readonly status: 'CREDITED' | 'SUSPENSE';
  readonly resolution: 'CREDIT' | 'RETURN' | null;
  readonly createdAt: string;
  readonly resolvedAt: string | null;
}

interface SettingsRow {
  seller_id: string;
  kyc_level: KycLevel;
  receive_currency: 'EUR' | 'TND';
  auto_payout_enabled: number;
  auto_payout_threshold_minor: number;
  auto_payout_currency: 'EUR' | 'TND';
  reserve_bps: number;
  last_auto_payout_at: string | null;
  created_at: string;
  updated_at: string;
}

interface QuoteRow {
  id: string;
  seller_id: string;
  from_currency: 'EUR' | 'TND';
  to_currency: 'EUR' | 'TND';
  rate_micro: number;
  amount_minor: number;
  converted_minor: number;
  status: 'ACTIVE' | 'USED' | 'EXPIRED';
  created_at: string;
  expires_at: string;
  used_at: string | null;
}

interface TopUpRow {
  id: string;
  seller_id: string;
  amount_minor: number;
  currency: 'EUR' | 'TND';
  reference: string | null;
  status: 'CREDITED' | 'SUSPENSE';
  resolution: 'CREDIT' | 'RETURN' | null;
  created_at: string;
  resolved_at: string | null;
}

/** BR-WAL-05 caps, in EUR cents. */
const LEVEL_CAP_MINOR_EUR: Record<KycLevel, number> = {
  L0: 0,
  L1: 100_000,
  L2: 500_000,
  L3: 2_500_000,
};

const BALANCE_CODES = new Set(['LA-201', 'LA-202', 'LA-203']);
const QUOTE_TTL_MS = 30_000;

export interface UpdateSettingsInput {
  readonly kycLevel?: KycLevel;
  readonly receiveCurrency?: 'EUR' | 'TND';
  readonly autoPayoutEnabled?: boolean;
  readonly autoPayoutThresholdMinor?: number;
  readonly autoPayoutCurrency?: 'EUR' | 'TND';
  readonly reserveBps?: number;
}

/**
 * S-08 wallet: top-up, balance cap, FX quote/execute and auto-payout.
 * Balances are always the ledger view, never a stored number.
 */
export class WalletService {
  constructor(
    private readonly db: Db,
    private readonly ledger: LedgerRepository,
    private readonly clock: Clock,
    private readonly orders: OrderService,
  ) {}

  getSettings(sellerId: string): SettingsView {
    const settings = this.ensureSettings(sellerId);
    const capMinorEur = LEVEL_CAP_MINOR_EUR[settings.kycLevel];
    const projectedMinorEur = this.projectedBalanceMinor(sellerId);
    return {
      settings,
      capMinorEur,
      projectedMinorEur,
      remainingMinorEur: Math.max(0, capMinorEur - projectedMinorEur),
    };
  }

  walletView(sellerId: string): Record<string, unknown> {
    const wallet = this.orders.wallet(sellerId);
    const view = this.getSettings(sellerId);
    return {
      sellerId,
      currencies: wallet.currencies,
      capMinorEur: view.capMinorEur,
      projectedMinorEur: view.projectedMinorEur,
      remainingMinorEur: view.remainingMinorEur,
    };
  }

  updateSettings(
    sellerId: string,
    input: UpdateSettingsInput,
  ): SettingsView {
    const current = this.ensureSettings(sellerId);
    const next = {
      kycLevel: input.kycLevel ?? current.kycLevel,
      receiveCurrency: input.receiveCurrency ?? current.receiveCurrency,
      autoPayoutEnabled:
        input.autoPayoutEnabled ?? current.autoPayoutEnabled,
      autoPayoutThresholdMinor:
        input.autoPayoutThresholdMinor ??
        current.autoPayoutThresholdMinor,
      autoPayoutCurrency:
        input.autoPayoutCurrency ?? current.autoPayoutCurrency,
      reserveBps: input.reserveBps ?? current.reserveBps,
    };
    if (
      input.autoPayoutThresholdMinor !== undefined &&
      (!Number.isSafeInteger(input.autoPayoutThresholdMinor) ||
        input.autoPayoutThresholdMinor < 0)
    ) {
      throw new ValidationError(
        'autoPayoutThresholdMinor must be a non-negative integer',
      );
    }
    if (
      !Number.isSafeInteger(next.reserveBps) ||
      next.reserveBps < 0 ||
      next.reserveBps > 10_000
    ) {
      throw new ValidationError('reserveBps must be an integer from 0 to 10000');
    }
    const now = this.clock.now().toISOString();
    this.db
      .prepare(
        `UPDATE seller_settings
            SET kyc_level = ?, receive_currency = ?, auto_payout_enabled = ?,
                auto_payout_threshold_minor = ?, auto_payout_currency = ?,
                reserve_bps = ?, updated_at = ?
          WHERE seller_id = ?`,
      )
      .run(
        next.kycLevel,
        next.receiveCurrency,
        next.autoPayoutEnabled ? 1 : 0,
        next.autoPayoutThresholdMinor,
        next.autoPayoutCurrency,
        next.reserveBps,
        now,
        sellerId,
      );
    return this.getSettings(sellerId);
  }

  /** Demo/sandbox KYC level switch. Production owns this in P2's `kyc` module. */
  setKycLevel(sellerId: string, level: KycLevel): SettingsView {
    return this.updateSettings(sellerId, { kycLevel: level });
  }

  /**
   * P1-040: credit an identified bank transfer from the seller's own account.
   * L2+ only, own name only, and the projected balance must stay under the cap.
   */
  topUp(
    sellerId: string,
    input: { amountMinor: number; ownName: boolean; reference?: string },
  ): {
    topUpId: string;
    status: 'CREDITED' | 'SUSPENSE';
    settings: SettingsView;
    wallet: unknown;
  } {
    const settings = this.ensureSettings(sellerId);
    if (settings.kycLevel !== 'L2' && settings.kycLevel !== 'L3') {
      throw new ValidationError(
        'a top-up requires KYC level L2 or higher. Verify more to reach L2.',
      );
    }
    const amount = Money.of(input.amountMinor, 'EUR');
    if (amount.minor < 100) {
      throw new ValidationError('the minimum top-up is €1.00');
    }

    if (!input.ownName) {
      return withTransaction(this.db, () => {
        const now = this.clock.now();
        const topUpId = `topup_${randomUUID()}`;
        this.db
          .prepare(
            `INSERT INTO topups
               (id, seller_id, amount_minor, currency, reference, status, created_at)
             VALUES (?, ?, ?, 'EUR', ?, 'SUSPENSE', ?)`,
          )
          .run(
            topUpId,
            sellerId,
            amount.minor,
            input.reference ?? null,
            now.toISOString(),
          );
        this.ledger.post(
          topUpSuspensePosting({
            topUpId,
            amount,
            effectiveAt: now,
          }),
          now,
        );
        emitOutbox(this.db, {
          eventType: 'wallet.topup.suspense',
          aggregateType: 'WALLET',
          aggregateId: sellerId,
          aggregateVersion: 0,
          payload: { amountMinor: amount.minor, currency: 'EUR', topUpId },
          occurredAt: now,
        });
        return {
          topUpId,
          status: 'SUSPENSE' as const,
          settings: this.getSettings(sellerId),
          wallet: this.orders.wallet(sellerId),
        };
      });
    }

    const cap = LEVEL_CAP_MINOR_EUR[settings.kycLevel];
    const projected = this.projectedBalanceMinor(sellerId) + amount.minor;
    if (projected > cap) {
      this.emitCapBreach(sellerId, 'TOPUP', cap, projected, amount.minor);
      throw new ValidationError(
        `the top-up would exceed the wallet cap of ${cap} cents`,
      );
    }

    return withTransaction(this.db, () => {
      const now = this.clock.now();
      const topUpId = `topup_${randomUUID()}`;
      this.db
        .prepare(
          `INSERT INTO topups
             (id, seller_id, amount_minor, currency, reference, status, created_at)
           VALUES (?, ?, ?, 'EUR', ?, 'CREDITED', ?)`,
        )
        .run(
          topUpId,
          sellerId,
          amount.minor,
          input.reference ?? null,
          now.toISOString(),
        );
      this.ledger.post(
        topUpPosting({
          topUpId,
          sellerId,
          amount,
          effectiveAt: now,
        }),
        now,
      );
      emitOutbox(this.db, {
        eventType: 'wallet.topup.settled',
        aggregateType: 'WALLET',
        aggregateId: sellerId,
        aggregateVersion: 0,
        payload: { amountMinor: amount.minor, currency: 'EUR', topUpId },
        occurredAt: now,
      });
      return {
        topUpId,
        status: 'CREDITED' as const,
        settings: this.getSettings(sellerId),
        wallet: this.orders.wallet(sellerId),
      };
    });
  }

  /** Ops resolves an own-name mismatch: credit the seller or return the money. */
  resolveTopUp(topUpId: string, action: 'CREDIT' | 'RETURN'): TopUpRecord {
    const preview = this.getTopUp(topUpId);
    if (
      action === 'CREDIT' &&
      preview.status === 'SUSPENSE' &&
      preview.resolvedAt === null
    ) {
      const settings = this.ensureSettings(preview.sellerId);
      const cap = LEVEL_CAP_MINOR_EUR[settings.kycLevel];
      const projected =
        this.projectedBalanceMinor(preview.sellerId) + preview.amountMinor;
      if (projected > cap) {
        this.emitCapBreach(
          preview.sellerId,
          'TOPUP_CREDIT',
          cap,
          projected,
          preview.amountMinor,
        );
        throw new ValidationError(
          `crediting this top-up would exceed the wallet cap of ${cap} cents`,
        );
      }
    }
    return withTransaction(this.db, () => {
      const topUp = this.getTopUp(topUpId);
      if (topUp.resolvedAt !== null) return topUp;
      if (topUp.status !== 'SUSPENSE') {
        throw new ValidationError('this top-up is not in suspense');
      }
      const amount = Money.of(topUp.amountMinor, topUp.currency);
      const now = this.clock.now();
      if (action === 'CREDIT') {
        const settings = this.ensureSettings(topUp.sellerId);
        const cap = LEVEL_CAP_MINOR_EUR[settings.kycLevel];
        if (this.projectedBalanceMinor(topUp.sellerId) + amount.minor > cap) {
          throw new ValidationError(
            `crediting this top-up would exceed the wallet cap of ${cap} cents`,
          );
        }
        this.ledger.post(
          suspenseCreditPosting({
            topUpId,
            sellerId: topUp.sellerId,
            amount,
            effectiveAt: now,
          }),
          now,
        );
      } else {
        this.ledger.post(
          suspenseReturnPosting({
            topUpId,
            amount,
            effectiveAt: now,
          }),
          now,
        );
      }
      this.db
        .prepare(
          `UPDATE topups
              SET resolution = ?, resolved_at = ?,
                  status = CASE WHEN ? = 'CREDIT' THEN 'CREDITED' ELSE status END
            WHERE id = ?`,
        )
        .run(action, now.toISOString(), action, topUpId);
      emitOutbox(this.db, {
        eventType: 'wallet.topup.resolved',
        aggregateType: 'WALLET',
        aggregateId: topUp.sellerId,
        aggregateVersion: 0,
        payload: { topUpId, resolution: action, amountMinor: amount.minor },
        occurredAt: now,
      });
      return this.getTopUp(topUpId);
    });
  }

  getTopUp(topUpId: string): TopUpRecord {
    const row = this.db
      .prepare('SELECT * FROM topups WHERE id = ?')
      .get(topUpId) as unknown as TopUpRow | undefined;
    if (row === undefined) throw new NotFoundError(`top-up ${topUpId}`);
    return {
      id: row.id,
      sellerId: row.seller_id,
      amountMinor: row.amount_minor,
      currency: row.currency,
      reference: row.reference,
      status: row.status,
      resolution: row.resolution,
      createdAt: row.created_at,
      resolvedAt: row.resolved_at,
    };
  }

  listSuspenseTopUps(): readonly TopUpRecord[] {
    const rows = this.db
      .prepare(
        "SELECT * FROM topups WHERE status = 'SUSPENSE' AND resolved_at IS NULL ORDER BY created_at",
      )
      .all() as unknown as TopUpRow[];
    return rows.map((row) => this.getTopUp(row.id));
  }

  /** P1-042: a 30-second quote; the rate is the sandbox planning rate. */
  quoteConversion(
    sellerId: string,
    input: { fromCurrency: CurrencyCode; amountMinor: number },
  ): FxQuote {
    if (input.fromCurrency !== 'EUR' && input.fromCurrency !== 'TND') {
      throw new ValidationError('fromCurrency must be EUR or TND');
    }
    const from = Money.of(input.amountMinor, input.fromCurrency);
    if (!from.isPositive()) {
      throw new ValidationError('the conversion amount must be positive');
    }
    const available = this.ledger.getBalance(
      'LA-202',
      sellerId,
      input.fromCurrency,
    );
    if (from.compare(available) > 0) {
      throw new InsufficientFundsError('LA-202');
    }
    const toCurrency: 'EUR' | 'TND' =
      input.fromCurrency === 'EUR' ? 'TND' : 'EUR';
    const converted = convert(from, toCurrency, PLANNING_RATE_EUR_TND);
    const now = this.clock.now();
    const quote: FxQuote = {
      id: `fxq_${randomUUID()}`,
      sellerId,
      fromCurrency: input.fromCurrency,
      toCurrency,
      rateMicro: PLANNING_RATE_EUR_TND,
      amountMinor: from.minor,
      convertedMinor: converted.minor,
      status: 'ACTIVE',
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + QUOTE_TTL_MS).toISOString(),
      usedAt: null,
    };
    this.db
      .prepare(
        `INSERT INTO fx_quotes
           (id, seller_id, from_currency, to_currency, rate_micro,
            amount_minor, converted_minor, status, created_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?)`,
      )
      .run(
        quote.id,
        quote.sellerId,
        quote.fromCurrency,
        quote.toCurrency,
        quote.rateMicro,
        quote.amountMinor,
        quote.convertedMinor,
        quote.createdAt,
        quote.expiresAt,
      );
    return quote;
  }

  executeConversion(
    sellerId: string,
    quoteId: string,
  ): { quote: FxQuote; wallet: unknown } {
    return withTransaction(this.db, () => {
      const quote = this.requireQuote(quoteId);
      if (quote.sellerId !== sellerId) throw new NotFoundError(`quote ${quoteId}`);
      if (quote.status === 'USED') {
        throw new ValidationError('this quote was already used');
      }
      const now = this.clock.now();
      if (
        quote.status === 'EXPIRED' ||
        Date.parse(quote.expiresAt) <= now.getTime()
      ) {
        this.db
          .prepare(
            "UPDATE fx_quotes SET status = 'EXPIRED' WHERE id = ? AND status = 'ACTIVE'",
          )
          .run(quoteId);
        throw new ValidationError('the quote expired; request a new rate');
      }
      const from = Money.of(quote.amountMinor, quote.fromCurrency);
      const to = Money.of(quote.convertedMinor, quote.toCurrency);
      const available = this.ledger.getBalance(
        'LA-202',
        sellerId,
        quote.fromCurrency,
      );
      if (from.compare(available) > 0) {
        throw new InsufficientFundsError('LA-202');
      }

      const legs = conversionPostings({
        quoteId,
        sellerId,
        from,
        to,
        effectiveAt: now,
      });
      this.ledger.post(legs.source, now);
      this.ledger.post(legs.target, now);
      this.db
        .prepare(
          "UPDATE fx_quotes SET status = 'USED', used_at = ? WHERE id = ? AND status = 'ACTIVE'",
        )
        .run(now.toISOString(), quoteId);
      emitOutbox(this.db, {
        eventType: 'wallet.conversion.completed',
        aggregateType: 'WALLET',
        aggregateId: sellerId,
        aggregateVersion: 0,
        payload: {
          quoteId,
          fromCurrency: quote.fromCurrency,
          toCurrency: quote.toCurrency,
          amountMinor: quote.amountMinor,
          convertedMinor: quote.convertedMinor,
          rateMicro: quote.rateMicro,
        },
        occurredAt: now,
      });
      return {
        quote: this.requireQuote(quoteId),
        wallet: this.orders.wallet(sellerId),
      };
    });
  }

  /** P1-043: one automatic payout per day above the chosen threshold. */
  runAutoPayout(
    sellerId: string,
  ): { skipped: string } | { payout: PayoutRecord } {
    const settings = this.ensureSettings(sellerId);
    if (!settings.autoPayoutEnabled) return { skipped: 'disabled' };
    const today = this.clock.now().toISOString().slice(0, 10);
    if (settings.lastAutoPayoutAt?.startsWith(today)) {
      return { skipped: 'already_ran_today' };
    }
    const available = this.ledger.getBalance(
      'LA-202',
      sellerId,
      settings.autoPayoutCurrency,
    );
    const amount = available.minor - settings.autoPayoutThresholdMinor;
    if (settings.autoPayoutCurrency !== 'EUR') {
      return { skipped: 'only_eur_payouts_supported' };
    }
    if (amount < 500) return { skipped: 'below_minimum' };

    const payout = this.orders.requestPayout(sellerId, amount, undefined, {
      skipStepUp: true,
    });
    this.db
      .prepare(
        'UPDATE seller_settings SET last_auto_payout_at = ?, updated_at = ? WHERE seller_id = ?',
      )
      .run(
        this.clock.now().toISOString(),
        this.clock.now().toISOString(),
        sellerId,
      );
    return { payout };
  }

  /** P1-045: wallet history is the seller's ledger line list. */
  history(sellerId: string): readonly Record<string, unknown>[] {
    const statement = this.ledger.statementForSeller(sellerId);
    return statement.lines.map((line) => ({
      type: line.kind,
      postingId: line.postingId,
      direction: line.direction,
      amountMinor: line.amountMinor,
      currency: line.currency,
      orderId: line.orderId,
      effectiveAt: line.effectiveAt,
    }));
  }

  /**
   * P1-045: a month of lines plus opening and closing balances per currency.
   * `month` is `YYYY-MM` in UTC. The line sum must reproduce the closing figure.
   */
  monthlyStatement(sellerId: string, month: string): Record<string, unknown> {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      throw new ValidationError('month must be YYYY-MM');
    }
    const start = new Date(`${month}-01T00:00:00.000Z`);
    const end = new Date(
      Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1),
    );
    const from = start.toISOString();
    const to = end.toISOString();

    const statement = this.ledger.statementForSeller(sellerId);
    const lines = statement.lines.filter(
      (line) => line.effectiveAt >= from && line.effectiveAt < to,
    );
    const opening = this.ledger.balancesForSellerAt(sellerId, from);
    const closing = this.ledger.balancesForSellerAt(sellerId, to);

    const currencies = new Set<string>();
    for (const row of [...opening, ...closing, ...lines]) {
      currencies.add(row.currency);
    }
    const reconcile = [...currencies].sort().map((currency) => {
      const openingMinor = opening
        .filter((row) => row.currency === currency)
        .reduce((total, row) => total + row.balance.minor, 0);
      const closingMinor = closing
        .filter((row) => row.currency === currency)
        .reduce((total, row) => total + row.balance.minor, 0);
      const netMinor = lines
        .filter((line) => line.currency === currency)
        .reduce((total, line) => {
          const normalSide = accountDefinition(line.code as AccountCode)?.normalSide;
          const delta =
            line.direction === normalSide
              ? line.amountMinor
              : -line.amountMinor;
          return total + delta;
        }, 0);
      return {
        currency,
        openingMinor,
        closingMinor,
        netMinor,
        reconciles: openingMinor + netMinor === closingMinor,
      };
    });

    return {
      sellerId,
      month,
      period: { from, to },
      lines: lines.map((line) => ({
        type: line.kind,
        postingId: line.postingId,
        direction: line.direction,
        amountMinor: line.amountMinor,
        currency: line.currency,
        orderId: line.orderId,
        effectiveAt: line.effectiveAt,
      })),
      currencies: reconcile,
    };
  }

  /**
   * P1-049 / BR-WAL-11: once per dormant period, emit a reminder for a wallet
   * that still holds money after 180 days without ledger activity. The event
   * deliberately carries no balance.
   */
  runDormantScan(): { reminded: readonly string[] } {
    const rows = this.db
      .prepare(
        'SELECT seller_id, created_at, dormant_reminded_at FROM seller_settings',
      )
      .all() as Array<{
      seller_id: string;
      created_at: string;
      dormant_reminded_at: string | null;
    }>;
    const now = this.clock.now();
    const cutoff = now.getTime() - DURATION.days(180);
    const reminded: string[] = [];

    for (const row of rows) {
      const statement = this.ledger.statementForSeller(row.seller_id);
      const lastActivity = statement.lines.reduce(
        (latest, line) => Math.max(latest, Date.parse(line.effectiveAt)),
        Date.parse(row.created_at),
      );
      if (lastActivity > cutoff) continue;

      const wallet = this.orders.wallet(row.seller_id);
      const hasBalance = wallet.currencies.some(
        (currency) =>
          Number(currency['held']) +
            Number(currency['available']) +
            Number(currency['pendingOut']) >
          0,
      );
      if (!hasBalance) continue;
      if (
        row.dormant_reminded_at !== null &&
        Date.parse(row.dormant_reminded_at) >= lastActivity
      ) {
        continue;
      }

      emitOutbox(this.db, {
        eventType: 'wallet.dormant.reminder',
        aggregateType: 'WALLET',
        aggregateId: row.seller_id,
        aggregateVersion: 0,
        payload: { sellerId: row.seller_id },
        occurredAt: now,
      });
      this.db
        .prepare(
          `UPDATE seller_settings
              SET dormant_reminded_at = ?, last_wallet_activity_at = ?, updated_at = ?
            WHERE seller_id = ?`,
        )
        .run(
          now.toISOString(),
          new Date(lastActivity).toISOString(),
          now.toISOString(),
          row.seller_id,
        );
      reminded.push(row.seller_id);
    }

    return { reminded };
  }

  private emitCapBreach(
    sellerId: string,
    operation: 'TOPUP' | 'TOPUP_CREDIT',
    capMinor: number,
    projectedMinor: number,
    attemptedMinor: number,
  ): void {
    emitOutbox(this.db, {
      eventType: 'wallet.cap.breach',
      aggregateType: 'WALLET',
      aggregateId: sellerId,
      aggregateVersion: 0,
      payload: {
        sellerId,
        operation,
        capMinor,
        projectedMinor,
        attemptedMinor,
      },
      occurredAt: this.clock.now(),
    });
  }

  private projectedBalanceMinor(sellerId: string): number {    const balances = this.ledger.balancesForSeller(sellerId);
    let total = 0;
    for (const row of balances) {
      if (!BALANCE_CODES.has(row.code)) continue;
      total +=
        row.currency === 'EUR'
          ? row.balance.minor
          : tndToEur(row.balance, PLANNING_RATE_EUR_TND).minor;
    }
    return total;
  }

  private ensureSettings(sellerId: string): SellerSettings {
    const now = this.clock.now().toISOString();
    this.db
      .prepare(
        `INSERT OR IGNORE INTO seller_settings
           (seller_id, kyc_level, receive_currency, auto_payout_enabled,
            auto_payout_threshold_minor, auto_payout_currency, created_at, updated_at)
         VALUES (?, 'L1', 'EUR', 0, 0, 'EUR', ?, ?)`,
      )
      .run(sellerId, now, now);
    const row = this.db
      .prepare('SELECT * FROM seller_settings WHERE seller_id = ?')
      .get(sellerId) as unknown as SettingsRow;
    return {
      sellerId: row.seller_id,
      kycLevel: row.kyc_level,
      receiveCurrency: row.receive_currency,
      autoPayoutEnabled: row.auto_payout_enabled === 1,
      autoPayoutThresholdMinor: row.auto_payout_threshold_minor,
      autoPayoutCurrency: row.auto_payout_currency,
      reserveBps: row.reserve_bps,
      lastAutoPayoutAt: row.last_auto_payout_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private requireQuote(quoteId: string): FxQuote {
    const row = this.db
      .prepare('SELECT * FROM fx_quotes WHERE id = ?')
      .get(quoteId) as unknown as QuoteRow | undefined;
    if (row === undefined) throw new NotFoundError(`quote ${quoteId}`);
    return {
      id: row.id,
      sellerId: row.seller_id,
      fromCurrency: row.from_currency,
      toCurrency: row.to_currency,
      rateMicro: row.rate_micro,
      amountMinor: row.amount_minor,
      convertedMinor: row.converted_minor,
      status: row.status,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
      usedAt: row.used_at,
    };
  }
}
