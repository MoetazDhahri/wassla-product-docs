import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  OtpExpiredError,
  OtpInvalidError,
  StepUpRequiredError,
} from '@wassla/domain';
import { openDatabase } from '../db/database.js';
import { Clock, DURATION } from './clock.js';
import { StepUpService } from './step-up.js';

const SELLER = 'seller-hamdi';

function setup(): { stepUp: StepUpService; clock: Clock } {
  const db = openDatabase(':memory:');
  const clock = new Clock('ACCELERATED', new Date('2026-12-05T10:00:00Z'));
  return { stepUp: new StepUpService(db, clock), clock };
}

test('a correct code verifies and the challenge is single-use', () => {
  const { stepUp } = setup();
  const { challenge, code } = stepUp.request(SELLER, 'PAYOUT');
  assert.match(code, /^\d{6}$/);
  assert.equal(challenge.status, 'PENDING');

  assert.throws(() => stepUp.verify(challenge.id, '000000'), OtpInvalidError);
  const verified = stepUp.verify(challenge.id, code);
  assert.equal(verified.status, 'VERIFIED');

  assert.doesNotThrow(() => stepUp.assertVerified(challenge.id, 'PAYOUT'));
  assert.throws(
    () => stepUp.assertVerified(challenge.id, 'PAYOUT'),
    StepUpRequiredError,
  );
});

test('a challenge expires after five minutes', () => {
  const { stepUp, clock } = setup();
  const { challenge, code } = stepUp.request(SELLER, 'PAYOUT');
  clock.advanceDomain(DURATION.minutes(5) + 1000);
  assert.throws(() => stepUp.verify(challenge.id, code), OtpExpiredError);
});

test('five wrong codes expire the challenge', () => {
  const { stepUp } = setup();
  const { challenge } = stepUp.request(SELLER, 'PAYOUT');
  for (let attempt = 0; attempt < 5; attempt += 1) {
    assert.throws(
      () => stepUp.verify(challenge.id, '999999'),
      OtpInvalidError,
    );
  }
  assert.equal(stepUp.get(challenge.id).status, 'EXPIRED');
});

test('a challenge is bound to one purpose', () => {
  const { stepUp } = setup();
  const { challenge, code } = stepUp.request(SELLER, 'PAYOUT');
  stepUp.verify(challenge.id, code);
  assert.throws(
    () => stepUp.assertVerified(challenge.id, 'REFUND'),
    StepUpRequiredError,
  );
});

test('requiring a missing challenge fails closed', () => {
  const { stepUp } = setup();
  assert.throws(
    () => stepUp.assertVerified(undefined, 'PAYOUT'),
    StepUpRequiredError,
  );
});
