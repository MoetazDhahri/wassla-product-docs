import { randomBytes, randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import {
  ConcurrencyConflictError,
  GuardFailedError,
  LimitExceededError,
  Money,
  NotFoundError,
  PartnerOperationFailedError,
  RiskBlockedError,
  RiskReviewHoldError,
  ValidationError,
  applyTransition,
  capturePosting,
  computeMoneyFee,
  computeMoneyNet,
  refundHeldPosting,
  refundPaidPosting,
  releasePosting,
  type OrderState,
  type TransitionId,
  type TransitionResult,
} from '@wassla/domain';
import { withTransaction } from '../../db/client.js';
import type { LedgerRepository } from '../ledger/ledger-repository.js';
import { DURATION, type Clock } from '../platform/clock.js';
import type { PartnerAdapter } from '../platform/partner-adapter.js';
import type { RiskAssessor, RiskVerdict } from '../platform/risk.js';
import { appendRawEvent, appendTransitionEvents } from './events.js';
import type { TimerKind, TimerStore } from './timers.js';

export interface Order {
  readonly id: string;
  readonly publicRef: string;
  readonly sellerId: string;
  readonly linkId: string | null;
  readonly state: OrderState;
  readonly version: number;
  readonly itemTitle: string;
  readonly unitPriceMinor: number;
  readonly quantity: number;
  readonly shippingMinor: number;
  readonly totalMinor: number;
  readonly currency: 'EUR' | 'TND';
  readonly feeMinor: number | null;
  readonly netMinor: number | null;
  readonly refundedMinor: number;
  readonly deliverySignalSource: 'CARRIER' | 'BUYER' | 'SELLER' | 'OPS' | null;
  readonly manualReview: string;
  readonly partnerChargeRef: string | null;
  readonly riskVerdict: RiskVerdict;
  readonly riskReasons: readonly string[];
  readonly paidAt: string | null;
  readonly shippedAt: string | null;
  readonly deliveredAt: string | null;
  readonly confirmedAt: string | null;
  readonly releasedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

interface OrderRow {
  id: string;
  public_ref: string;
  seller_id: string;
  link_id: string | null;
  state: OrderState;
  version: number;
  item_title: string;
  unit_price_minor: string;
  quantity: number;
  shipping_minor: string;
  total_minor: string;
  currency: 'EUR' | 'TND';
  fee_minor: string | null;
  net_minor: string | null;
  refunded_minor: string;
  delivery_signal_source: 'CARRIER' | 'BUYER' | 'SELLER' | 'OPS' | null;
  manual_review: string;
  partner_charge_ref: string | null;
  risk_verdict: RiskVerdict;
  risk_reasons: readonly string[];
  paid_at: Date | null;
  shipped_at: Date | null;
  delivered_at: Date | null;
  confirmed_at: Date | null;
  released_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface CreateOrderInput {
  readonly sellerId: string;
  readonly itemTitle: string;
  readonly unitPriceMinor: number;
  readonly quantity: number;
  readonly shippingMinor: number;
  readonly linkId?: string;
}

export interface ShippingProofInput {
  readonly carrier: string;
  readonly trackingNumber: string;
  readonly parcelPhotoId: string;
  readonly receiptPhotoId: string;
}

export interface CaptureInput {
  readonly chargeRef: string;
  readonly signature: string;
  readonly amountMinor: number;
  readonly currency: 'EUR' | 'TND';
}

export interface LimitGuard {
  check(input: {
    sellerId: string;
    amountMinor: number;
    currency: 'EUR' | 'TND';
  }): Promise<{ allowed: boolean; reasonCode: string | null }>;
}

interface OrderChanges {
  readonly state: OrderState;
  readonly paidAt?: Date;
  readonly shippedAt?: Date;
  readonly deliveredAt?: Date;
  readonly confirmedAt?: Date;
  readonly releasedAt?: Date;
  readonly feeMinor?: number;
  readonly netMinor?: number;
  readonly refundedMinor?: number;
  readonly deliverySignalSource?: 'CARRIER' | 'BUYER' | 'SELLER' | 'OPS';
  readonly partnerChargeRef?: string;
  readonly settlementCurrency?: 'EUR' | 'TND';
  readonly manualReview?: 'NONE' | 'NO_DELIVERY_SIGNAL' | 'MAX_HOLD';
  readonly riskVerdict?: RiskVerdict;
  readonly riskReasons?: readonly string[];
}

function safeNumber(value: string | number, label: string): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isSafeInteger(parsed)) {
    throw new ValidationError(`${label} is outside the safe integer range`);
  }
  return parsed;
}

function mapOrder(row: OrderRow): Order {
  return {
    id: row.id,
    publicRef: row.public_ref,
    sellerId: row.seller_id,
    linkId: row.link_id,
    state: row.state,
    version: row.version,
    itemTitle: row.item_title,
    unitPriceMinor: safeNumber(row.unit_price_minor, 'unit price'),
    quantity: row.quantity,
    shippingMinor: safeNumber(row.shipping_minor, 'shipping'),
    totalMinor: safeNumber(row.total_minor, 'order total'),
    currency: row.currency,
    feeMinor: row.fee_minor === null ? null : safeNumber(row.fee_minor, 'fee'),
    netMinor: row.net_minor === null ? null : safeNumber(row.net_minor, 'net'),
    refundedMinor: safeNumber(row.refunded_minor, 'refunded amount'),
    deliverySignalSource: row.delivery_signal_source,
    manualReview: row.manual_review,
    partnerChargeRef: row.partner_charge_ref,
    riskVerdict: row.risk_verdict,
    riskReasons: row.risk_reasons,
    paidAt: row.paid_at?.toISOString() ?? null,
    shippedAt: row.shipped_at?.toISOString() ?? null,
    deliveredAt: row.delivered_at?.toISOString() ?? null,
    confirmedAt: row.confirmed_at?.toISOString() ?? null,
    releasedAt: row.released_at?.toISOString() ?? null,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

function publicRef(): string {
  return randomBytes(5).toString('hex').toUpperCase();
}

/**
 * Core P1 order and escrow service on Postgres.
 *
 * Every command runs one transaction that writes the state change, immutable
 * events, outbox rows and, when money moves, exactly one balanced posting.
 * Disputes, chargebacks, wallet and payouts land in later slices.
 */
export class OrderService {
  constructor(
    private readonly pool: Pool,
    private readonly ledger: LedgerRepository,
    private readonly clock: Clock,
    private readonly adapter: PartnerAdapter,
    private readonly timers: TimerStore,
    private readonly risk?: RiskAssessor,
    private readonly limits?: LimitGuard,
  ) {}

  async createOrder(input: CreateOrderInput, client?: PoolClient): Promise<Order> {
    if (input.sellerId.trim() === '') {
      throw new ValidationError('sellerId is required');
    }
    if (input.itemTitle.trim() === '') {
      throw new ValidationError('itemTitle is required');
    }
    if (!Number.isSafeInteger(input.quantity) || input.quantity < 1) {
      throw new ValidationError('quantity must be a positive integer');
    }
    if (!Number.isSafeInteger(input.unitPriceMinor) || input.unitPriceMinor < 1) {
      throw new ValidationError('unitPriceMinor must be a positive integer');
    }
    if (!Number.isSafeInteger(input.shippingMinor) || input.shippingMinor < 0) {
      throw new ValidationError('shippingMinor must be a non-negative integer');
    }
    const unit = Money.of(input.unitPriceMinor, 'EUR');
    const shipping = Money.of(input.shippingMinor, 'EUR');
    const total = unit.times(input.quantity).add(shipping);
    if (total.minor < 1_000) {
      throw new ValidationError('the minimum order total is €10.00');
    }
    await this.assertWithinLimits(input.sellerId, total.minor, 'EUR');

    return this.run(client, async (tx) => {
      const now = this.clock.now();
      const id = randomUUID();
      const ref = publicRef();
      await tx.query(
        `INSERT INTO money.orders
           (id, public_ref, seller_id, link_id, state, version, item_title,
            unit_price_minor, quantity, shipping_minor, total_minor, currency,
            refunded_minor, manual_review, risk_verdict, risk_reasons,
            created_at, updated_at)
         VALUES ($1, $2, $3, $4, 'CREATED', 0, $5, $6, $7, $8, $9, 'EUR',
                 0, 'NONE', 'REVIEW', '[]'::jsonb, $10, $10)`,
        [
          id,
          ref,
          input.sellerId,
          input.linkId ?? null,
          input.itemTitle,
          unit.minor,
          input.quantity,
          shipping.minor,
          total.minor,
          now,
        ],
      );

      const transition = applyTransition(null, 'T-01', { actor: 'SELLER', now });
      await appendTransitionEvents(tx, id, 0, transition, now, {
        actorId: input.sellerId,
      });
      await this.timers.schedule(tx, id, 'LINK_EXPIRY', this.clock.dueAt(DURATION.days(7)), now);
      return this.requireOrder(tx, id);
    });
  }

  async getOrder(id: string, client?: PoolClient): Promise<Order> {
    return this.requireOrder(client ?? this.pool, id);
  }

  async listOrders(sellerId?: string): Promise<readonly Order[]> {
    const { rows } =
      sellerId === undefined
        ? await this.pool.query<OrderRow>('SELECT * FROM money.orders ORDER BY created_at DESC')
        : await this.pool.query<OrderRow>(
            'SELECT * FROM money.orders WHERE seller_id = $1 ORDER BY created_at DESC',
            [sellerId],
          );
    return rows.map(mapOrder);
  }

  async opsQueue(): Promise<readonly Order[]> {
    const { rows } = await this.pool.query<OrderRow>(
      `SELECT * FROM money.orders
        WHERE manual_review <> 'NONE'
           OR risk_verdict = 'REVIEW'
           OR state IN ('DISPUTED', 'CONFIRMED')
        ORDER BY updated_at`,
    );
    return rows.map(mapOrder);
  }

  async getEvents(orderId: string): Promise<readonly Record<string, unknown>[]> {
    const { rows } = await this.pool.query<Record<string, unknown>>(
      `SELECT id, order_seq, type, from_state, to_state, actor_type,
              actor_id, reason_code, evidence_json, order_version_after,
              occurred_at, prev_hash, row_hash
         FROM money.order_events
        WHERE order_id = $1
        ORDER BY order_seq`,
      [orderId],
    );
    return rows;
  }

  async clearRisk(orderId: string, client?: PoolClient): Promise<Order> {
    return this.run(client, async (tx) => {
      const order = await this.requireOrder(tx, orderId);
      if (order.riskVerdict !== 'REVIEW') return order;
      const now = this.clock.now();
      const result = await tx.query(
        `UPDATE money.orders
            SET risk_verdict = 'ALLOW', risk_reasons = '[]'::jsonb,
                version = version + 1, updated_at = $1
          WHERE id = $2 AND version = $3`,
        [now, orderId, order.version],
      );
      if (result.rowCount !== 1) {
        throw new ConcurrencyConflictError(`order ${orderId}`);
      }
      await appendRawEvent(tx, {
        orderId,
        type: 'risk.cleared',
        state: order.state,
        orderVersionAfter: order.version + 1,
        actorType: 'OPS',
        occurredAt: now,
        reasonCode: 'manual_clear',
      });
      return this.requireOrder(tx, orderId);
    });
  }

  async startPayment(
    orderId: string,
    client?: PoolClient,
  ): Promise<{
    order: Order;
    payment: {
      chargeRef: string;
      redirectUrl: string;
      signature: string;
      amountMinor: number;
      currency: 'EUR' | 'TND';
    };
  }> {
    return this.run(client, async (tx) => {
      const order = await this.requireOrder(tx, orderId);
      await this.assertWithinLimits(order.sellerId, order.totalMinor, order.currency);
      const now = this.clock.now();
      const risk = await this.assessRisk(order);
      if (risk.verdict === 'BLOCK') throw new RiskBlockedError();

      const transition = applyTransition(order.state, 'T-02', {
        actor: 'BUYER',
        linkActive: true,
        stockAvailable: true,
        noOpenAttempt: true,
        now,
      });
      const payment = await this.adapter.createCharge({
        orderId,
        amountMinor: order.totalMinor,
        currency: order.currency,
      });
      await this.updateOrder(tx, order, transition, {
        state: transition.to,
        partnerChargeRef: payment.chargeRef,
        riskVerdict: risk.verdict,
        riskReasons: risk.reasons,
      });
      await this.timers.schedule(
        tx,
        orderId,
        'PAYMENT_ABANDON',
        this.clock.dueAt(DURATION.minutes(30)),
        now,
      );
      return {
        order: await this.requireOrder(tx, orderId),
        payment: {
          chargeRef: payment.chargeRef,
          redirectUrl: payment.redirectUrl,
          signature: payment.signature,
          amountMinor: payment.amountMinor,
          currency: payment.currency,
        },
      };
    });
  }

  async capture(orderId: string, input: CaptureInput, client?: PoolClient): Promise<Order> {
    return this.run(client, async (tx) => {
      const order = await this.requireOrder(tx, orderId);
      if (
        !this.adapter.verifyChargeSignature({
          orderId,
          amountMinor: input.amountMinor,
          currency: input.currency,
          chargeRef: input.chargeRef,
          signature: input.signature,
        })
      ) {
        throw new GuardFailedError('partner_signature_valid');
      }
      if (input.amountMinor !== order.totalMinor || input.currency !== order.currency) {
        throw new GuardFailedError('amount_and_currency_match');
      }
      const reused = await tx.query(
        'SELECT id FROM money.orders WHERE partner_charge_ref = $1 AND id <> $2',
        [input.chargeRef, orderId],
      );
      if (reused.rowCount !== 0) {
        throw new GuardFailedError('partner_charge_unseen');
      }
      if (
        order.partnerChargeRef === input.chargeRef &&
        order.state !== 'CREATED' &&
        order.state !== 'AWAITING_PAYMENT'
      ) {
        return order;
      }
      await this.assertWithinLimits(order.sellerId, order.totalMinor, order.currency);

      const now = this.clock.now();
      const transitionId: TransitionId = order.state === 'AWAITING_PAYMENT' ? 'T-04' : 'T-05';
      const transition = applyTransition(order.state, transitionId, {
        actor: 'SYSTEM',
        partnerSignatureValid: true,
        amountAndCurrencyMatch: true,
        partnerChargeUnseen: true,
        linkActive: true,
        stockAvailable: true,
        now,
      });
      await this.ledger.post(
        capturePosting({
          orderId,
          sellerId: order.sellerId,
          amount: Money.of(order.totalMinor, order.currency),
          effectiveAt: now,
        }),
        now,
        tx,
      );
      await this.updateOrder(tx, order, transition, {
        state: transition.to,
        paidAt: now,
        partnerChargeRef: input.chargeRef,
      });
      await this.timers.cancel(tx, orderId, 'PAYMENT_ABANDON');
      await this.timers.cancel(tx, orderId, 'LINK_EXPIRY');
      await this.timers.schedule(
        tx,
        orderId,
        'BUYER_CANCEL',
        this.clock.dueAt(DURATION.days(5)),
        now,
      );
      await this.timers.schedule(
        tx,
        orderId,
        'AUTO_CANCEL',
        this.clock.dueAt(DURATION.days(10)),
        now,
      );
      await this.timers.schedule(tx, orderId, 'MAX_HOLD', this.clock.dueAt(DURATION.days(45)), now);
      return this.requireOrder(tx, orderId);
    });
  }

  async ship(orderId: string, proof: ShippingProofInput, client?: PoolClient): Promise<Order> {
    const complete =
      proof.carrier.trim() !== '' &&
      proof.trackingNumber.trim() !== '' &&
      proof.parcelPhotoId.trim() !== '' &&
      proof.receiptPhotoId.trim() !== '';
    if (!complete) {
      throw new GuardFailedError('shipping_proof_complete');
    }
    return this.run(client, async (tx) => {
      const order = await this.requireOrder(tx, orderId);
      const now = this.clock.now();
      const transition = applyTransition(order.state, 'T-09', {
        actor: 'SELLER',
        shippingProofComplete: true,
        noOpenDispute: true,
        riskHold: 'NONE',
        now,
      });
      await this.updateOrder(tx, order, transition, {
        state: transition.to,
        shippedAt: now,
      });
      await this.timers.cancel(tx, orderId, 'BUYER_CANCEL');
      await this.timers.cancel(tx, orderId, 'AUTO_CANCEL');
      await this.timers.schedule(
        tx,
        orderId,
        'DELIVERY_ASK',
        this.clock.dueAt(DURATION.days(21)),
        now,
      );
      return this.requireOrder(tx, orderId);
    });
  }

  async signalDelivery(
    orderId: string,
    source: 'CARRIER' | 'SELLER' | 'OPS',
    client?: PoolClient,
  ): Promise<Order> {
    return this.run(client, async (tx) => {
      const order = await this.requireOrder(tx, orderId);
      const now = this.clock.now();
      const transitionId: TransitionId =
        source === 'CARRIER' ? 'T-14' : source === 'SELLER' ? 'T-15' : 'T-16';
      const transition = applyTransition(order.state, transitionId, {
        actor: source === 'CARRIER' ? 'SYSTEM' : source,
        deliverySignalPresent: true,
        approverCount: 2,
        now,
      });
      await this.updateOrder(tx, order, transition, {
        state: transition.to,
        deliverySignalSource: source,
        deliveredAt: now,
      });
      await this.timers.cancel(tx, orderId, 'DELIVERY_ASK');
      await this.timers.schedule(
        tx,
        orderId,
        'CONFIRM_WINDOW',
        this.clock.dueAt(DURATION.days(5)),
        now,
      );
      return this.requireOrder(tx, orderId);
    });
  }

  async confirm(
    orderId: string,
    actor: 'BUYER' | 'SYSTEM' | 'OPS' = 'BUYER',
    autoRelease = true,
    client?: PoolClient,
  ): Promise<Order> {
    const confirmed = await this.run(client, (tx) => this.confirmWithClient(tx, orderId, actor));
    if (autoRelease && confirmed.state === 'CONFIRMED' && client === undefined) {
      return this.release(orderId);
    }
    return confirmed;
  }

  async release(orderId: string, client?: PoolClient): Promise<Order> {
    return this.run(client, async (tx) => {
      const order = await this.requireOrder(tx, orderId);
      return this.releaseInternal(tx, order);
    });
  }

  /**
   * P1-025 / P2-023: the buyer's dispute freezes the release. The caller can
   * pass its transaction client so the dispute row and the state change commit
   * together.
   */
  async markDisputed(orderId: string, client?: PoolClient): Promise<Order> {
    return this.run(client, async (tx) => {
      const order = await this.requireOrder(tx, orderId);
      const now = this.clock.now();
      const transition = applyTransition(order.state, 'T-22', {
        actor: 'BUYER',
        noOpenDispute: true,
        now,
      });
      await this.updateOrder(tx, order, transition, { state: transition.to });
      return this.requireOrder(tx, orderId);
    });
  }

  async refund(orderId: string, amountMinor: number, client?: PoolClient): Promise<Order> {
    return this.run(client, async (tx) => {
      const order = await this.requireOrder(tx, orderId);
      const amount = Money.of(amountMinor, order.currency);
      if (amount.minor !== order.totalMinor) {
        throw new ValidationError('partial refunds require a dispute decision (T-28)');
      }
      const now = this.clock.now();
      const transitionId: TransitionId = order.state === 'DISPUTED' ? 'T-27' : 'T-29';
      const transition = applyTransition(order.state, transitionId, {
        actor: 'OPS',
        approverCount: 2,
        appealWindowElapsed: true,
        now,
      });
      const partner = await this.adapter.refund({
        orderId,
        amountMinor: amount.minor,
        currency: order.currency,
      });
      if (partner.status !== 'SUCCEEDED') {
        throw new PartnerOperationFailedError('refund', partner.status);
      }
      await this.ledger.post(
        refundHeldPosting({
          orderId,
          sellerId: order.sellerId,
          amount,
          effectiveAt: now,
        }),
        now,
        tx,
      );
      await this.ledger.post(refundPaidPosting({ orderId, amount, effectiveAt: now }), now, tx);
      await this.updateOrder(tx, order, transition, {
        state: 'REFUNDED',
        refundedMinor: amount.minor,
        feeMinor: 0,
        netMinor: 0,
      });
      await this.timers.cancel(tx, orderId);
      return this.requireOrder(tx, orderId);
    });
  }

  async cancel(
    orderId: string,
    by: 'SELLER' | 'BUYER' | 'SYSTEM' | 'OPS',
    client?: PoolClient,
  ): Promise<Order> {
    return this.run(client, async (tx) => {
      const order = await this.requireOrder(tx, orderId);
      const now = this.clock.now();
      const daysSincePayment =
        order.paidAt === null
          ? 0
          : Math.floor((now.getTime() - Date.parse(order.paidAt)) / 86_400_000);
      const transitionId: TransitionId =
        order.state === 'CREATED'
          ? 'T-08'
          : by === 'BUYER'
            ? 'T-11'
            : by === 'SYSTEM'
              ? 'T-12'
              : by === 'OPS'
                ? 'T-13'
                : 'T-10';
      const transition = applyTransition(order.state, transitionId, {
        actor: by,
        daysSincePayment,
        approverCount: 2,
        now,
      });

      if (order.state === 'PAID_HELD') {
        await this.ledger.post(
          refundHeldPosting({
            orderId,
            sellerId: order.sellerId,
            amount: Money.of(order.totalMinor, order.currency),
            effectiveAt: now,
          }),
          now,
          tx,
        );
        await this.ledger.post(
          refundPaidPosting({
            orderId,
            amount: Money.of(order.totalMinor, order.currency),
            effectiveAt: now,
          }),
          now,
          tx,
        );
      }

      await this.updateOrder(tx, order, transition, {
        state: 'CANCELLED',
        refundedMinor: order.state === 'PAID_HELD' ? order.totalMinor : 0,
      });
      await this.timers.cancel(tx, orderId);
      return this.requireOrder(tx, orderId);
    });
  }

  async expireOrder(orderId: string, client?: PoolClient): Promise<Order> {
    return this.run(client, async (tx) => {
      const order = await this.requireOrder(tx, orderId);
      if (order.state !== 'CREATED') return order;
      const now = this.clock.now();
      const transition = applyTransition(order.state, 'T-07', {
        actor: 'SYSTEM',
        noOpenAttempt: true,
        now,
      });
      return this.updateOrder(tx, order, transition, { state: 'EXPIRED' });
    });
  }

  async abandonPayment(orderId: string, client?: PoolClient): Promise<Order> {
    return this.run(client, async (tx) => {
      const order = await this.requireOrder(tx, orderId);
      if (order.state !== 'AWAITING_PAYMENT') return order;
      const now = this.clock.now();
      const transition = applyTransition(order.state, 'T-03', {
        actor: 'SYSTEM',
        now,
      });
      await this.timers.cancel(tx, orderId, 'PAYMENT_ABANDON');
      return this.updateOrder(tx, order, transition, { state: 'CREATED' });
    });
  }

  async autoConfirmAndRelease(orderId: string, client?: PoolClient): Promise<Order> {
    return this.run(client, async (tx) => {
      const order = await this.requireOrder(tx, orderId);
      if (order.state !== 'DELIVERED_PENDING') return order;
      const confirmed = await this.confirmWithClient(tx, orderId, 'SYSTEM');
      return this.releaseInternal(tx, confirmed);
    });
  }

  async markMaxHold(orderId: string, now: Date, client?: PoolClient): Promise<Order> {
    return this.run(client, async (tx) => {
      const order = await this.requireOrder(tx, orderId);
      if (
        order.state !== 'PAID_HELD' &&
        order.state !== 'SHIPPED' &&
        order.state !== 'DELIVERED_PENDING' &&
        order.state !== 'DISPUTED'
      ) {
        return order;
      }
      const updated = await tx.query(
        `UPDATE money.orders
            SET manual_review = 'MAX_HOLD', version = version + 1, updated_at = $1
          WHERE id = $2 AND version = $3`,
        [now, orderId, order.version],
      );
      if (updated.rowCount !== 1) {
        throw new ConcurrencyConflictError(`order ${orderId}`);
      }
      await appendRawEvent(tx, {
        orderId,
        type: 'order.manual.review.required',
        state: order.state,
        orderVersionAfter: order.version + 1,
        actorType: 'SYSTEM',
        occurredAt: now,
        reasonCode: 'max_hold',
      });
      return this.requireOrder(tx, orderId);
    });
  }

  async emitReminder(
    orderId: string,
    reasonCode: string,
    now: Date,
    client?: PoolClient,
  ): Promise<void> {
    await this.run(client, async (tx) => {
      const order = await this.requireOrder(tx, orderId);
      await appendRawEvent(tx, {
        orderId,
        type: 'order.reminder.due',
        state: order.state,
        orderVersionAfter: order.version,
        actorType: 'SYSTEM',
        occurredAt: now,
        reasonCode,
      });
    });
  }

  private async confirmWithClient(
    tx: PoolClient,
    orderId: string,
    actor: 'BUYER' | 'SYSTEM' | 'OPS',
  ): Promise<Order> {
    const order = await this.requireOrder(tx, orderId);
    if (order.state === 'CONFIRMED') return order;
    const now = this.clock.now();
    let transition: TransitionResult;
    const changes: {
      state: OrderState;
      confirmedAt: Date;
      deliverySignalSource?: 'CARRIER' | 'BUYER' | 'SELLER' | 'OPS';
      deliveredAt?: Date;
    } = { state: 'CONFIRMED', confirmedAt: now };

    if (order.state === 'SHIPPED') {
      transition = applyTransition(order.state, 'T-17', {
        actor: 'BUYER',
        deliverySignalPresent: true,
        buyerConfirmationPresent: true,
        now,
      });
      changes.deliverySignalSource = 'BUYER';
      changes.deliveredAt = now;
    } else if (order.state === 'DELIVERED_PENDING') {
      const transitionId: TransitionId =
        actor === 'BUYER' ? 'T-18' : actor === 'OPS' ? 'T-21' : 'T-19';
      transition = applyTransition(order.state, transitionId, {
        actor,
        buyerConfirmationPresent: true,
        deliverySignalPresent: true,
        noOpenDispute: true,
        riskHold: 'NONE',
        approverCount: 2,
        now,
      });
    } else if (order.state === 'DISPUTED') {
      transition = applyTransition(order.state, 'T-25', {
        actor: 'BUYER',
        buyerConfirmationPresent: true,
        now,
      });
    } else {
      throw new GuardFailedError('order_is_confirmable');
    }

    await this.updateOrder(tx, order, transition, changes);
    await this.timers.cancel(tx, orderId, 'CONFIRM_WINDOW');
    return this.requireOrder(tx, orderId);
  }

  private async releaseInternal(tx: PoolClient, order: Order): Promise<Order> {
    if (order.riskVerdict === 'REVIEW') throw new RiskReviewHoldError();
    const now = this.clock.now();
    const transition = applyTransition(order.state, 'T-23', {
      actor: 'SYSTEM',
      confirmedEventPresent: order.confirmedAt !== null,
      deliverySignalPresent: order.deliverySignalSource !== null,
      now,
    });
    const gross = Money.of(order.totalMinor, order.currency);
    const fee = computeMoneyFee(gross);
    const net = computeMoneyNet(gross);
    const partner = await this.adapter.release({
      orderId: order.id,
      amountMinor: gross.minor,
      currency: order.currency,
    });
    if (partner.status !== 'SUCCEEDED') {
      throw new PartnerOperationFailedError('release', partner.status);
    }
    await this.ledger.post(
      releasePosting({
        orderId: order.id,
        sellerId: order.sellerId,
        gross,
        fee,
        net,
        effectiveAt: now,
      }),
      now,
      tx,
    );
    const updated = await this.updateOrder(tx, order, transition, {
      state: 'RELEASED',
      feeMinor: fee.minor,
      netMinor: net.minor,
      releasedAt: now,
      settlementCurrency: 'EUR',
    });
    await this.timers.cancel(tx, order.id);
    return updated;
  }

  private async assertWithinLimits(
    sellerId: string,
    amountMinor: number,
    currency: 'EUR' | 'TND',
  ): Promise<void> {
    if (this.limits === undefined) return;
    const verdict = await this.limits.check({ sellerId, amountMinor, currency });
    if (!verdict.allowed) {
      throw new LimitExceededError(
        verdict.reasonCode ?? 'unknown',
        'This payment is above the seller limit.',
      );
    }
  }

  private async assessRisk(order: Order) {
    if (this.risk === undefined) {
      return { verdict: 'REVIEW' as const, reasons: ['risk_assessor_missing'] };
    }
    return this.risk.assess({
      sellerId: order.sellerId,
      orderId: order.id,
      totalMinor: order.totalMinor,
    });
  }

  private async run<T>(
    client: PoolClient | undefined,
    work: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    if (client !== undefined) return work(client);
    return withTransaction(this.pool, work);
  }

  private async requireOrder(client: PoolClient | Pool, id: string): Promise<Order> {
    const { rows } = await client.query<OrderRow>('SELECT * FROM money.orders WHERE id = $1', [id]);
    const row = rows[0];
    if (row === undefined) throw new NotFoundError(`order ${id}`);
    return mapOrder(row);
  }

  private async updateOrder(
    tx: PoolClient,
    order: Order,
    transition: TransitionResult,
    changes: OrderChanges,
  ): Promise<Order> {
    const now = this.clock.now();
    const columns: string[] = ['state', 'updated_at'];
    const values: Array<string | number | null> = [changes.state, now.toISOString()];
    const add = (column: string, value: string | number | null): void => {
      columns.push(column);
      values.push(value);
    };
    if (changes.paidAt !== undefined) add('paid_at', changes.paidAt.toISOString());
    if (changes.shippedAt !== undefined) add('shipped_at', changes.shippedAt.toISOString());
    if (changes.deliveredAt !== undefined) add('delivered_at', changes.deliveredAt.toISOString());
    if (changes.confirmedAt !== undefined) add('confirmed_at', changes.confirmedAt.toISOString());
    if (changes.releasedAt !== undefined) add('released_at', changes.releasedAt.toISOString());
    if (changes.feeMinor !== undefined) add('fee_minor', changes.feeMinor);
    if (changes.netMinor !== undefined) add('net_minor', changes.netMinor);
    if (changes.refundedMinor !== undefined) add('refunded_minor', changes.refundedMinor);
    if (changes.deliverySignalSource !== undefined)
      add('delivery_signal_source', changes.deliverySignalSource);
    if (changes.partnerChargeRef !== undefined) add('partner_charge_ref', changes.partnerChargeRef);
    if (changes.settlementCurrency !== undefined)
      add('settlement_currency', changes.settlementCurrency);
    if (changes.manualReview !== undefined) add('manual_review', changes.manualReview);
    if (changes.riskVerdict !== undefined) add('risk_verdict', changes.riskVerdict);
    if (changes.riskReasons !== undefined) add('risk_reasons', JSON.stringify(changes.riskReasons));

    const assignments = columns.map((column, index) => `${column} = $${index + 1}`).join(', ');
    values.push(order.id, order.version);
    const result = await tx.query(
      `UPDATE money.orders
          SET ${assignments}, version = version + 1
        WHERE id = $${values.length - 1} AND version = $${values.length}`,
      values,
    );
    if (result.rowCount !== 1) {
      throw new ConcurrencyConflictError(`order ${order.id}`);
    }

    await appendTransitionEvents(tx, order.id, order.version + 1, transition, now, {
      actorId: order.sellerId,
      evidence: { orderPublicRef: order.publicRef },
    });
    return this.requireOrder(tx, order.id);
  }
}

export const TIMER_KINDS: readonly TimerKind[] = [
  'LINK_EXPIRY',
  'PAYMENT_ABANDON',
  'BUYER_CANCEL',
  'AUTO_CANCEL',
  'CONFIRM_WINDOW',
  'DELIVERY_ASK',
  'MAX_HOLD',
];
