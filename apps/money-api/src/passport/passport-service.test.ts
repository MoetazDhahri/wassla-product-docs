import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PassportNotEligibleError } from '@wassla/domain';
import { openDatabase } from '../db/database.js';
import { Clock, DURATION } from '../platform/clock.js';
import { PassportService } from './passport-service.js';

const SELLER = 'seller-hamdi';

function setup(): {
  passports: PassportService;
  db: ReturnType<typeof openDatabase>;
} {
  const db = openDatabase(':memory:');
  const clock = new Clock('ACCELERATED', new Date('2026-12-05T10:00:00Z'));
  return { passports: new PassportService(db, clock), db };
}

function seedReleasedOrders(
  db: ReturnType<typeof openDatabase>,
  count: number,
): void {
  const createdAt = new Date(
    Date.parse('2026-12-05T10:00:00Z') - DURATION.days(70),
  ).toISOString();
  const titles = ['Olive oil', 'Pottery', 'Textiles', 'Soap'];
  const insert = db.prepare(
    `INSERT INTO orders
       (id, public_ref, seller_id, state, version, item_title, unit_price_minor,
        quantity, shipping_minor, total_minor, currency, fee_minor, net_minor,
        refunded_minor, manual_review, risk_verdict, created_at, updated_at)
     VALUES (?, ?, ?, 'RELEASED', 1, ?, 7000, 1, 1000, 8000, 'EUR', 320,
             7680, 0, 'NONE', 'ALLOW', ?, ?)`,
  );
  for (let index = 0; index < count; index += 1) {
    insert.run(
      `ord_passport_${index}`,
      `PSP${String(index).padStart(6, '0')}`,
      SELLER,
      titles[index % titles.length]!,
      createdAt,
      createdAt,
    );
  }
}

test('no released orders means no Passport, unless the sandbox forces one', () => {
  const { passports } = setup();
  const eligibility = passports.eligibility(SELLER);
  assert.equal(eligibility.eligible, false);
  assert.equal(eligibility.missingWeeks, 8);
  assert.equal(eligibility.missingTransactions, 30);
  assert.throws(
    () => passports.generate(SELLER),
    PassportNotEligibleError,
  );

  const forced = passports.generate(SELLER, {
    force: true,
    displayName: 'Hamdi Ben Ali',
  });
  assert.equal(forced.versionNo, 1);
  assert.equal(forced.snapshot.transactions, 0);
});

test('35 transactions over 10 weeks produce a snapshot with 9 fields', () => {
  const { passports, db } = setup();
  seedReleasedOrders(db, 35);
  const eligibility = passports.eligibility(SELLER);
  assert.equal(eligibility.eligible, true);
  assert.equal(eligibility.activityWeeks, 10);
  assert.equal(eligibility.transactions, 35);

  const passport = passports.generate(SELLER, {
    displayName: 'Hamdi Ben Ali',
    activityType: 'olive_oil',
    governorate: 'Kef',
  });
  assert.equal(passport.status, 'VALID');
  assert.equal(passport.versionNo, 1);
  assert.match(passport.documentNumber, /^PAS-0001-[0-9A-F]{6}$/);
  assert.equal(passport.snapshot.transactions, 35);
  assert.ok(passport.snapshot.activityMonths >= 2);
  assert.equal(passport.snapshot.incomeByGrade[0]?.grade, 3);
  assert.equal(passport.snapshot.incomeByGrade[0]?.sharePercent, 100);
  assert.equal(passport.snapshot.topProducts.length, 3);
  assert.match(passport.snapshot.fixedSentence, /not an official document/);
  assert.equal(passport.includesScores, false);
  assert.equal(passport.contentSha256.length, 64);

  const html = passports.documentHtml(passport.id);
  assert.match(html, /Wassla Passport/);
  assert.match(html, /not an official document/);
  assert.match(html, new RegExp(passport.documentNumber));
});

test('a new version supersedes the old one and old codes still verify', () => {
  const { passports, db } = setup();
  seedReleasedOrders(db, 35);
  const first = passports.generate(SELLER, { displayName: 'Hamdi Ben Ali' });
  const second = passports.generate(SELLER, { displayName: 'Hamdi Ben Ali' });

  assert.equal(first.versionNo, 1);
  assert.equal(second.versionNo, 2);
  assert.equal(passports.get(first.id).status, 'SUPERSEDED');

  const publicView = passports.verify(first.verificationCode);
  assert.equal(publicView.status, 'SUPERSEDED');
  assert.equal(publicView.sellerInitials, 'HB');
  assert.equal('averageMonthlyIncomeMinor' in publicView, false);
  assert.equal('snapshot' in publicView, false);
  assert.equal(publicView.documentNumber, first.documentNumber);
});

test('withdrawing a Passport changes public verification', () => {
  const { passports, db } = setup();
  seedReleasedOrders(db, 35);
  const passport = passports.generate(SELLER, { displayName: 'Hamdi Ben Ali' });
  const withdrawn = passports.withdraw(passport.id);
  assert.equal(withdrawn.status, 'WITHDRAWN');
  assert.equal(passports.verify(passport.verificationCode).status, 'WITHDRAWN');
  assert.equal(passports.listForSeller(SELLER).length, 1);
});

test('the document escapes profile text', () => {
  const { passports } = setup();
  const passport = passports.generate(SELLER, {
    force: true,
    displayName: '<script>alert(1)</script>',
    governorate: 'Kef & <b>',
  });
  const html = passports.documentHtml(passport.id);
  assert.equal(html.includes('<script>'), false);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /Kef &amp;/);
});
