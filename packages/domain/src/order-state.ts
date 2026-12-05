import {
  GuardFailedError,
  InvalidTransitionError,
} from './errors.js';

/**
 * The order state machine (ADR-007, 01-business-logic/02-escrow-and-order-lifecycle.md).
 *
 * The table below is the single source of truth for allowed transitions.
 * It is pure: no database, clock or network. The caller supplies the current
 * state and the facts the guards need, and receives the new state, the event
 * names to append and the ledger templates to post — all in one transaction.
 */

export const ORDER_STATES = [
  'CREATED',
  'AWAITING_PAYMENT',
  'PAID_HELD',
  'SHIPPED',
  'DELIVERED_PENDING',
  'CONFIRMED',
  'RELEASED',
  'DISPUTED',
  'REFUNDED',
  'PARTIALLY_REFUNDED',
  'EXPIRED',
  'CANCELLED',
] as const;

export type OrderState = (typeof ORDER_STATES)[number];

/** Terminal for the escrow lifecycle. RELEASED still allows T-30/T-31 remedies. */
export const TERMINAL_STATES: readonly OrderState[] = [
  'EXPIRED',
  'CANCELLED',
  'REFUNDED',
];

export type Actor = 'SELLER' | 'BUYER' | 'SYSTEM' | 'OPS';

export type OrderEvent =
  | 'order.created'
  | 'order.payment.started'
  | 'order.payment.abandoned'
  | 'order.paid'
  | 'order.held'
  | 'order.capture.suspended'
  | 'order.expired'
  | 'order.cancelled'
  | 'order.shipped'
  | 'order.delivery.signalled'
  | 'order.delivery.ignored'
  | 'order.confirmed'
  | 'order.disputed'
  | 'order.released'
  | 'order.refunded'
  | 'order.partially_refunded'
  | 'order.manual.review.required'
  | 'order.release.failed';

/** Ledger posting templates from 01-business-logic/04-wallet-and-ledger-rules.md. */
export type PostingTemplate =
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
  | 'P-08'
  | 'P-09a'
  | 'P-09b'
  | 'P-09c'
  | 'P-11a'
  | 'P-11b'
  | 'P-12'
  | 'P-14';

export type TransitionId =
  | 'T-01'
  | 'T-02'
  | 'T-03'
  | 'T-04'
  | 'T-05'
  | 'T-06'
  | 'T-07'
  | 'T-08'
  | 'T-09'
  | 'T-10'
  | 'T-11'
  | 'T-12'
  | 'T-13'
  | 'T-14'
  | 'T-15'
  | 'T-16'
  | 'T-17'
  | 'T-18'
  | 'T-19'
  | 'T-20'
  | 'T-21'
  | 'T-22'
  | 'T-23'
  | 'T-24'
  | 'T-25'
  | 'T-26'
  | 'T-27'
  | 'T-28'
  | 'T-29'
  | 'T-30'
  | 'T-31';

export type RiskHold =
  | 'NONE'
  | 'REVIEW_BEFORE_SHIP'
  | 'REVIEW_BEFORE_RELEASE';

export interface TransitionContext {
  readonly actor: Actor;
  readonly now?: Date;

  // Partner and attempt facts
  readonly linkActive?: boolean;
  readonly stockAvailable?: boolean;
  readonly noOpenAttempt?: boolean;
  readonly partnerSignatureValid?: boolean;
  readonly amountAndCurrencyMatch?: boolean;
  readonly partnerChargeUnseen?: boolean;

  // Shipping and delivery facts
  readonly shippingProofComplete?: boolean;
  readonly deliverySignalPresent?: boolean;
  readonly buyerConfirmationPresent?: boolean;
  readonly deliveryEvidenceOrBuyerAck?: boolean;

  // Release and risk facts
  readonly confirmedEventPresent?: boolean;
  readonly noOpenDispute?: boolean;
  readonly riskHold?: RiskHold;
  readonly approverCount?: number;

  // Time facts (domain clock, never Date.now in this module)
  readonly daysSincePayment?: number;
  readonly appealWindowElapsed?: boolean;

  // Refund and chargeback facts
  readonly cumulativeRefundMinor?: number;
  readonly orderTotalMinor?: number;
  readonly sellerAvailableCoversRefund?: boolean;
  readonly otpVerified?: boolean;
  readonly chargebackLost?: boolean;
}

