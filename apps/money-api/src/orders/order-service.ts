import { randomBytes, randomUUID } from 'node:crypto';
import {
  ChargebackHoldError,
  ChargebackReceivableError,
  ConcurrencyConflictError,
  GuardFailedError,
  HeldFundsNotWithdrawableError,
  InsufficientFundsError,
  LimitExceededError,
  Money,
  NotFoundError,
  PartnerOperationFailedError,
  ReconciliationFreezeError,
  RiskBlockedError,
  RiskReviewHoldError,
  ShippingProofMissingError,
  ValidationError,
  WebhookTimestampError,
  applyTransition,
  capturePosting,
  chargebackFreezePosting,
  chargebackLostPosting,
  chargebackWonPosting,
  computeFee,
  computeNet,
  feeSweepPosting,
  partialRefundPosting,
  payoutFailedPosting,
  payoutPaidPosting,
  payoutRequestPosting,
  receivableRecoveryPosting,
  refundHeldPosting,
  refundPaidPosting,
  releasePosting,
  reserveReleasePosting,
  type OrderState,
  type TransitionId,
  type TransitionResult,
} from '@wassla/domain';
import { withTransaction, type Db } from '../db/database.js';
import type { LedgerRepository } from '../ledger/ledger-repository.js';
import { DAY_MS, DURATION, type Clock } from '../platform/clock.js';
import { APP_CONFIG } from '../platform/config.js';
import type { LimitChecker } from '../platform/limits.js';
import type { PartnerAdapter } from '../platform/partner-adapter.js';
import type { RiskAssessor } from '../platform/risk.js';
import type { StepUpVerifier } from '../platform/step-up.js';
import { appendRawEvent, appendTransitionEvents, emitOutbox } from './events.js';
import type { TimerStore } from './timers.js';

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
  readonly deliverySignalSource:
    | 'CARRIER'
    | 'BUYER'
    | 'SELLER'
    | 'OPS'
    | null;
  readonly manualReview: string;
  readonly partnerChargeRef: string | null;
  readonly partnerChargeTimestamp: string | null;
  readonly chargebackStatus: 'NONE' | 'OPEN' | 'WON' | 'LOST';
  readonly riskVerdict: 'ALLOW' | 'REVIEW' | 'BLOCK';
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
  unit_price_minor: number;
  quantity: number;
  shipping_minor: number;
  total_minor: number;
  currency: 'EUR' | 'TND';
  fee_minor: number | null;
  net_minor: number | null;
  refunded_minor: number;
  delivery_signal_source: 'CARRIER' | 'BUYER' | 'SELLER' | 'OPS' | null;
  manual_review: string;
  partner_charge_ref: string | null;
  partner_charge_timestamp: string | null;
  chargeback_status: 'NONE' | 'OPEN' | 'WON' | 'LOST';
  risk_verdict: 'ALLOW' | 'REVIEW' | 'BLOCK';
  paid_at: string | null;
  shipped_at: string | null;
  delivered_at: string | null;
  confirmed_at: string | null;
  released_at: string | null;
  created_at: string;
  updated_at: string;
}

interface DisputeRow {
  id: string;
  order_id: string;
  reason: DisputeReason;
  status: 'OPENED' | 'DECIDED';
  outcome: DisputeOutcome | null;
  refund_amount_minor: number | null;
  opened_at: string;
  decided_at: string | null;
}

interface ChargebackRow {
  id: string;
  order_id: string;
  seller_id: string;
  partner_case_ref: string;
  amount_minor: number;
  currency: 'EUR' | 'TND';
  frozen_minor: number;
  shortfall_minor: number;
  status: 'OPEN' | 'WON' | 'LOST';
  opened_at: string;
  resolved_at: string | null;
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

export interface PayoutRecord {
  readonly id: string;
  readonly sellerId: string;
  readonly amountMinor: number;
  readonly currency: 'EUR' | 'TND';
  readonly status: 'REQUESTED' | 'PAID' | 'FAILED';
  readonly createdAt: string;
  readonly updatedAt: string;
}

export type DisputeReason =
  | 'NOT_RECEIVED'
  | 'NOT_AS_DESCRIBED'
  | 'BROKEN'
  | 'CHANGED_MIND'
  | 'OTHER';

export type DisputeOutcome = 'RELEASE' | 'FULL_REFUND' | 'PARTIAL_REFUND';

export interface DisputeRecord {
  readonly id: string;
  readonly orderId: string;
  readonly reason: DisputeReason;
  readonly status: 'OPENED' | 'DECIDED';
  readonly outcome: DisputeOutcome | null;
  readonly refundAmountMinor: number | null;
  readonly openedAt: string;
  readonly decidedAt: string | null;
}

export interface ChargebackRecord {
  readonly id: string;
  readonly orderId: string;
  readonly sellerId: string;
  readonly partnerCaseRef: string;
  readonly amountMinor: number;
  readonly currency: 'EUR' | 'TND';
  readonly frozenMinor: number;
  readonly shortfallMinor: number;
  readonly status: 'OPEN' | 'WON' | 'LOST';
  readonly openedAt: string;
  readonly resolvedAt: string | null;
}

interface OrderChanges {
  readonly state: OrderState;
  readonly paidAt?: string;
  readonly shippedAt?: string;
  readonly deliveredAt?: string;
  readonly confirmedAt?: string;
  readonly releasedAt?: string;
  readonly feeMinor?: number;
  readonly netMinor?: number;
  readonly refundedMinor?: number;
  readonly deliverySignalSource?: 'CARRIER' | 'BUYER' | 'SELLER' | 'OPS';
  readonly partnerChargeRef?: string;
  readonly partnerChargeTimestamp?: string;
  readonly settlementCurrency?: 'EUR' | 'TND';
  readonly manualReview?: 'NONE' | 'NO_DELIVERY_SIGNAL' | 'MAX_HOLD';
  readonly riskVerdict?: 'ALLOW' | 'REVIEW' | 'BLOCK';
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
    unitPriceMinor: row.unit_price_minor,
    quantity: row.quantity,
    shippingMinor: row.shipping_minor,
    totalMinor: row.total_minor,
    currency: row.currency,
    feeMinor: row.fee_minor,
    netMinor: row.net_minor,
    refundedMinor: row.refunded_minor,
    deliverySignalSource: row.delivery_signal_source,
    manualReview: row.manual_review,
    partnerChargeRef: row.partner_charge_ref,
    partnerChargeTimestamp: row.partner_charge_timestamp,
    chargebackStatus: row.chargeback_status,
    riskVerdict: row.risk_verdict,
    paidAt: row.paid_at,
    shippedAt: row.shipped_at,
    deliveredAt: row.delivered_at,
    confirmedAt: row.confirmed_at,
    releasedAt: row.released_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapDispute(row: DisputeRow): DisputeRecord {
  return {
    id: row.id,
    orderId: row.order_id,
    reason: row.reason,
    status: row.status,
    outcome: row.outcome,
    refundAmountMinor: row.refund_amount_minor,
    openedAt: row.opened_at,
    decidedAt: row.decided_at,
  };
}

function mapChargeback(row: ChargebackRow): ChargebackRecord {
  return {
    id: row.id,
    orderId: row.order_id,
    sellerId: row.seller_id,
    partnerCaseRef: row.partner_case_ref,
    amountMinor: row.amount_minor,
    currency: row.currency,
    frozenMinor: row.frozen_minor,
    shortfallMinor: row.shortfall_minor,
    status: row.status,
    openedAt: row.opened_at,
    resolvedAt: row.resolved_at,
  };
}

function publicRef(): string {
  return randomBytes(5).toString('hex').toUpperCase();
}

/**
 * P1 order and escrow service. Every command runs one transaction that writes
 * the state change, the immutable event(s), the outbox row(s) and, when money
 * moves, exactly one balanced posting.
 */
export class OrderService {
  constructor(
    private readonly db: Db,
    private readonly ledger: LedgerRepository,
    private readonly clock: Clock,
    private readonly adapter: PartnerAdapter,
    private readonly timers: TimerStore,
    private readonly stepUp?: StepUpVerifier,
    private readonly limits?: LimitChecker,
    private readonly risk?: RiskAssessor,
  ) {}

