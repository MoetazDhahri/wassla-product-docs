import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  GUARDS,
  ORDER_STATES,
  TERMINAL_STATES,
  TRANSITIONS,
  TRANSITIONS_BY_ID,
  applyTransition,
  isTerminal,
  transitionsFrom,
  type OrderState,
  type TransitionContext,
  type TransitionResult,
} from './order-state.js';
import {
  GuardFailedError,
  InvalidTransitionError,
} from './errors.js';

/** A context that satisfies every guard, for table coverage only. */
const SATISFIED: TransitionContext = {
  actor: 'SYSTEM',
  linkActive: true,
  stockAvailable: true,
  noOpenAttempt: true,
  partnerSignatureValid: true,
  amountAndCurrencyMatch: true,
  partnerChargeUnseen: true,
  shippingProofComplete: true,
  deliverySignalPresent: true,
  buyerConfirmationPresent: true,
  deliveryEvidenceOrBuyerAck: true,
  confirmedEventPresent: true,
  noOpenDispute: true,
  riskHold: 'NONE',
  approverCount: 2,
  daysSincePayment: 100,
  appealWindowElapsed: true,
  cumulativeRefundMinor: 0,
  orderTotalMinor: 8000,
  sellerAvailableCoversRefund: true,
  otpVerified: true,
  chargebackLost: true,
};

function contextWith(overrides: Partial<TransitionContext>): TransitionContext {
  return { ...SATISFIED, ...overrides };
}

/** Satisfy the guards that are deliberately mutually exclusive with SATISFIED. */
function contextForRule(ruleId: string): TransitionContext {
  if (ruleId === 'T-12') {
    return contextWith({ actor: 'SYSTEM', shippingProofComplete: false });
  }
  if (ruleId === 'T-20') {
    return contextWith({ actor: 'SYSTEM', riskHold: 'REVIEW_BEFORE_RELEASE' });
  }
  return contextWith({ actor: TRANSITIONS_BY_ID[ruleId as keyof typeof TRANSITIONS_BY_ID].actors[0]! });
}

function expectedTarget(ruleId: string, context: TransitionContext): OrderState {
  const rule = TRANSITIONS_BY_ID[ruleId as keyof typeof TRANSITIONS_BY_ID];
  if (rule.to === 'UNCHANGED') {
    throw new Error('UNCHANGED has no single target');
  }
  if (typeof rule.to === 'function') return rule.to(context);
  return rule.to;
}

test('the table covers all 12 states and every rule is complete', () => {
  const seen = new Set<OrderState>();
  for (const rule of TRANSITIONS) {
    assert.ok(rule.event.length > 0, `${rule.id} has no event`);
    assert.ok(rule.guards.length > 0, `${rule.id} has no guard`);
    assert.ok(rule.actors.length > 0, `${rule.id} has no actor`);
    assert.ok(rule.description.length > 0, `${rule.id} has no description`);
    if (rule.from !== null) {
      for (const state of rule.from) seen.add(state);
    }
    for (const target of [rule.to]) {
      if (typeof target === 'string' && target !== 'UNCHANGED') seen.add(target);
    }
  }
  for (const state of ORDER_STATES) {
    assert.ok(seen.has(state), `${state} never appears in the transition table`);
  }
});

test('terminal states are marked and have no forward transition', () => {
  assert.deepEqual([...TERMINAL_STATES].sort(), ['CANCELLED', 'EXPIRED', 'REFUNDED']);
  for (const state of TERMINAL_STATES) {
    assert.equal(isTerminal(state), true);
    const forward = transitionsFrom(state).filter(
      (rule) => rule.to !== 'UNCHANGED',
    );
    assert.equal(forward.length, 0, `${state} has a forward transition`);
  }
  assert.equal(isTerminal('RELEASED'), false);
});

test('every allowed transition produces exactly one event and a target state', () => {
  for (const rule of TRANSITIONS) {
    const states: Array<OrderState | null> =
      rule.from === null ? [null] : [...rule.from];
    for (const from of states) {
      const result: TransitionResult = applyTransition(
        from,
        rule.id,
        contextForRule(rule.id),
      );
      assert.equal(result.transitionId, rule.id);
      assert.equal(result.event, rule.event);
      assert.ok(result.to === from || result.to !== null);
      assert.equal(result.nextVersion, 1);
      if (rule.to !== 'UNCHANGED') {
        assert.equal(result.to, expectedTarget(rule.id, SATISFIED));
      } else {
        assert.equal(result.to, from);
      }
    }
  }
});