export type GuardName =
  | 'always'
  | 'link_active'
  | 'stock_available'
  | 'no_open_attempt'
  | 'partner_signature_valid'
  | 'amount_and_currency_match'
  | 'partner_charge_unseen'
  | 'shipping_proof_complete'
  | 'no_open_dispute'
  | 'risk_hold_not_before_ship'
  | 'delivery_signal_present'
  | 'buyer_confirmation_present'
  | 'confirmed_event_present'
  | 'risk_hold_not_before_release'
  | 'risk_hold_is_before_release'
  | 'delivery_evidence_or_buyer_ack'
  | 'appeal_window_elapsed'
  | 'buyer_cancel_window_open'
  | 'no_shipping_proof'
  | 'two_approvers'
  | 'refund_below_total'
  | 'refund_not_above_total'
  | 'seller_available_covers_refund'
  | 'otp_verified'
  | 'chargeback_lost';

type Guard = (context: TransitionContext) => boolean;

export const GUARDS: Record<GuardName, Guard> = {
  always: () => true,
  link_active: (c) => c.linkActive === true,
  stock_available: (c) => c.stockAvailable === true,
  no_open_attempt: (c) => c.noOpenAttempt === true,
  partner_signature_valid: (c) => c.partnerSignatureValid === true,
  amount_and_currency_match: (c) => c.amountAndCurrencyMatch === true,
  partner_charge_unseen: (c) => c.partnerChargeUnseen === true,
  shipping_proof_complete: (c) => c.shippingProofComplete === true,
  no_open_dispute: (c) => c.noOpenDispute === true,
  risk_hold_not_before_ship: (c) => c.riskHold !== 'REVIEW_BEFORE_SHIP',
  delivery_signal_present: (c) => c.deliverySignalPresent === true,
  buyer_confirmation_present: (c) => c.buyerConfirmationPresent === true,
  confirmed_event_present: (c) => c.confirmedEventPresent === true,
  risk_hold_not_before_release: (c) => c.riskHold !== 'REVIEW_BEFORE_RELEASE',
  risk_hold_is_before_release: (c) => c.riskHold === 'REVIEW_BEFORE_RELEASE',
  delivery_evidence_or_buyer_ack: (c) =>
    c.deliveryEvidenceOrBuyerAck === true,
  appeal_window_elapsed: (c) => c.appealWindowElapsed === true,
  buyer_cancel_window_open: (c) => (c.daysSincePayment ?? 0) >= 5,
  no_shipping_proof: (c) => c.shippingProofComplete !== true,
  two_approvers: (c) => (c.approverCount ?? 0) >= 2,
  refund_below_total: (c) =>
    (c.cumulativeRefundMinor ?? 0) < (c.orderTotalMinor ?? 0),
  refund_not_above_total: (c) =>
    (c.cumulativeRefundMinor ?? 0) <= (c.orderTotalMinor ?? 0),
  seller_available_covers_refund: (c) =>
    c.sellerAvailableCoversRefund === true,
  otp_verified: (c) => c.otpVerified === true,
  chargeback_lost: (c) => c.chargebackLost === true,
};

export type TransitionTarget =
  | OrderState
  | 'UNCHANGED'
  | ((context: TransitionContext) => OrderState);

export interface TransitionRule {
  readonly id: TransitionId;
  /** null means "no current state": order creation (T-01). */
  readonly from: readonly OrderState[] | null;
  readonly to: TransitionTarget;
  readonly actors: readonly Actor[];
  readonly guards: readonly GuardName[];
  readonly event: OrderEvent;
  readonly additionalEvents?: readonly OrderEvent[];
  readonly ledger: readonly PostingTemplate[];
  readonly description: string;
}

const PARTIAL_OR_FULL: TransitionTarget = (context) => {
  const total = context.orderTotalMinor ?? 0;
  const refunded = context.cumulativeRefundMinor ?? 0;
  return total > 0 && refunded >= total ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
};

/**
 * Transition table. Every row names its actor, guard(s), event and ledger
 * template. T-06, T-20 and T-24 intentionally leave the state unchanged.
 */