  createOrder(input: CreateOrderInput): Order {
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
    if (total.minor < 1000) {
      throw new ValidationError('the minimum order total is €10.00');
    }
    const limit = this.limits?.checkLink(input.sellerId, total.minor);
    if (limit !== undefined && !limit.allowed) {
      throw new LimitExceededError(limit.reason, limit.message);
    }

    return withTransaction(this.db, () => {
      const now = this.clock.now();
      const id = `ord_${randomUUID()}`;
      const ref = publicRef();
      this.db
        .prepare(
          `INSERT INTO orders
             (id, public_ref, seller_id, link_id, state, version, item_title,
              unit_price_minor, quantity, shipping_minor, total_minor, currency,
              refunded_minor, manual_review, risk_verdict, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'CREATED', 0, ?, ?, ?, ?, ?, 'EUR', 0, 'NONE', 'ALLOW', ?, ?)`,
        )
        .run(
          id,
          ref,
          input.sellerId,
          input.linkId ?? null,
          input.itemTitle,
          unit.minor,
          input.quantity,
          shipping.minor,
          total.minor,
          now.toISOString(),
          now.toISOString(),
        );

      const transition = applyTransition(null, 'T-01', {
        actor: 'SELLER',
        now,
      });
      appendTransitionEvents(this.db, id, 0, transition, now, {
        actorId: input.sellerId,
      });
      this.timers.schedule(
        id,
        'LINK_EXPIRY',
        this.clock.dueAt(DURATION.days(7)),
      );
      return this.requireOrder(id);
    });
  }

  getOrder(id: string): Order {
    const row = this.db
      .prepare('SELECT * FROM orders WHERE id = ?')
      .get(id) as OrderRow | undefined;
    if (row === undefined) throw new NotFoundError(`order ${id}`);
    return mapOrder(row);
  }

  findByChargeRef(chargeRef: string): Order | undefined {
    const row = this.db
      .prepare('SELECT * FROM orders WHERE partner_charge_ref = ?')
      .get(chargeRef) as OrderRow | undefined;
    return row === undefined ? undefined : mapOrder(row);
  }

  listOrders(): readonly Order[] {
    const rows = this.db
      .prepare('SELECT * FROM orders ORDER BY created_at DESC')
      .all() as unknown as OrderRow[];
    return rows.map(mapOrder);
  }

