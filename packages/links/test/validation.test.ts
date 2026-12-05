import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  DEFAULT_PROHIBITED_GOODS,
  canActivateLink,
  collectLinkIssues,
  findProhibitedGoods,
  primaryIssueReason,
} from '../src/index.ts';
import { createPaymentLink } from '../src/index.ts';
import type { CreateLinkInput, PaymentLink, ProhibitedGoodsRule } from '../src/index.ts';

const now = new Date('2026-01-10T09:00:00Z');
const publicId = 'dGhpcy1pcy1hLTEyOC1iaXQtaWQ';

function link(overrides: Partial<CreateLinkInput> = {}): PaymentLink {
  return createPaymentLink({
    id: publicId,
    sellerId: 'seller-1',
    slug: 'huile-olive-5l',
    title: "Huile d'olive 5 litres",
    goodsCategory: 'food',
    unitPriceMinor: 7_000,
    shippingMinor: 1_000,
    allowedCountries: ['FR'],
    pricingVersion: '2026-01',
    now,
    ...overrides,
  });
}

const l1 = { level: 'L1' as const, perOrderLimitMinor: 30_000 };

test('an L0 seller cannot publish a link that can receive payment', () => {
  const issues = collectLinkIssues(link(), {
    eligibility: { level: 'L0', perOrderLimitMinor: 0 },
  });

  assert.equal(
    issues.some((issue) => issue.code === 'SELLER_NOT_ELIGIBLE'),
    true,
  );
  assert.equal(
    canActivateLink(link(), { eligibility: { level: 'L0', perOrderLimitMinor: 0 } }),
    false,
  );
});

test('an L1 seller below every limit may activate the link', () => {
  assert.deepEqual(collectLinkIssues(link(), { eligibility: l1 }), []);
  assert.equal(canActivateLink(link(), { eligibility: l1 }), true);
});

test('the per-order limit is inclusive (BR-KYC-04, BL03 L-2)', () => {
  // €290 goods + €10 shipping = €300.00, exactly the L1 limit.
  const atLimit = link({ unitPriceMinor: 29_000, shippingMinor: 1_000 });
  assert.deepEqual(collectLinkIssues(atLimit, { eligibility: l1 }), []);

  const overLimit = link({ unitPriceMinor: 29_001, shippingMinor: 1_000 });
  const issues = collectLinkIssues(overLimit, { eligibility: l1 });
  assert.equal(issues[0]?.code, 'LIMIT_ORDER');
  assert.equal(issues[0]?.field, 'total');
});

test('the limit uses price × quantity + shipping, not the unit price', () => {
  const three = link({ unitPriceMinor: 9_000, shippingMinor: 1_000, quantityTotal: 3 });
  // 3 × €90 + €10 = €280, within L1; the unit price alone would look fine too.
  assert.deepEqual(collectLinkIssues(three, { eligibility: l1 }), []);

  const four = link({ unitPriceMinor: 9_000, shippingMinor: 1_000, quantityTotal: 4 });
  // 4 × €90 + €10 = €370, over L1.
  assert.equal(collectLinkIssues(four, { eligibility: l1 })[0]?.code, 'LIMIT_ORDER');
});

test('prohibited goods are refused by title, description or category', () => {
  const byTitle = link({ title: 'Fusil de chasse' });
  assert.equal(findProhibitedGoods(byTitle)?.id, 'weapons');

  const byDescription = link({
    title: 'Sac cuir',
    description: 'Une réplique de marque, jamais portée',
  });
  assert.equal(findProhibitedGoods(byDescription)?.id, 'counterfeit');

  const byCategory = link({ title: 'Coffret surprise', goodsCategory: 'gambling' });
  assert.equal(findProhibitedGoods(byCategory)?.id, 'gambling');

  const clean = link();
  assert.equal(findProhibitedGoods(clean), undefined);
});

test('matching is case-insensitive', () => {
  assert.equal(findProhibitedGoods(link({ title: 'PISTOLET de collection' }))?.id, 'weapons');
});

test('latin terms match whole words, so a cashmere jumper is not "cash-like"', () => {
  const cashRule: ProhibitedGoodsRule = {
    id: 'cash-like',
    reason: 'cash',
    terms: ['cash'],
  };

  assert.equal(findProhibitedGoods(link({ title: 'Pull en cachemire' }), [cashRule]), undefined);
  assert.equal(findProhibitedGoods(link({ title: 'Lot de cash' }), [cashRule])?.id, 'cash-like');
});

test('Ops can replace the prohibited list without a code change', () => {
  const custom: ProhibitedGoodsRule[] = [
    { id: 'custom', reason: 'Olive oil is paused for this pilot', terms: ['huile'] },
  ];

  assert.equal(findProhibitedGoods(link(), custom)?.id, 'custom');
  // The default list would not block olive oil.
  assert.equal(findProhibitedGoods(link()), undefined);

  const issues = collectLinkIssues(link(), { eligibility: l1, prohibitedGoods: custom });
  assert.equal(issues[0]?.code, 'PROHIBITED_GOODS');
  assert.match(issues[0]?.reason ?? '', /custom/);
});

test('a country outside France, Italy and Germany is refused', () => {
  const abroad = link();
  const tampered: PaymentLink = {
    ...abroad,
    allowedCountries: ['ES' as never],
  };

  const issues = collectLinkIssues(tampered, { eligibility: l1 });
  assert.equal(issues[0]?.code, 'COUNTRY_NOT_SERVED');
  assert.equal(issues[0]?.field, 'countries');
});

test('every blocking reason is collected, not just the first', () => {
  const bad = link({ title: 'Pistolet', unitPriceMinor: 40_000, goodsCategory: 'weapons' });

  const issues = collectLinkIssues(bad, {
    eligibility: { level: 'L0', perOrderLimitMinor: 30_000 },
  });

  assert.deepEqual(
    issues.map((issue) => issue.code),
    ['PROHIBITED_GOODS', 'LIMIT_ORDER', 'SELLER_NOT_ELIGIBLE'],
  );
  assert.equal(primaryIssueReason(bad, { eligibility: l1 })?.startsWith('weapons:'), true);
});

test('each issue names the field to highlight and a translation key', () => {
  const issues = collectLinkIssues(link({ unitPriceMinor: 50_000 }), { eligibility: l1 });

  assert.equal(issues.length, 1);
  assert.equal(issues[0]?.field, 'total');
  assert.equal(issues[0]?.messageKey, 'error.limit_order');
});

test('the default rule list covers the groups of BL12 section 9.2', () => {
  assert.deepEqual(DEFAULT_PROHIBITED_GOODS.map((rule) => rule.id).sort(), [
    'adult',
    'cash-like',
    'counterfeit',
    'crypto',
    'gambling',
    'medicines',
    'protected-wildlife',
    'weapons',
  ]);
});