export const TRANSITIONS: readonly TransitionRule[] = [
  {
    id: 'T-01',
    from: null,
    to: 'CREATED',
    actors: ['SELLER', 'BUYER'],
    guards: ['always'],
    event: 'order.created',
    ledger: [],
    description: 'Create an order from a link (or checkout start on a reusable link).',
  },
  {
    id: 'T-02',
    from: ['CREATED'],
    to: 'AWAITING_PAYMENT',
    actors: ['BUYER'],
    guards: ['link_active', 'stock_available', 'no_open_attempt'],
    event: 'order.payment.started',
    ledger: [],
    description: 'Buyer submits checkout and the partner payment session is created.',
  },
  {
    id: 'T-03',
    from: ['AWAITING_PAYMENT'],
    to: 'CREATED',
    actors: ['SYSTEM'],
    guards: ['always'],
    event: 'order.payment.abandoned',
    ledger: [],
    description: 'Partner failure, 30-minute timeout or buyer abandonment.',
  },
  {
    id: 'T-04',
    from: ['AWAITING_PAYMENT'],
    to: 'PAID_HELD',
    actors: ['SYSTEM'],
    guards: [
      'partner_signature_valid',
      'amount_and_currency_match',
      'partner_charge_unseen',
    ],
    event: 'order.paid',
    additionalEvents: ['order.held'],
    ledger: ['P-01'],
    description: 'Verified partner capture moves the payment to escrow.',
  },
  {
    id: 'T-05',
    from: ['CREATED'],
    to: 'PAID_HELD',
    actors: ['SYSTEM'],
    guards: [
      'partner_signature_valid',
      'amount_and_currency_match',
      'partner_charge_unseen',
      'link_active',
      'stock_available',
    ],
    event: 'order.paid',
    additionalEvents: ['order.held'],
    ledger: ['P-01'],
    description: 'A late capture on a still-valid order is accepted.',
  },
  {
    id: 'T-06',
    from: ['EXPIRED', 'CANCELLED'],
    to: 'UNCHANGED',
    actors: ['SYSTEM'],
    guards: ['always'],
    event: 'order.capture.suspended',
    ledger: ['P-14'],
    description: 'Capture on a closed order goes to suspense and is refunded.',
  },
  {
    id: 'T-07',
    from: ['CREATED'],
    to: 'EXPIRED',
    actors: ['SYSTEM'],
    guards: ['no_open_attempt'],
    event: 'order.expired',
    ledger: [],
    description: 'Seven-day link timer fires with no open payment attempt.',
  },
  {
    id: 'T-08',
    from: ['CREATED'],
    to: 'CANCELLED',
    actors: ['SELLER'],
    guards: ['always'],
    event: 'order.cancelled',
    ledger: [],
    description: 'Seller deactivates an unpaid link.',
  },
  {
    id: 'T-09',
    from: ['PAID_HELD'],
    to: 'SHIPPED',
    actors: ['SELLER'],
    guards: [
      'shipping_proof_complete',
      'no_open_dispute',
      'risk_hold_not_before_ship',
    ],
    event: 'order.shipped',
    ledger: [],
    description: 'Seller saves complete shipping proof.',
  },
  {
    id: 'T-10',
    from: ['PAID_HELD'],
    to: 'CANCELLED',
    actors: ['SELLER'],
    guards: ['always'],
    event: 'order.cancelled',
    ledger: ['P-04a'],
    description: 'Seller cancels a paid order before shipping; full refund.',
  },
  {
    id: 'T-11',
    from: ['PAID_HELD'],
    to: 'CANCELLED',
    actors: ['BUYER'],
    guards: ['buyer_cancel_window_open'],
    event: 'order.cancelled',
    ledger: ['P-04a'],
    description: 'Buyer cancels from day 5 when nothing was shipped.',
  },
  {
    id: 'T-12',
    from: ['PAID_HELD'],
    to: 'CANCELLED',
    actors: ['SYSTEM'],
    guards: ['no_shipping_proof'],
    event: 'order.cancelled',
    ledger: ['P-04a'],
    description: 'Ten-day auto-cancel with a full refund.',
  },
  {
    id: 'T-13',
    from: ['PAID_HELD'],
    to: 'CANCELLED',
    actors: ['OPS'],
    guards: ['two_approvers'],
    event: 'order.cancelled',
    ledger: ['P-04a'],
    description: 'Ops cancels for fraud or compliance with two approvers.',
  },
  {
    id: 'T-14',
    from: ['SHIPPED'],
    to: 'DELIVERED_PENDING',
    actors: ['SYSTEM'],
    guards: ['delivery_signal_present'],
    event: 'order.delivery.signalled',
    ledger: [],
    description: 'Carrier tracking reports delivered.',
  },
  {
    id: 'T-15',
    from: ['SHIPPED'],
    to: 'DELIVERED_PENDING',
    actors: ['SELLER'],
    guards: ['delivery_signal_present'],
    event: 'order.delivery.signalled',
    ledger: [],
    description: 'Seller declares proof of delivery.',
  },
  {
    id: 'T-16',
    from: ['SHIPPED'],
    to: 'DELIVERED_PENDING',
    actors: ['OPS'],
    guards: ['delivery_signal_present', 'two_approvers'],
    event: 'order.delivery.signalled',
    ledger: [],
    description: 'Ops records delivery evidence after manual review.',
  },
  {
    id: 'T-17',
    from: ['SHIPPED'],
    to: 'CONFIRMED',
    actors: ['BUYER'],
    guards: ['delivery_signal_present', 'buyer_confirmation_present'],
    event: 'order.delivery.signalled',
    additionalEvents: ['order.confirmed'],
    ledger: [],
    description: 'Buyer taps "It arrived" before any other delivery signal.',
  },
  {
    id: 'T-18',
    from: ['DELIVERED_PENDING'],
    to: 'CONFIRMED',
    actors: ['BUYER'],
    guards: ['buyer_confirmation_present'],
    event: 'order.confirmed',
    ledger: [],
    description: 'Buyer confirms receipt inside the five-day window.',
  },
  {
    id: 'T-19',
    from: ['DELIVERED_PENDING'],
    to: 'CONFIRMED',
    actors: ['SYSTEM'],
    guards: [
      'delivery_signal_present',
      'no_open_dispute',
      'risk_hold_not_before_release',
    ],
    event: 'order.confirmed',
    ledger: [],
    description: 'Five-day confirmation window closes with no dispute.',
  },
  {
    id: 'T-20',
    from: ['DELIVERED_PENDING'],
    to: 'UNCHANGED',
    actors: ['SYSTEM'],
    guards: ['risk_hold_is_before_release'],
    event: 'order.manual.review.required',
    ledger: [],
    description: 'Window closes while a release review is required; hold.',
  },
  {
    id: 'T-21',
    from: ['DELIVERED_PENDING'],
    to: 'CONFIRMED',
    actors: ['OPS'],
    guards: ['two_approvers'],
    event: 'order.confirmed',
    ledger: [],
    description: 'Ops clears the release hold.',
  },
  {
    id: 'T-22',
    from: ['SHIPPED', 'DELIVERED_PENDING'],
    to: 'DISPUTED',
    actors: ['BUYER'],
    guards: ['no_open_dispute'],
    event: 'order.disputed',
    ledger: [],
    description: 'Buyer reports a problem; release freezes and HELD stays.',
  },
  {
    id: 'T-23',
    from: ['CONFIRMED'],
    to: 'RELEASED',
    actors: ['SYSTEM'],
    guards: [
      'confirmed_event_present',
      'delivery_signal_present',
    ],
    event: 'order.released',
    ledger: ['P-02'],
    description: 'Partner accepts release; net to AVAILABLE, fee to revenue.',
  },
  {
    id: 'T-24',
    from: ['CONFIRMED'],
    to: 'UNCHANGED',
    actors: ['SYSTEM'],
    guards: ['always'],
    event: 'order.release.failed',
    ledger: [],
    description: 'Release instruction fails or times out; retried.',
  },
  {
    id: 'T-25',
    from: ['DISPUTED'],
    to: 'CONFIRMED',
    actors: ['BUYER'],
    guards: ['buyer_confirmation_present'],
    event: 'order.confirmed',
    ledger: [],
    description: 'Buyer withdraws the dispute by confirming receipt.',
  },
  {
    id: 'T-26',
    from: ['DISPUTED'],
    to: 'CONFIRMED',
    actors: ['OPS'],
    guards: [
      'two_approvers',
      'delivery_evidence_or_buyer_ack',
      'appeal_window_elapsed',
    ],
    event: 'order.confirmed',
    ledger: [],
    description: 'Dispute decision releases to the seller.',
  },
  {
    id: 'T-27',
    from: ['DISPUTED'],
    to: 'REFUNDED',
    actors: ['OPS'],
    guards: ['two_approvers', 'appeal_window_elapsed'],
    event: 'order.refunded',
    ledger: ['P-04a'],
    description: 'Dispute decision issues a full refund; no fee.',
  },
  {
    id: 'T-28',
    from: ['DISPUTED'],
    to: 'PARTIALLY_REFUNDED',
    actors: ['OPS'],
    guards: [
      'two_approvers',
      'refund_below_total',
      'delivery_evidence_or_buyer_ack',
      'appeal_window_elapsed',
    ],
    event: 'order.partially_refunded',
    ledger: ['P-05'],
    description: 'Dispute decision issues a partial refund and releases the rest.',
  },
  {
    id: 'T-29',
    from: ['PAID_HELD', 'SHIPPED', 'DELIVERED_PENDING', 'CONFIRMED'],
    to: 'REFUNDED',
    actors: ['OPS'],
    guards: ['two_approvers'],
    event: 'order.refunded',
    ledger: ['P-04a'],
    description: 'Ops forced refund for fraud, compliance or confirmed loss.',
  },
  {
    id: 'T-30',
    from: ['RELEASED', 'PARTIALLY_REFUNDED'],
    to: PARTIAL_OR_FULL,
    actors: ['SELLER'],
    guards: [
      'seller_available_covers_refund',
      'otp_verified',
      'refund_not_above_total',
    ],
    event: 'order.partially_refunded',
    ledger: ['P-12'],
    description: 'Seller issues a post-release refund from AVAILABLE.',
  },
  {
    id: 'T-31',
    from: ['RELEASED', 'PARTIALLY_REFUNDED'],
    to: PARTIAL_OR_FULL,
    actors: ['SYSTEM'],
    guards: ['chargeback_lost'],
    event: 'order.refunded',
    ledger: ['P-09b'],
    description: 'Lost chargeback reverses money from the seller.',
  },
];