  /** P1-024 Ops queue: manual-review flags, disputes and stuck confirmations. */
  opsQueue(): readonly Order[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM orders
          WHERE manual_review <> 'NONE'
             OR risk_verdict = 'REVIEW'
             OR state IN ('DISPUTED','CONFIRMED')
          ORDER BY updated_at`,
      )
      .all() as unknown as OrderRow[];
    return rows.map(mapOrder);
  }

  clearRisk(orderId: string): Order {
    return withTransaction(this.db, () => {
      const order = this.requireOrder(orderId);
      if (order.riskVerdict !== 'REVIEW') return order;
      const now = this.clock.now();
      const result = this.db
        .prepare(
          `UPDATE orders
              SET risk_verdict = 'ALLOW', version = version + 1, updated_at = ?
            WHERE id = ? AND version = ?`,
        )
        .run(now.toISOString(), orderId, order.version);
      if (result.changes !== 1) {
        throw new ConcurrencyConflictError(`order ${orderId}`);
      }
      appendRawEvent(this.db, {
        orderId,
        type: 'risk.cleared',
        state: order.state,
        orderVersionAfter: order.version + 1,
        actorType: 'OPS',
        occurredAt: now,
        reasonCode: 'manual_clear',
      });
      return this.requireOrder(orderId);
    });
  }

  listPayouts(sellerId: string): readonly PayoutRecord[] {    const rows = this.db
      .prepare(
        'SELECT * FROM payouts WHERE seller_id = ? ORDER BY created_at DESC',
      )
      .all(sellerId) as Array<{
      id: string;
      seller_id: string;
      amount_minor: number;
      currency: 'EUR' | 'TND';
      status: 'REQUESTED' | 'PAID' | 'FAILED';
      created_at: string;
      updated_at: string;
    }>;
    return rows.map((row) => ({
      id: row.id,
      sellerId: row.seller_id,
      amountMinor: row.amount_minor,
      currency: row.currency,
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  getEvents(orderId: string): readonly Record<string, unknown>[] {
    return this.db
      .prepare(
        `SELECT seq, id, order_seq, type, from_state, to_state, actor_type,
                actor_id, reason_code, evidence_json, order_version_after,
                occurred_at, prev_hash, row_hash
           FROM order_events
          WHERE order_id = ?
          ORDER BY order_seq`,
      )
      .all(orderId) as unknown as Array<Record<string, unknown>>;
  }

  startPayment(orderId: string): {
    order: Order;
    payment: {
      chargeRef: string;
      redirectUrl: string;
      signature: string;
      amountMinor: number;
      currency: 'EUR' | 'TND';
      timestamp: string;
    };
  } {
    return withTransaction(this.db, () => {
      const order = this.requireOrder(orderId);
      const now = this.clock.now();
      const checkout = this.limits?.checkCheckout(
        order.sellerId,
        order.totalMinor,
      );
      if (checkout !== undefined && !checkout.allowed) {
        throw new LimitExceededError(checkout.reason, checkout.message);
      }
      const risk = this.risk?.assess({
        sellerId: order.sellerId,
        totalMinor: order.totalMinor,
        orderId,
      }) ?? { verdict: 'ALLOW' as const, reasons: [] };
      if (risk.verdict === 'BLOCK') throw new RiskBlockedError();
      const transition = applyTransition(order.state, 'T-02', {
        actor: 'BUYER',
        linkActive: true,
        stockAvailable: true,
        noOpenAttempt: true,
        now,
      });
      const payment = this.adapter.createCharge({
        orderId,
        amountMinor: order.totalMinor,
        currency: order.currency,
      });
      this.updateOrder(order, transition, {
        state: transition.to,
        partnerChargeRef: payment.chargeRef,
        partnerChargeTimestamp: now.toISOString(),
        riskVerdict: risk.verdict,
      });
      this.timers.schedule(
        orderId,
        'PAYMENT_ABANDON',
        this.clock.dueAt(DURATION.minutes(30)),
      );
      return {
        order: this.requireOrder(orderId),
        payment: {
          chargeRef: payment.chargeRef,
          redirectUrl: payment.redirectUrl,
          signature: payment.signature,
          amountMinor: payment.amountMinor,
          currency: payment.currency,
          timestamp: now.toISOString(),
        },
      };
    });
  }

  capture(
    orderId: string,
    input: {
      chargeRef: string;
      signature: string;
      amountMinor: number;
      currency: 'EUR' | 'TND';
      timestamp: string;
    },
  ): Order {
    const preflight = this.requireOrder(orderId);
    if (!this.adapter.verifyChargeSignature(input.chargeRef, input.signature)) {
      this.recordWebhookRejection(orderId, 'signature');
      throw new GuardFailedError('partner_signature_valid');
    }
    const timestamp = Date.parse(input.timestamp);
    if (
      !Number.isFinite(timestamp) ||
      Math.abs(this.clock.now().getTime() - timestamp) >
        APP_CONFIG.webhookToleranceMs
    ) {
      this.recordWebhookRejection(orderId, 'timestamp');
      throw new WebhookTimestampError();
    }
    if (
      input.amountMinor !== preflight.totalMinor ||
      input.currency !== preflight.currency
    ) {
      this.recordWebhookRejection(orderId, 'amount_mismatch');
      throw new GuardFailedError('amount_and_currency_match');
    }

    return withTransaction(this.db, () => {
      const order = this.requireOrder(orderId);
      const reused = this.db
        .prepare(
          'SELECT id FROM orders WHERE partner_charge_ref = ? AND id <> ?',
        )
        .get(input.chargeRef, orderId);
      if (reused !== undefined) {
        throw new GuardFailedError('partner_charge_unseen');
      }
      if (
        order.partnerChargeRef === input.chargeRef &&
        order.state !== 'CREATED' &&
        order.state !== 'AWAITING_PAYMENT'
      ) {
        return order;
      }

      const now = this.clock.now();
      const transitionId: TransitionId =
        order.state === 'AWAITING_PAYMENT' ? 'T-04' : 'T-05';
      const transition = applyTransition(order.state, transitionId, {
        actor: 'SYSTEM',
        partnerSignatureValid: true,
        amountAndCurrencyMatch: true,
        partnerChargeUnseen: true,
        linkActive: true,
        stockAvailable: true,
        now,
      });
      this.ledger.post(
        capturePosting({
          orderId,
          sellerId: order.sellerId,
          amount: Money.of(order.totalMinor, order.currency),
          effectiveAt: now,
        }),
        now,
      );
      this.updateOrder(order, transition, {
        state: transition.to,
        paidAt: now.toISOString(),
        partnerChargeRef: input.chargeRef,
        partnerChargeTimestamp: input.timestamp,
      });
      this.timers.cancel(orderId, 'PAYMENT_ABANDON');
      this.timers.cancel(orderId, 'LINK_EXPIRY');
      this.timers.schedule(
        orderId,
        'BUYER_CANCEL',
        this.clock.dueAt(DURATION.days(5)),
      );
      this.timers.schedule(
        orderId,
        'AUTO_CANCEL',
        this.clock.dueAt(DURATION.days(10)),
      );
      this.timers.schedule(
        orderId,
        'MAX_HOLD',
        this.clock.dueAt(DURATION.days(45)),
      );
      return this.requireOrder(orderId);
    });
  }

  ship(orderId: string, proof: ShippingProofInput): Order {
    const missing: string[] = [];
    if (proof.carrier.trim() === '') missing.push('carrier');
    if (proof.trackingNumber.trim() === '') missing.push('tracking');
    if (proof.parcelPhotoId.trim() === '') missing.push('parcel_photo');
    if (proof.receiptPhotoId.trim() === '') missing.push('receipt_photo');
    if (missing.length > 0) {
      throw new ShippingProofMissingError(missing);
    }
    return withTransaction(this.db, () => {
      const order = this.requireOrder(orderId);
      const now = this.clock.now();
      const transition = applyTransition(order.state, 'T-09', {
        actor: 'SELLER',
        shippingProofComplete: true,
        noOpenDispute: true,
        riskHold: 'NONE',
        now,
      });
      this.updateOrder(order, transition, {
        state: transition.to,
        shippedAt: now.toISOString(),
      });
      this.timers.cancel(orderId, 'BUYER_CANCEL');
      this.timers.cancel(orderId, 'AUTO_CANCEL');
      this.timers.cancel(orderId, 'DELIVERY_REVIEW');
      this.timers.schedule(
        orderId,
        'DELIVERY_ASK',
        this.clock.dueAt(DURATION.days(21)),
      );
      return this.requireOrder(orderId);
    });
  }

  signalDelivery(
    orderId: string,
    source: 'CARRIER' | 'SELLER' | 'OPS',
  ): Order {
    return withTransaction(this.db, () => {
      const order = this.requireOrder(orderId);
      const now = this.clock.now();
      if (
        order.state === 'DELIVERED_PENDING' ||
        order.state === 'DISPUTED' ||
        order.deliverySignalSource !== null
      ) {
        appendRawEvent(this.db, {
          orderId,
          type: 'order.delivery.ignored',
          state: order.state,
          orderVersionAfter: order.version,
          actorType:
            source === 'CARRIER' ? 'SYSTEM' : source,
          occurredAt: now,
          reasonCode: 'duplicate_or_after_dispute',
          evidence: {
            source,
            previousSource: order.deliverySignalSource,
          },
        });
        return order;
      }
      const transitionId: TransitionId =
        source === 'CARRIER' ? 'T-14' : source === 'SELLER' ? 'T-15' : 'T-16';
      const transition = applyTransition(order.state, transitionId, {
        actor: source === 'CARRIER' ? 'SYSTEM' : source,
        deliverySignalPresent: true,
        approverCount: 2,
        now,
      });
      this.updateOrder(order, transition, {
        state: transition.to,
        deliverySignalSource: source,
        deliveredAt: now.toISOString(),
      });
      this.timers.cancel(orderId, 'DELIVERY_ASK');
      this.timers.cancel(orderId, 'DELIVERY_REVIEW');
      this.timers.schedule(
        orderId,
        'CONFIRM_WINDOW',
        this.clock.dueAt(DURATION.days(5)),
      );
      return this.requireOrder(orderId);
    });
  }

  confirm(
    orderId: string,
    actor: 'BUYER' | 'SYSTEM' | 'OPS' = 'BUYER',
    autoRelease = true,
  ): Order {
    const confirmed = withTransaction(this.db, () => {
      const order = this.requireOrder(orderId);
      const now = this.clock.now();

      if (order.state === 'CONFIRMED') return order;

      let transition: TransitionResult;
      const changes: {
        state: OrderState;
        confirmedAt: string;
        deliverySignalSource?: 'CARRIER' | 'BUYER' | 'SELLER' | 'OPS';
        deliveredAt?: string;
      } = {
        state: 'CONFIRMED',
        confirmedAt: now.toISOString(),
      };

      if (order.state === 'SHIPPED') {
        transition = applyTransition(order.state, 'T-17', {
          actor: 'BUYER',
          deliverySignalPresent: true,
          buyerConfirmationPresent: true,
          now,
        });
        changes.deliverySignalSource = 'BUYER';
        changes.deliveredAt = now.toISOString();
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

      this.updateOrder(order, transition, changes);
      this.timers.cancel(orderId, 'CONFIRM_WINDOW');
      this.timers.cancel(orderId, 'DELIVERY_ASK');
      this.timers.cancel(orderId, 'DELIVERY_REVIEW');
      return this.requireOrder(orderId);
    });

    if (autoRelease && confirmed.state === 'CONFIRMED') {
      return this.release(orderId);
    }
    return confirmed;
  }

  release(orderId: string): Order {
    return withTransaction(this.db, () => {
      const order = this.requireOrder(orderId);
      return this.releaseInternal(order);
    });
  }

  private releaseInternal(order: Order): Order {
    if (order.riskVerdict === 'REVIEW') throw new RiskReviewHoldError();
    const now = this.clock.now();
    const gross = Money.of(order.totalMinor, order.currency);
    const fee = computeFee(gross);
    const net = computeNet(gross);
    const partner = this.adapter.release({
      orderId: order.id,
      amountMinor: gross.minor,
      currency: order.currency,
    });
    if (partner.status !== 'SUCCEEDED') {
      throw new PartnerOperationFailedError('release', partner.status);
    }
    const transition = applyTransition(order.state, 'T-23', {
      actor: 'SYSTEM',
      confirmedEventPresent: order.confirmedAt !== null,
      deliverySignalPresent: order.deliverySignalSource !== null,
      now,
    });
    const receivable = this.ledger.getBalance(
      'LA-121',
      order.sellerId,
      order.currency,
    );
    const receivableApplied = Math.min(receivable.minor, net.minor);
    const reserveBps =
      (this.db
        .prepare(
          'SELECT reserve_bps FROM seller_settings WHERE seller_id = ?',
        )
        .get(order.sellerId) as { reserve_bps: number } | undefined)
        ?.reserve_bps ?? 0;
    const reserveMinor = Math.floor(
      ((net.minor - receivableApplied) * reserveBps) / 10_000,
    );
    this.ledger.post(
      releasePosting({
        orderId: order.id,
        sellerId: order.sellerId,
        gross,
        fee,
        net,
        ...(receivable.isPositive() ? { receivable } : {}),
        ...(reserveMinor > 0
          ? { reserve: Money.of(reserveMinor, order.currency) }
          : {}),
        effectiveAt: now,
      }),
      now,
    );
    if (reserveMinor > 0) {
      this.db
        .prepare(
          `INSERT INTO reserve_holds
             (id, order_id, seller_id, currency, amount_minor, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run(
          `rsv_${randomUUID()}`,
          order.id,
          order.sellerId,
          order.currency,
          reserveMinor,
          now.toISOString(),
        );
    }
    if (receivableApplied > 0) {
      this.ledger.post(
        receivableRecoveryPosting({
          recoveryId: `release:${order.id}`,
          amount: Money.of(receivableApplied, order.currency),
          effectiveAt: now,
        }),
        now,
      );
    }
    const updated = this.updateOrder(order, transition, {
      state: 'RELEASED',
      feeMinor: fee.minor,
      netMinor: net.minor,
      releasedAt: now.toISOString(),
      settlementCurrency: 'EUR',
    });
    this.timers.cancel(order.id);
    return updated;
  }

