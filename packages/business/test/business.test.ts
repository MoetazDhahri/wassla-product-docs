import test from 'node:test';
import assert from 'node:assert/strict';

import { AcademyService, ACADEMY_LESSONS } from '../src/academy.ts';
import { BooksService } from '../src/books.ts';
import { ConsentError, ConsentService } from '../src/consent.ts';
import { financingCards, simulateMonthlyPayment } from '../src/financing.ts';
import { GrowthService } from '../src/growth.ts';
import { InventoryService } from '../src/inventory.ts';
import { PassportService } from '../src/passport.ts';
import { HAMDI_SELLER_ID, NEW_SELLER_ID, seedDemo } from '../src/seed.ts';

const now = new Date('2026-03-15T12:00:00Z');

function seeded() {
  const books = new BooksService({ now: () => now });
  const seed = seedDemo(books, now);
  return { books, seed };
}

test('the demo seed creates Hamdi and a new seller with the expected shares', () => {
  const { books, seed } = seeded();
  assert.equal(seed.hamdiEntries, 40);
  assert.equal(seed.newSellerEntries, 3);
  const shares = books.gradeShares(HAMDI_SELLER_ID);
  assert.equal(shares.grade3.toFixed(2), '0.40');
  assert.equal(shares.grade2.toFixed(2), '0.35');
  assert.equal(shares.grade1.toFixed(2), '0.25');
  assert.equal(seed.scores.bhs.score, 81);
});

test('Passport refuses a new seller and issues Hamdi with 40/35/25 shares', () => {
  const { books } = seeded();
  const passports = new PassportService();
  const notEligible = passports.eligibility(NEW_SELLER_ID, books, now);
  assert.equal(notEligible.eligible, false);
  assert.ok(notEligible.missing.length > 0);

  const document = passports.issue({
    seller: {
      id: HAMDI_SELLER_ID,
      name: 'Hamdi Ben Ali',
      activityType: 'Food and agriculture',
      governorate: 'Sfax',
      initials: 'HB',
    },
    books,
    now,
    showScores: true,
    scores: seedScores(),
  });
  assert.match(document.fixedSentence, /not an official document/);
  assert.equal(document.fields.incomeShares[0]?.percent, 40);
  assert.equal(document.fields.incomeShares[1]?.percent, 35);
  assert.equal(document.fields.incomeShares[2]?.percent, 25);
  assert.equal(document.scoresVisible, true);
  assert.equal(passports.verify(document.id, document.hash, now).unchanged, true);
  assert.equal(passports.verify(document.id, 'bad', now).unchanged, false);
  const withdrawn = passports.withdraw(document.id, HAMDI_SELLER_ID);
  assert.equal(withdrawn.status, 'withdrawn');
});

function seedScores() {
  return seeded().seed.scores;
}

test('a consent needs step-up, expires in 30 days, and withdraws immediately', () => {
  const consent = new ConsentService({ now: () => now });
  const proof = {
    purpose: 'consent_share' as const,
    verifiedAt: new Date('2026-03-15T11:59:00Z'),
    expiresAt: new Date('2026-03-15T12:04:00Z'),
  };
  assert.throws(
    () =>
      consent.create({
        sellerId: 's1',
        recipient: 'Bank',
        fields: ['identity'],
        proof: { ...proof, purpose: 'withdrawal' as never },
      }),
    ConsentError,
  );
  const share = consent.create({
    sellerId: 's1',
    recipient: 'Bank',
    fields: ['identity', 'scores'],
    proof,
  });
  assert.equal(share.expiresAt.getTime(), now.getTime() + 30 * 86_400_000);
  assert.deepEqual(consent.access(share.id), ['identity', 'scores']);
  consent.withdraw(share.id, 's1');
  assert.throws(() => consent.access(share.id), ConsentError);
  assert.ok(consent.auditLog().some((entry) => entry.action === 'withdrawn'));
});

test('Academy recommends the weakest lesson and completion does not alter scores', () => {
  const { seed } = seeded();
  const academy = new AcademyService();
  const lesson = academy.recommend([seed.scores.bhs, seed.scores.frs]);
  assert.ok(lesson);
  assert.ok(ACADEMY_LESSONS.some((item) => item.id === lesson!.id));
  assert.ok(lesson!.durationSeconds <= 180);
  assert.equal(lesson!.nativeReview, 'pending');
  const progress = academy.complete(lesson!.id);
  assert.equal(progress.completed, true);
  assert.equal(seed.scores.bhs.score, 81);
});

test('Growth compares months, tracks goals and hides small peer groups', () => {
  const books = new BooksService({ now: () => now });
  books.createManualEntry({
    sellerId: 's1',
    type: 'income',
    category: 'INC-PROD',
    amountMinor: 100_000,
    currency: 'TND',
    occurredAt: new Date('2026-03-01T10:00:00Z'),
  });
  books.createManualEntry({
    sellerId: 's1',
    type: 'income',
    category: 'INC-PROD',
    amountMinor: 80_000,
    currency: 'TND',
    occurredAt: new Date('2026-02-01T10:00:00Z'),
  });
  const growth = new GrowthService(books, new InventoryService({ now: () => now }));
  const comparison = growth.monthComparison({
    sellerId: 's1',
    currency: 'TND',
    year: 2026,
    month: 3,
  });
  assert.equal(comparison.incomeDeltaMinor, 20_000);
  const goal = {
    id: 'g1',
    sellerId: 's1',
    metric: 'income' as const,
    targetMinor: 200_000,
    currency: 'TND' as const,
    start: new Date('2026-03-01T00:00:00Z'),
    end: new Date('2026-03-31T23:59:59Z'),
  };
  assert.equal(growth.goalProgress(goal).progress, 0.5);
  assert.equal(growth.peerComparison({ value: 1, peerAverage: 2, peerGroupSize: 9 }), undefined);
  assert.ok(growth.peerComparison({ value: 1, peerAverage: 2, peerGroupSize: 10 }));
});

test('financing cards hide without FRS and the simulator is an integer estimate', () => {
  assert.equal(financingCards('en', undefined).length, 0);
  const { seed } = seeded();
  const cards = financingCards('en', seed.scores.frs);
  assert.equal(cards.length, 2);
  assert.ok(cards.every((card) => card.disclaimer === 'not an offer'));
  const simulation = simulateMonthlyPayment({
    principalMinor: 100_000,
    months: 12,
    annualRateBps: 1200,
  });
  assert.equal(Number.isInteger(simulation.monthlyPaymentMinor), true);
  assert.equal(simulation.totalMinor, 112_000);
  assert.equal(simulation.monthlyPaymentMinor, 9334);
  assert.match(simulation.disclaimer, /not an offer/);
});