export const TRANSITIONS_BY_ID: Readonly<Record<TransitionId, TransitionRule>> =
  Object.fromEntries(TRANSITIONS.map((rule) => [rule.id, rule])) as Record<
    TransitionId,
    TransitionRule
  >;

export interface TransitionResult {
  readonly transitionId: TransitionId;
  readonly from: OrderState | null;
  readonly to: OrderState;
  readonly actor: Actor;
  readonly event: OrderEvent;
  readonly additionalEvents: readonly OrderEvent[];
  readonly ledger: readonly PostingTemplate[];
  readonly nextVersion: number;
}

function targetOf(
  rule: TransitionRule,
  context: TransitionContext,
  from: OrderState | null,
): OrderState {
  if (rule.to === 'UNCHANGED') {
    if (from === null) {
      throw new InvalidTransitionError('null', 'UNCHANGED');
    }
    return from;
  }
  if (typeof rule.to === 'function') return rule.to(context);
  return rule.to;
}

function matchesFrom(rule: TransitionRule, from: OrderState | null): boolean {
  return rule.from === null
    ? from === null
    : rule.from.includes(from as OrderState);
}

/**
 * Apply one named transition. Throws before any side effect when the
 * transition is illegal, the actor is not allowed, or a guard is false.
 */
export function applyTransition(
  from: OrderState | null,
  transitionId: TransitionId,
  context: TransitionContext,
  currentVersion = 0,
): TransitionResult {
  const rule = TRANSITIONS_BY_ID[transitionId];
  if (rule === undefined) {
    throw new InvalidTransitionError(String(from), transitionId);
  }
  if (!matchesFrom(rule, from)) {
    throw new InvalidTransitionError(String(from), transitionId);
  }
  if (!rule.actors.includes(context.actor)) {
    throw new GuardFailedError('actor_not_allowed');
  }
  for (const guardName of rule.guards) {
    const guard = GUARDS[guardName];
    if (!guard(context)) {
      throw new GuardFailedError(guardName);
    }
  }
  return {
    transitionId: rule.id,
    from,
    to: targetOf(rule, context, from),
    actor: context.actor,
    event: rule.event,
    additionalEvents: rule.additionalEvents ?? [],
    ledger: rule.ledger,
    nextVersion: currentVersion + 1,
  };
}

/** All transitions that can start in a given state. */
export function transitionsFrom(state: OrderState): readonly TransitionRule[] {
  return TRANSITIONS.filter((rule) => matchesFrom(rule, state));
}

export function isTerminal(state: OrderState): boolean {
  return TERMINAL_STATES.includes(state);
}