  /**
   * P-11b / P1-047: after the configured hold period, move each order's
   * reserve to AVAILABLE unless a chargeback on that order is still open.
   */
  releaseMaturedReserves(): {
    released: readonly {
      reserveId: string;
      orderId: string;
      amountMinor: number;
      currency: 'EUR' | 'TND';
    }[];
  } {
    return withTransaction(this.db, () => {
      const now = this.clock.now();
      const cutoff = new Date(
        now.getTime() - DURATION.days(APP_CONFIG.reserveHoldDays),
      ).toISOString();
      const rows = this.db
        .prepare(
          `SELECT id, order_id, seller_id, currency, amount_minor
             FROM reserve_holds
            WHERE released_at IS NULL AND created_at <= ?
            ORDER BY created_at, id`,
        )
        .all(cutoff) as Array<{
        id: string;
        order_id: string;
        seller_id: string;
        currency: 'EUR' | 'TND';
        amount_minor: number;
      }>;
      const released: Array<{
        reserveId: string;
        orderId: string;
        amountMinor: number;
        currency: 'EUR' | 'TND';
      }> = [];
      for (const row of rows) {
        const open = this.db
          .prepare(
            "SELECT id FROM chargebacks WHERE order_id = ? AND status = 'OPEN' LIMIT 1",
          )
          .get(row.order_id);
        if (open !== undefined) continue;
        this.ledger.post(
          reserveReleasePosting({
            reserveId: row.id,
            sellerId: row.seller_id,
            amount: Money.of(row.amount_minor, row.currency),
            effectiveAt: now,
          }),
          now,
        );
        this.db
          .prepare(
            'UPDATE reserve_holds SET released_at = ? WHERE id = ? AND released_at IS NULL',
          )
          .run(now.toISOString(), row.id);
        released.push({
          reserveId: row.id,
          orderId: row.order_id,
          amountMinor: row.amount_minor,
          currency: row.currency,
        });
      }
      return { released };
    });
  }

  /**
   * Full refund. A held order goes to REFUNDED with P-04a + P-04b; no fee.
   * Partial refunds are only reachable through a dispute decision.
   */
  refund(orderId: string, amountMinor: number): Order {
    return withTransaction(this.db, () => {
      const order = this.requireOrder(orderId);
      const amount = Money.of(amountMinor, order.currency);
      if (amount.minor !== order.totalMinor) {
        throw new ValidationError(
          'partial refunds require a dispute decision (T-28)',
        );
      }
      const partner = this.adapter.refund({
        orderId,
        amountMinor: amount.minor,
        currency: order.currency,
      });
      if (partner.status !== 'SUCCEEDED') {
        throw new PartnerOperationFailedError('refund', partner.status);
      }
      const now = this.clock.now();
      const transitionId: TransitionId =
        order.state === 'DISPUTED' ? 'T-27' : 'T-29';
      const transition = applyTransition(order.state, transitionId, {
        actor: 'OPS',
        approverCount: 2,
        appealWindowElapsed: true,
        now,
      });
      this.ledger.post(
        refundHeldPosting({
          orderId,
          sellerId: order.sellerId,
          amount,
          effectiveAt: now,
        }),
        now,
      );
      this.ledger.post(
        refundPaidPosting({
          orderId,
          amount,
          effectiveAt: now,
        }),
        now,
      );
      this.updateOrder(order, transition, {
        state: 'REFUNDED',
        refundedMinor: amount.minor,
        feeMinor: 0,
        netMinor: 0,
      });
      this.timers.cancel(orderId);
      return this.requireOrder(orderId);
    });
  }

