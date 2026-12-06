import test from 'node:test';
import assert from 'node:assert/strict';

import { bhsNotEnoughData, computeBhs, computeFrs, improvementPlan } from '../src/scores.ts';
import { HAMDI_BHS_INPUT, hamdiScores } from '../src/seed.ts';

test('the BHS worked example gives 80.87 and rounds to 81 Excellent', () => {
  const bhs = computeBhs(HAMDI_BHS_INPUT);
  assert.ok(Math.abs(bhs.rawScore - 80.87) < 0.02);
  assert.equal(bhs.score, 81);
  assert.equal(bhs.level, 'Excellent');
  assert.equal(bhs.partial, false);
  assert.equal(bhs.indicators.find((item) => item.key === 'I1')?.value.toFixed(1), '69.4');
  assert.equal(bhs.indicators.find((item) => item.key === 'I2')?.value, 100);
});

test('the FRS worked example gives 69.31 and rounds to 69 Strong', () => {
  const { frs } = hamdiScores();
  assert.ok(Math.abs(frs.rawScore - 69.31) < 0.02);
  assert.equal(frs.score, 69);
  assert.equal(frs.level, 'Strong');
  assert.equal(frs.partial, false);
});

test('missing indicators make the score partial and cap it at 59', () => {
  const bhs = computeBhs({
    ...HAMDI_BHS_INPUT,
    paymentsDue: 0,
    paymentsOnTime: 0,
  });
  assert.equal(bhs.partial, true);
  assert.ok(bhs.score <= 59);
  assert.equal(bhs.level, 'Improving');
  assert.deepEqual(bhs.missing, ['I4']);
});

test('not enough data names the missing weeks and transactions', () => {
  const result = bhsNotEnoughData({ weeks: 7, transactions: 29 });
  assert.equal(result.available, false);
  assert.ok(result.missing?.some((item) => item.includes('1 more week')));
  assert.ok(result.missing?.some((item) => item.includes('1 more transaction')));
});

test('the improvement plan excludes time and picks the two largest gaps', () => {
  const { frs } = hamdiScores();
  const plan = improvementPlan(frs, { exclude: ['R1'] });
  assert.equal(plan.length, 2);
  assert.ok(plan.every((item) => item.indicator !== 'R1'));
  assert.ok(plan[0]!.potentialPoints >= plan[1]!.potentialPoints);
  assert.ok(
    plan.every((item) => item.actions.every((action) => !/tax|legal|invest/i.test(action))),
  );
});