test('every other state pair is refused', () => {
  for (const from of ORDER_STATES) {
    const reachable = new Set<OrderState>();
    for (const rule of transitionsFrom(from)) {
      const result = applyTransition(from, rule.id, contextForRule(rule.id));
      reachable.add(result.to);
    }
    for (const to of ORDER_STATES) {
      const allowed = TRANSITIONS.some((rule) => {
        if (rule.from === null || !rule.from.includes(from)) return false;
        if (rule.to === 'UNCHANGED') return to === from;
        if (typeof rule.to === 'function') {
          return rule.to(SATISFIED) === to;
        }
        return rule.to === to;
      });
      assert.equal(
        reachable.has(to),
        allowed,
        `reachability disagrees for ${from} -> ${to}`,
      );
    }
  }
});

test('an illegal transition is rejected before any event is written', () => {
  assert.throws(
    () => applyTransition('CREATED', 'T-23', contextWith({})),
    InvalidTransitionError,
  );
  assert.throws(
    () => applyTransition('RELEASED', 'T-02', contextWith({})),
    InvalidTransitionError,
  );
  assert.throws(
    () => applyTransition(null, 'T-02', contextWith({})),
    InvalidTransitionError,
  );
});

test('the actor must be allowed by the transition', () => {
  assert.throws(
    () => applyTransition('CREATED', 'T-02', contextWith({ actor: 'SELLER' })),
    GuardFailedError,
  );
  assert.throws(
    () => applyTransition('PAID_HELD', 'T-09', contextWith({ actor: 'BUYER' })),
    GuardFailedError,
  );
});

test('release is impossible without a CONFIRMED event and delivery signal', () => {
  assert.throws(
    () =>
      applyTransition(
        'CONFIRMED',
        'T-23',
        contextWith({ confirmedEventPresent: false }),
      ),
    /confirmed_event_present/,
  );
  assert.throws(
    () =>
      applyTransition(
        'CONFIRMED',
        'T-23',
        contextWith({ deliverySignalPresent: false }),
      ),
    /delivery_signal_present/,
  );
  const result = applyTransition('CONFIRMED', 'T-23', contextWith({}));
  assert.equal(result.to, 'RELEASED');
  assert.deepEqual(result.ledger, ['P-02']);
});

test('shipping needs all four proof items', () => {
  assert.throws(
    () =>
      applyTransition(
        'PAID_HELD',
        'T-09',
        contextWith({ actor: 'SELLER', shippingProofComplete: false }),
      ),
    /shipping_proof_complete/,
  );
});

test('buyer can cancel only from day 5', () => {
  const day4 = contextWith({ actor: 'BUYER', daysSincePayment: 4 });
  assert.throws(
    () => applyTransition('PAID_HELD', 'T-11', day4),
    /buyer_cancel_window_open/,
  );
  const day5 = applyTransition(
    'PAID_HELD',
    'T-11',
    contextWith({ actor: 'BUYER', daysSincePayment: 5 }),
  );
  assert.equal(day5.to, 'CANCELLED');
});

test('partial refund releases the rest and full refund ends REFUNDED', () => {
  const partial = applyTransition(
    'DISPUTED',
    'T-28',
    contextWith({ actor: 'OPS', cumulativeRefundMinor: 2000 }),
  );
  assert.equal(partial.to, 'PARTIALLY_REFUNDED');

  const full = applyTransition(
    'PARTIALLY_REFUNDED',
    'T-30',
    contextWith({
      actor: 'SELLER',
      cumulativeRefundMinor: 8000,
      orderTotalMinor: 8000,
    }),
  );
  assert.equal(full.to, 'REFUNDED');
});

test('every guard is a function and no guard name is orphaned', () => {
  for (const rule of TRANSITIONS) {
    for (const name of rule.guards) {
      assert.equal(typeof GUARDS[name], 'function', `${rule.id}: ${name}`);
    }
  }
});