  cancel(
    orderId: string,
    by: 'SELLER' | 'BUYER' | 'SYSTEM' | 'OPS',
  ): Order {
    return withTransaction(this.db, () => {
      const order = this.requireOrder(orderId);
      const now = this.clock.now();
      const daysSincePayment =
        order.paidAt === null
          ? 0
          : Math.floor((now.getTime() - Date.parse(order.paidAt)) / DAY_MS);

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
        this.ledger.post(
          refundHeldPosting({
            orderId,
            sellerId: order.sellerId,
            amount: Money.of(order.totalMinor, order.currency),
            effectiveAt: now,
          }),
          now,
        );
        this.ledger.post(
          refundPaidPosting({
            orderId,
            amount: Money.of(order.totalMinor, order.currency),
            effectiveAt: now,
          }),
          now,
        );
      }

      this.updateOrder(order, transition, {
        state: 'CANCELLED',
        refundedMinor: order.state === 'PAID_HELD' ? order.totalMinor : 0,
      });
      this.timers.cancel(orderId);
      return this.requireOrder(orderId);
    });
  }

  // -------------------------------------------------------------------------
  // Disputes (P1-025 / P1-027). P2 owns the full workflow; this is the money
  // integration: freeze, then release, full refund or partial refund.
  // -------------------------------------------------------------------------

  openDispute(
    orderId: string,
    reason: DisputeReason,
  ): { order: Order; dispute: DisputeRecord } {
    return withTransaction(this.db, () => {
      const order = this.requireOrder(orderId);
      const now = this.clock.now();
      const transition = applyTransition(order.state, 'T-22', {
        actor: 'BUYER',
        noOpenDispute: true,
        now,
      });
      const updated = this.updateOrder(order, transition, {
        state: 'DISPUTED',
      });
      this.db
        .prepare(
          `INSERT INTO disputes
             (id, order_id, reason, status, opened_at)
           VALUES (?, ?, ?, 'OPENED', ?)`,
        )
        .run(`dsp_${randomUUID()}`, orderId, reason, now.toISOString());
      this.timers.cancel(orderId, 'CONFIRM_WINDOW');
      this.timers.cancel(orderId, 'DELIVERY_ASK');
      this.timers.cancel(orderId, 'DELIVERY_REVIEW');
      appendRawEvent(this.db, {
        orderId,
        type: 'dispute.opened',
        state: 'DISPUTED',
        orderVersionAfter: updated.version,
        actorType: 'BUYER',
        occurredAt: now,
        reasonCode: reason,
      });
      return { order: updated, dispute: this.requireDispute(orderId) };
    });
  }

  decideDispute(
    orderId: string,
    outcome: DisputeOutcome,
    refundAmountMinor?: number,
  ): { order: Order; dispute: DisputeRecord } {
    return withTransaction(this.db, () => {
      const order = this.requireOrder(orderId);
      const dispute = this.requireDispute(orderId);
      if (dispute.status !== 'OPENED') {
        throw new ValidationError('this dispute is already decided');
      }
      const now = this.clock.now();
      const total = Money.of(order.totalMinor, order.currency);
      let updated: Order;
      let decidedRefund = 0;

      if (outcome === 'RELEASE') {
        const transition = applyTransition(order.state, 'T-26', {
          actor: 'OPS',
          approverCount: 2,
          deliveryEvidenceOrBuyerAck: true,
          appealWindowElapsed: true,
          now,
        });
        updated = this.updateOrder(order, transition, {
          state: 'CONFIRMED',
          confirmedAt: now.toISOString(),
          deliverySignalSource: order.deliverySignalSource ?? 'OPS',
        });
        updated = this.releaseInternal(updated);
      } else if (outcome === 'FULL_REFUND') {
        const transition = applyTransition(order.state, 'T-27', {
          actor: 'OPS',
          approverCount: 2,
          appealWindowElapsed: true,
          now,
        });
        this.ledger.post(
          refundHeldPosting({
            orderId,
            sellerId: order.sellerId,
            amount: total,
            effectiveAt: now,
          }),
          now,
        );
        this.ledger.post(
          refundPaidPosting({ orderId, amount: total, effectiveAt: now }),
          now,
        );
        updated = this.updateOrder(order, transition, {
          state: 'REFUNDED',
          refundedMinor: total.minor,
          feeMinor: 0,
          netMinor: 0,
        });
        decidedRefund = total.minor;
      } else {
        const refund = Money.of(refundAmountMinor ?? 0, order.currency);
        if (!refund.isPositive() || refund.compare(total) >= 0) {
          throw new ValidationError(
            'a partial refund must be above zero and below the order total',
          );
        }
        const retained = total.subtract(refund);
        const fee = computeFee(retained);
        const net = computeNet(retained);
        const transition = applyTransition(order.state, 'T-28', {
          actor: 'OPS',
          approverCount: 2,
          cumulativeRefundMinor: refund.minor,
          orderTotalMinor: total.minor,
          deliveryEvidenceOrBuyerAck: true,
          appealWindowElapsed: true,
          now,
        });
        this.ledger.post(
          partialRefundPosting({
            orderId,
            sellerId: order.sellerId,
            gross: total,
            refund,
            net,
            fee,
            effectiveAt: now,
          }),
          now,
        );
        this.ledger.post(
          refundPaidPosting({ orderId, amount: refund, effectiveAt: now }),
          now,
        );
        updated = this.updateOrder(order, transition, {
          state: 'PARTIALLY_REFUNDED',
          refundedMinor: refund.minor,
          feeMinor: fee.minor,
          netMinor: net.minor,
        });
        decidedRefund = refund.minor;
      }

      this.timers.cancel(orderId);
      this.db
        .prepare(
          `UPDATE disputes
              SET status = 'DECIDED', outcome = ?, refund_amount_minor = ?, decided_at = ?
            WHERE order_id = ?`,
        )
        .run(outcome, decidedRefund, now.toISOString(), orderId);
      appendRawEvent(this.db, {
        orderId,
        type: 'dispute.decided',
        state: updated.state,
        orderVersionAfter: updated.version,
        actorType: 'OPS',
        occurredAt: now,
        reasonCode: outcome,
        evidence: { refundAmountMinor: decidedRefund },
      });
      return { order: this.requireOrder(orderId), dispute: this.requireDispute(orderId) };
    });
  }

  getDispute(orderId: string): DisputeRecord {
    return this.requireDispute(orderId);
  }

  listDisputes(): readonly DisputeRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM disputes ORDER BY opened_at DESC')
      .all() as unknown as DisputeRow[];
    return rows.map(mapDispute);
  }

  // -------------------------------------------------------------------------
  // Chargebacks (P1-046 / P1-047). A chargeback freezes AVAILABLE, a loss can
  // create a receivable and withdrawals stay blocked until it is cleared.
  // -------------------------------------------------------------------------

  openChargeback(
    orderId: string,
    input: { partnerCaseRef: string; amountMinor: number },
  ): ChargebackRecord {
    return withTransaction(this.db, () => {
      const existing = this.db
        .prepare('SELECT * FROM chargebacks WHERE partner_case_ref = ?')
        .get(input.partnerCaseRef) as ChargebackRow | undefined;
      if (existing !== undefined) return mapChargeback(existing);

      const order = this.requireOrder(orderId);
      if (
        order.state !== 'RELEASED' &&
        order.state !== 'PARTIALLY_REFUNDED'
      ) {
        throw new ValidationError(
          'a chargeback applies only after the order was released',
        );
      }
      const total = Money.of(order.totalMinor, order.currency);
      const amount = Money.of(input.amountMinor, order.currency);
      if (!amount.isPositive() || amount.compare(total) > 0) {
        throw new ValidationError(
          'the chargeback amount must be above zero and at most the order total',
        );
      }
      const available = this.ledger.getBalance(
        'LA-202',
        order.sellerId,
        order.currency,
      );
      const frozenMinor = Math.min(available.minor, amount.minor);
      const shortfallMinor = amount.minor - frozenMinor;
      const now = this.clock.now();
      const id = `chb_${randomUUID()}`;
      this.db
        .prepare(
          `INSERT INTO chargebacks
             (id, order_id, seller_id, partner_case_ref, amount_minor, currency,
              frozen_minor, shortfall_minor, status, opened_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?)`,
        )
        .run(
          id,
          orderId,
          order.sellerId,
          input.partnerCaseRef,
          amount.minor,
          order.currency,
          frozenMinor,
          shortfallMinor,
          now.toISOString(),
        );
      if (frozenMinor > 0) {
        this.ledger.post(
          chargebackFreezePosting({
            chargebackId: id,
            sellerId: order.sellerId,
            amount: Money.of(frozenMinor, order.currency),
            effectiveAt: now,
          }),
          now,
        );
      }
      const updated = this.db
        .prepare(
          `UPDATE orders
              SET chargeback_status = 'OPEN', version = version + 1, updated_at = ?
            WHERE id = ? AND version = ?`,
        )
        .run(now.toISOString(), orderId, order.version);
      if (updated.changes !== 1) {
        throw new ConcurrencyConflictError(`order ${orderId}`);
      }
      const confirmationLog = this.getEvents(orderId)
        .filter((event) =>
          ['order.shipped', 'order.delivery.signalled', 'order.confirmed'].includes(
            String(event['type']),
          ),
        )
        .map((event) => ({
          seq: event['seq'],
          type: event['type'],
          actorType: event['actor_type'],
          occurredAt: event['occurred_at'],
          evidence: event['evidence_json'],
        }));
      appendRawEvent(this.db, {
        orderId,
        type: 'chargeback.opened',
        state: order.state,
        orderVersionAfter: order.version + 1,
        actorType: 'PARTNER',
        occurredAt: now,
        reasonCode: input.partnerCaseRef,
        evidence: {
          amountMinor: amount.minor,
          frozenMinor,
          shortfallMinor,
          buyerConfirmation: {
            confirmedAt: order.confirmedAt,
            deliverySignalSource: order.deliverySignalSource,
            log: confirmationLog,
          },
        },
      });
      return this.requireChargeback(id);
    });
  }

  resolveChargeback(
    chargebackId: string,
    outcome: 'WON' | 'LOST',
  ): ChargebackRecord {
    return withTransaction(this.db, () => {
      const chargeback = this.requireChargeback(chargebackId);
      if (chargeback.status !== 'OPEN') return chargeback;
      const now = this.clock.now();
      const frozen = Money.of(chargeback.frozenMinor, chargeback.currency);
      const shortfall = Money.of(
        chargeback.shortfallMinor,
        chargeback.currency,
      );
      if (outcome === 'WON') {
        if (frozen.isPositive()) {
          this.ledger.post(
            chargebackWonPosting({
              chargebackId,
              sellerId: chargeback.sellerId,
              amount: frozen,
              effectiveAt: now,
            }),
            now,
          );
        }
      } else {
        this.ledger.post(
          chargebackLostPosting({
            chargebackId,
            sellerId: chargeback.sellerId,
            frozen,
            shortfall,
            effectiveAt: now,
          }),
          now,
        );
      }
      this.db
        .prepare(
          `UPDATE chargebacks
              SET status = ?, resolved_at = ?
            WHERE id = ? AND status = 'OPEN'`,
        )
        .run(outcome, now.toISOString(), chargebackId);
      this.db
        .prepare(
          `UPDATE orders
              SET chargeback_status = ?, updated_at = ?
            WHERE id = ?`,
        )
        .run(outcome, now.toISOString(), chargeback.orderId);
      appendRawEvent(this.db, {
        orderId: chargeback.orderId,
        type: outcome === 'WON' ? 'chargeback.won' : 'chargeback.lost',
        state: this.requireOrder(chargeback.orderId).state,
        orderVersionAfter: this.requireOrder(chargeback.orderId).version,
        actorType: 'PARTNER',
        occurredAt: now,
        reasonCode: chargeback.partnerCaseRef,
        evidence: { outcome, chargebackId },
      });
      return this.requireChargeback(chargebackId);
    });
  }

  listChargebacks(sellerId?: string): readonly ChargebackRecord[] {
    const rows =
      sellerId === undefined
        ? (this.db
            .prepare('SELECT * FROM chargebacks ORDER BY opened_at DESC')
            .all() as unknown as ChargebackRow[])
        : (this.db
            .prepare(
              'SELECT * FROM chargebacks WHERE seller_id = ? ORDER BY opened_at DESC',
            )
            .all(sellerId) as unknown as ChargebackRow[]);
    return rows.map(mapChargeback);
  }

  // -------------------------------------------------------------------------
  // Timer targets. Each re-checks the state; a stale timer does nothing.
  // -------------------------------------------------------------------------

  expireOrder(orderId: string): Order {
    const order = this.requireOrder(orderId);
    if (order.state !== 'CREATED') return order;
    return withTransaction(this.db, () => {
      const now = this.clock.now();
      const transition = applyTransition(order.state, 'T-07', {
        actor: 'SYSTEM',
        noOpenAttempt: true,
        now,
      });
      return this.updateOrder(order, transition, { state: 'EXPIRED' });
    });
  }

  abandonPayment(orderId: string): Order {
    const order = this.requireOrder(orderId);
    if (order.state !== 'AWAITING_PAYMENT') return order;
    return withTransaction(this.db, () => {
      const now = this.clock.now();
      const transition = applyTransition(order.state, 'T-03', {
        actor: 'SYSTEM',
        now,
      });
      this.timers.cancel(orderId, 'PAYMENT_ABANDON');
      return this.updateOrder(order, transition, { state: 'CREATED' });
    });
  }

  autoConfirmAndRelease(orderId: string): Order {
    const order = this.requireOrder(orderId);
    if (order.state !== 'DELIVERED_PENDING') return order;
    return this.confirm(orderId, 'SYSTEM', true);
  }

  markNoDeliverySignal(orderId: string, now: Date): Order {
    const order = this.requireOrder(orderId);
    if (order.state !== 'SHIPPED') return order;
    return withTransaction(this.db, () => {
      const updated = this.db
        .prepare(
          `UPDATE orders
              SET manual_review = 'NO_DELIVERY_SIGNAL', version = version + 1, updated_at = ?
            WHERE id = ? AND version = ?`,
        )
        .run(now.toISOString(), orderId, order.version);
      if (updated.changes !== 1) {
        throw new ConcurrencyConflictError(`order ${orderId}`);
      }
      appendRawEvent(this.db, {
        orderId,
        type: 'order.manual.review.required',
        state: order.state,
        orderVersionAfter: order.version + 1,
        actorType: 'SYSTEM',
        occurredAt: now,
        reasonCode: 'no_delivery_signal',
      });
      return this.requireOrder(orderId);
    });
  }

  markMaxHold(orderId: string, now: Date): Order {
    const order = this.requireOrder(orderId);
    if (
      order.state !== 'PAID_HELD' &&
      order.state !== 'SHIPPED' &&
      order.state !== 'DELIVERED_PENDING' &&
      order.state !== 'DISPUTED'
    ) {
      return order;
    }
    return withTransaction(this.db, () => {
      const updated = this.db
        .prepare(
          `UPDATE orders
              SET manual_review = 'MAX_HOLD', version = version + 1, updated_at = ?
            WHERE id = ? AND version = ?`,
        )
        .run(now.toISOString(), orderId, order.version);
      if (updated.changes !== 1) {
        throw new ConcurrencyConflictError(`order ${orderId}`);
      }
      appendRawEvent(this.db, {
        orderId,
        type: 'order.manual.review.required',
        state: order.state,
        orderVersionAfter: order.version + 1,
        actorType: 'SYSTEM',
        occurredAt: now,
        reasonCode: 'max_hold',
      });
      return this.requireOrder(orderId);
    });
  }

  emitReminder(orderId: string, reasonCode: string, now: Date): void {
    const order = this.requireOrder(orderId);
    appendRawEvent(this.db, {
      orderId,
      type: 'order.reminder.due',
      state: order.state,
      orderVersionAfter: order.version,
      actorType: 'SYSTEM',
      occurredAt: now,
      reasonCode,
    });
  }

  // -------------------------------------------------------------------------
  // Wallet and payouts (P1-028)
  // -------------------------------------------------------------------------

  wallet(sellerId: string): {
    sellerId: string;
    currencies: ReadonlyArray<Record<string, number | string>>;
  } {
    const balances = this.ledger.balancesForSeller(sellerId);
    const byCurrency = new Map<string, Map<string, number>>();
    for (const row of balances) {
      const bucket = byCurrency.get(row.currency) ?? new Map<string, number>();
      bucket.set(row.code, row.balance.minor);
      byCurrency.set(row.currency, bucket);
    }
    const currencies = [...byCurrency.entries()].map(([currency, codes]) => ({
      currency,
      held: codes.get('LA-201') ?? 0,
      available: codes.get('LA-202') ?? 0,
      pendingOut: codes.get('LA-203') ?? 0,
      reserved: (codes.get('LA-204') ?? 0) + (codes.get('LA-205') ?? 0),
      onCard: codes.get('LA-206') ?? 0,
    }));
    return { sellerId, currencies };
  }

  ledgerStatement(
    sellerId: string,
    page: { readonly limit?: number; readonly cursor?: string } = {},
  ): Record<string, unknown> {
    const statement = this.ledger.statementForSeller(sellerId, page);
    return {
      sellerId,
      wallet: this.wallet(sellerId),
      balances: statement.balances,
      lines: statement.lines,
      nextCursor: statement.nextCursor,
    };
  }

  /** P1-032: balances only, as integer minor units plus currency. */
  balances(sellerId: string): Record<string, unknown> {
    return {
      sellerId,
      balances: this.ledger.balancesForSeller(sellerId),
    };
  }

  /**
   * P-03 daily sweep: move earned fees from client funds to Wassla's own cash.
   * The amount is fee revenue minus previous sweeps, so running it twice
   * does nothing the second time.
   */
  sweepFees(): {
    sweptMinor: number;
    currency: 'EUR';
    alreadySwept: boolean;
  } {
    const revenue = this.ledger.getBalance('LA-301', undefined, 'EUR').minor;
    const swept = this.ledger.sweptFees('EUR');
    const unswept = revenue - swept;
    if (unswept <= 0) {
      return { sweptMinor: 0, currency: 'EUR', alreadySwept: true };
    }
    return withTransaction(this.db, () => {
      const now = this.clock.now();
      const amount = Money.of(unswept, 'EUR');
      this.ledger.post(
        feeSweepPosting({
          sweepId: `sweep_${randomUUID()}`,
          amount,
          effectiveAt: now,
        }),
        now,
      );
      emitOutbox(this.db, {
        eventType: 'ledger.fee_swept',
        aggregateType: 'LEDGER',
        aggregateId: 'EUR',
        aggregateVersion: 0,
        payload: { amountMinor: amount.minor, currency: 'EUR' },
        occurredAt: now,
      });
      return { sweptMinor: unswept, currency: 'EUR', alreadySwept: false };
    });
  }

  requestPayout(
    sellerId: string,
    amountMinor: number,
    stepUpId?: string,
    options?: { skipStepUp?: boolean },
  ): PayoutRecord {
    if (options?.skipStepUp !== true) {
      this.stepUp?.assertVerified(stepUpId, 'PAYOUT');
    }
    const amount = Money.of(amountMinor, 'EUR');
    if (amount.minor < 500) {
      throw new ValidationError('the minimum withdrawal is €5.00');
    }
    const freeze = this.db
      .prepare(
        "SELECT frozen FROM reconciliation_freezes WHERE currency = 'EUR'",
      )
      .get() as { frozen: number } | undefined;
    if (freeze?.frozen === 1) {
      throw new ReconciliationFreezeError();
    }
    const openChargeback = this.db
      .prepare(
        "SELECT id FROM chargebacks WHERE seller_id = ? AND status = 'OPEN' LIMIT 1",
      )
      .get(sellerId);
    if (openChargeback !== undefined) throw new ChargebackHoldError();
    const receivable = this.ledger.getBalance('LA-121', sellerId, 'EUR');
    if (receivable.isPositive()) throw new ChargebackReceivableError();
    const available = this.ledger.getBalance('LA-202', sellerId, 'EUR');
    if (amount.compare(available) > 0) {
      const held = this.ledger.getBalance('LA-201', sellerId, 'EUR');
      if (held.isPositive()) {
        emitOutbox(this.db, {
          eventType: 'wallet.payout.refused',
          aggregateType: 'WALLET',
          aggregateId: sellerId,
          aggregateVersion: 0,
          payload: {
            sellerId,
            code: 'HELD_FUNDS_NOT_WITHDRAWABLE',
            messageKey: 'errors.held_funds_not_withdrawable',
          },
          occurredAt: this.clock.now(),
        });
        throw new HeldFundsNotWithdrawableError();
      }
      throw new InsufficientFundsError('LA-202');
    }
    return withTransaction(this.db, () => {
      const now = this.clock.now();
      const id = `pay_${randomUUID()}`;
      this.db
        .prepare(
          `INSERT INTO payouts
             (id, seller_id, amount_minor, currency, status, created_at, updated_at)
           VALUES (?, ?, ?, 'EUR', 'REQUESTED', ?, ?)`,
        )
        .run(id, sellerId, amount.minor, now.toISOString(), now.toISOString());
      this.ledger.post(
        payoutRequestPosting({
          payoutId: id,
          sellerId,
          amount,
          effectiveAt: now,
        }),
        now,
      );
      return this.requirePayout(id);
    });
  }

  settlePayout(payoutId: string): PayoutRecord {
    return withTransaction(this.db, () => {
      const payout = this.requirePayout(payoutId);
      if (payout.status !== 'REQUESTED') return payout;
      const partner = this.adapter.payout({
        payoutId,
        amountMinor: payout.amountMinor,
        currency: payout.currency,
      });
      if (partner.status !== 'SUCCEEDED') {
        throw new PartnerOperationFailedError('payout', partner.status);
      }
      const now = this.clock.now();
      this.ledger.post(
        payoutPaidPosting({
          payoutId,
          sellerId: payout.sellerId,
          amount: Money.of(payout.amountMinor, payout.currency),
          effectiveAt: now,
        }),
        now,
      );
      this.db
        .prepare(
          "UPDATE payouts SET status = 'PAID', updated_at = ? WHERE id = ?",
        )
        .run(now.toISOString(), payoutId);
      return this.requirePayout(payoutId);
    });
  }

  failPayout(payoutId: string): PayoutRecord {
    return withTransaction(this.db, () => {
      const payout = this.requirePayout(payoutId);
      if (payout.status !== 'REQUESTED') return payout;
      const now = this.clock.now();
      this.ledger.post(
        payoutFailedPosting({
          payoutId,
          sellerId: payout.sellerId,
          amount: Money.of(payout.amountMinor, payout.currency),
          effectiveAt: now,
        }),
        now,
      );
      this.db
        .prepare(
          "UPDATE payouts SET status = 'FAILED', updated_at = ? WHERE id = ?",
        )
        .run(now.toISOString(), payoutId);
      return this.requirePayout(payoutId);
    });
  }

  getPayout(payoutId: string): PayoutRecord {
    return this.requirePayout(payoutId);
  }

  listOutbox(): readonly Record<string, unknown>[] {
    return this.db
      .prepare(
        `SELECT event_type, aggregate_id, aggregate_version, payload_json,
                occurred_at, status
           FROM outbox
          ORDER BY id`,
      )
      .all() as unknown as Array<Record<string, unknown>>;
  }

  private requireOrder(id: string): Order {
    return this.getOrder(id);
  }

  private recordWebhookRejection(orderId: string, reason: string): void {
    emitOutbox(this.db, {
      eventType: 'partner.webhook.rejected',
      aggregateType: 'ORDER',
      aggregateId: orderId,
      aggregateVersion: 0,
      payload: { orderId, reason },
      occurredAt: this.clock.now(),
    });
  }

  private requirePayout(id: string): PayoutRecord {
    const row = this.db
      .prepare('SELECT * FROM payouts WHERE id = ?')
      .get(id) as
      | {
          id: string;
          seller_id: string;
          amount_minor: number;
          currency: 'EUR' | 'TND';
          status: 'REQUESTED' | 'PAID' | 'FAILED';
          created_at: string;
          updated_at: string;
        }
      | undefined;
    if (row === undefined) throw new NotFoundError(`payout ${id}`);
    return {
      id: row.id,
      sellerId: row.seller_id,
      amountMinor: row.amount_minor,
      currency: row.currency,
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private requireDispute(orderId: string): DisputeRecord {
    const row = this.db
      .prepare('SELECT * FROM disputes WHERE order_id = ?')
      .get(orderId) as DisputeRow | undefined;
    if (row === undefined) {
      throw new NotFoundError(`dispute for order ${orderId}`);
    }
    return mapDispute(row);
  }

  private requireChargeback(chargebackId: string): ChargebackRecord {
    const row = this.db
      .prepare('SELECT * FROM chargebacks WHERE id = ?')
      .get(chargebackId) as ChargebackRow | undefined;
    if (row === undefined) {
      throw new NotFoundError(`chargeback ${chargebackId}`);
    }
    return mapChargeback(row);
  }

  private updateOrder(
    order: Order,
    transition: TransitionResult,
    changes: OrderChanges,
  ): Order {
    const now = this.clock.now();
    const nextVersion = order.version + 1;
    const columns: Array<[string, string | number | null]> = [
      ['state', changes.state],
      ['updated_at', now.toISOString()],
    ];
    if (changes.paidAt !== undefined) columns.push(['paid_at', changes.paidAt]);
    if (changes.shippedAt !== undefined) {
      columns.push(['shipped_at', changes.shippedAt]);
    }
    if (changes.deliveredAt !== undefined) {
      columns.push(['delivered_at', changes.deliveredAt]);
    }
    if (changes.confirmedAt !== undefined) {
      columns.push(['confirmed_at', changes.confirmedAt]);
    }
    if (changes.releasedAt !== undefined) {
      columns.push(['released_at', changes.releasedAt]);
    }
    if (changes.feeMinor !== undefined) {
      columns.push(['fee_minor', changes.feeMinor]);
    }
    if (changes.netMinor !== undefined) {
      columns.push(['net_minor', changes.netMinor]);
    }
    if (changes.refundedMinor !== undefined) {
      columns.push(['refunded_minor', changes.refundedMinor]);
    }
    if (changes.deliverySignalSource !== undefined) {
      columns.push(['delivery_signal_source', changes.deliverySignalSource]);
    }
    if (changes.partnerChargeRef !== undefined) {
      columns.push(['partner_charge_ref', changes.partnerChargeRef]);
    }
    if (changes.partnerChargeTimestamp !== undefined) {
      columns.push([
        'partner_charge_timestamp',
        changes.partnerChargeTimestamp,
      ]);
    }
    if (changes.settlementCurrency !== undefined) {
      columns.push(['settlement_currency', changes.settlementCurrency]);
    }
    if (changes.manualReview !== undefined) {
      columns.push(['manual_review', changes.manualReview]);
    }
    if (changes.riskVerdict !== undefined) {
      columns.push(['risk_verdict', changes.riskVerdict]);
    }

    const assignments = columns.map(([column]) => `${column} = ?`).join(', ');
    const result = this.db
      .prepare(
        `UPDATE orders SET ${assignments}, version = version + 1
          WHERE id = ? AND version = ?`,
      )
      .run(
        ...(columns.map(([, value]) => value) as Array<string | number | null>),
        order.id,
        order.version,
      );
    if (result.changes !== 1) {
      throw new ConcurrencyConflictError(`order ${order.id}`);
    }

    appendTransitionEvents(this.db, order.id, nextVersion, transition, now, {
      actorId: order.sellerId,
      evidence: { orderPublicRef: order.publicRef },
    });
    return this.requireOrder(order.id);
  }
}
