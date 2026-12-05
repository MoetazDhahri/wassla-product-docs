import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_EXPIRY_DAYS,
  LinkValidationError,
  activateLink,
  availableQuantity,
  checkLink,
  createPaymentLink,
  disableLink,
  effectiveStatus,
  isPayable,
  isReusable,
  isUnguessableId,
  linkTotalMinor,
  orderTotalMinor,
  pauseLink,
} from '../src/index.ts';
import type { CreateLinkInput, PaymentLink } from '../src/index.ts';

const DAY = 24 * 60 * 60 * 1_000;
const now = new Date('2026-01-10T09:00:00Z');
const publicId = 'dGhpcy1pcy1hLTEyOC1iaXQtaWQ';

function input(overrides: Partial<CreateLinkInput> = {}): CreateLinkInput {
  return {
    id: publicId,
    sellerId: 'seller-1',
    slug: 'huile-olive-5l',
    title: "Huile d'olive 5 litres",
    goodsCategory: 'food',
    unitPriceMinor: 7_000,
    shippingMinor: 1_000,
    allowedCountries: ['FR', 'IT', 'DE'],
    pricingVersion: '2026-01',
    now,
    ...overrides,
  };
}

function activeLink(overrides: Partial<CreateLinkInput> = {}): PaymentLink {
  return activateLink(createPaymentLink(input(overrides)), now);
}

test('a new link is a private draft with stock and a UTC expiry (BR-ORD-01)', () => {
  const link = createPaymentLink(input());

  assert.equal(link.status, 'DRAFT');
  assert.equal(link.quantityRemaining, link.quantityTotal);
  assert.equal(link.quantityTotal, 1);
  assert.equal(link.currency, 'EUR');
  assert.equal(link.receiveCurrency, 'EUR');
  assert.equal(link.version, 1);
  assert.equal(link.expiresAt.getTime(), now.getTime() + DEFAULT_EXPIRY_DAYS * DAY);
  assert.equal(link.expiresAt.toISOString(), '2026-01-17T09:00:00.000Z');
});

test('money is stored as integer minor units, never as a decimal (non-negotiable 2)', () => {
  const link = createPaymentLink(input());

  assert.equal(Number.isInteger(link.unitPriceMinor), true);
  assert.equal(Number.isInteger(link.shippingMinor), true);
  assert.equal(link.unitPriceMinor, 7_000);
  assert.equal(link.shippingMinor, 1_000);
});

test('quantity 1 is single-use; above 1 the link is reusable (BR-ORD-13)', () => {
  assert.equal(isReusable(createPaymentLink(input({ quantityTotal: 1 }))), false);
  assert.equal(isReusable(createPaymentLink(input({ quantityTotal: 3 }))), true);

  const reusable = createPaymentLink(input({ quantityTotal: 3 }));
  assert.equal(reusable.quantityRemaining, 3);
});

test('the order total is price × quantity + shipping (BR-ORD-10)', () => {
  const link = createPaymentLink(input({ unitPriceMinor: 7_000, shippingMinor: 1_000 }));

  // The €80.00 fixture of BL03 §1.4: €70 goods plus €10 shipping.
  assert.equal(orderTotalMinor(link, 1), 8_000);
  assert.equal(linkTotalMinor(link), 8_000);

  const batch = createPaymentLink(
    input({ unitPriceMinor: 2_333, shippingMinor: 850, quantityTotal: 3 }),
  );
  assert.equal(orderTotalMinor(batch, 3), 7_849);
});

test('the link states cycle through DRAFT, ACTIVE, PAUSED and DISABLED', () => {
  const draft = createPaymentLink(input());
  const active = activateLink(draft, now);
  assert.equal(active.status, 'ACTIVE');
  assert.equal(active.version, 2);

  const paused = pauseLink(active, now);
  assert.equal(paused.status, 'PAUSED');

  const resumed = activateLink(paused, now);
  assert.equal(resumed.status, 'ACTIVE');

  const disabled = disableLink(resumed, now);
  assert.equal(disabled.status, 'DISABLED');
  assert.throws(() => disableLink(disabled, now), LinkValidationError);
});

test('an ACTIVE link past its expiry reads as EXPIRED before any timer writes it', () => {
  const link = activeLink({ expiresAt: new Date(now.getTime() + 2 * DAY) });
  assert.equal(effectiveStatus(link, now), 'ACTIVE');
  assert.equal(effectiveStatus(link, new Date(now.getTime() + 3 * DAY)), 'EXPIRED');
});

test('an expired or sold-out link cannot be activated', () => {
  const draft = createPaymentLink(input({ expiresAt: new Date(now.getTime() + 2 * DAY) }));
  assert.throws(() => activateLink(draft, new Date(now.getTime() + 3 * DAY)), LinkValidationError);

  const soldOut = { ...createPaymentLink(input()), quantityRemaining: 0 };
  assert.throws(() => activateLink(soldOut, now), LinkValidationError);
});

test('the checkout guard follows BL12 §5 order', () => {
  const link = activeLink({ quantityTotal: 3, allowedCountries: ['FR'] });

  assert.equal(checkLink(undefined, { now }), 'LINK_NOT_FOUND');
  assert.equal(checkLink(createPaymentLink(input()), { now }), 'LINK_NOT_FOUND');
  assert.equal(checkLink(pauseLink(link, now), { now }), 'LINK_PAUSED');
  assert.equal(checkLink(link, { now: new Date(now.getTime() + 8 * DAY) }), 'LINK_EXPIRED');
  assert.equal(checkLink({ ...link, quantityRemaining: 0 }, { now }), 'OUT_OF_STOCK');
  assert.equal(checkLink(link, { now, country: 'DE' }), 'COUNTRY_NOT_SERVED');
  assert.equal(checkLink(link, { now, country: 'FR' }), 'OK');
  assert.equal(checkLink(disableLink(link, now), { now }), 'LINK_NOT_FOUND');
});

test('isPayable is true only when every guard passes', () => {
  const link = activeLink({ quantityTotal: 2, allowedCountries: ['FR', 'IT'] });

  assert.equal(isPayable(link, now, 'FR'), true);
  assert.equal(isPayable(link, now, 'DE'), false);
  assert.equal(isPayable(link, new Date(now.getTime() + 8 * DAY), 'FR'), false);
});

test('link validation refuses each invalid field with its name', () => {
  const cases: Array<[Partial<CreateLinkInput>, string]> = [
    [{ title: 'ab' }, 'title'],
    [{ title: 'x'.repeat(81) }, 'title'],
    [{ description: 'x'.repeat(501) }, 'description'],
    [{ refundPolicyText: 'x'.repeat(301) }, 'refundPolicyText'],
    [{ unitPriceMinor: 99 }, 'unitPriceMinor'],
    [{ unitPriceMinor: 10.5 }, 'unitPriceMinor'],
    [{ quantityTotal: 0 }, 'quantityTotal'],
    [{ quantityTotal: 1_000 }, 'quantityTotal'],
    [{ allowedCountries: [] }, 'allowedCountries'],
    [{ allowedCountries: ['US' as never] }, 'allowedCountries'],
    [{ expiresAt: new Date(now.getTime() + 31 * DAY) }, 'expiresAt'],
    [{ expiresAt: new Date(now.getTime() + 12 * 60 * 60 * 1_000) }, 'expiresAt'],
    [{ expiresAt: new Date(now.getTime() - DAY) }, 'expiresAt'],
    [{ id: 'short' }, 'id'],
    [{ imageFileIds: ['1', '2', '3', '4', '5', '6'] }, 'imageFileIds'],
    [{ sellerId: '' }, 'sellerId'],
    [{ goodsCategory: '' }, 'goodsCategory'],
    [{ pricingVersion: '' }, 'pricingVersion'],
  ];

  for (const [overrides, field] of cases) {
    assert.throws(
      () => createPaymentLink(input(overrides)),
      (error: unknown) => error instanceof LinkValidationError && error.field === field,
      `${JSON.stringify(overrides)} must fail on ${field}`,
    );
  }
});

test('an order quantity above the remaining stock is refused', () => {
  const link = activeLink({ quantityTotal: 2 });
  assert.throws(() => orderTotalMinor(link, 3), LinkValidationError);
  assert.throws(() => orderTotalMinor(link, 0), LinkValidationError);

  // A link cannot price an order for units it has already sold.
  const partlySold = { ...link, quantityRemaining: 1 };
  assert.throws(() => orderTotalMinor(partlySold, 2), LinkValidationError);
  assert.equal(orderTotalMinor(partlySold, 1), 8_000);
  assert.equal(availableQuantity(partlySold), 1);
  // The worst-case total for the creation-time limit check is unaffected.
  assert.equal(linkTotalMinor(partlySold), 15_000);
});

test('duplicate served countries are collapsed', () => {
  const link = createPaymentLink(input({ allowedCountries: ['FR', 'FR', 'IT'] }));
  assert.deepEqual(link.allowedCountries, ['FR', 'IT']);
});

test('a public id needs at least 128 bits of randomness (BR-CHK-01)', () => {
  assert.equal(isUnguessableId(publicId), true);
  assert.equal(isUnguessableId('1'), false);
  assert.equal(isUnguessableId('short'), false);
  assert.equal(isUnguessableId('has spaces in it and is long'), false);
  assert.equal(isUnguessableId('x'.repeat(22)), true);
});

test("the seller's receiving currency is snapshotted and never changes the buyer price", () => {
  const link = createPaymentLink(input({ receiveCurrency: 'TND' }));

  assert.equal(link.receiveCurrency, 'TND');
  assert.equal(link.currency, 'EUR');
  assert.equal(orderTotalMinor(link, 1), 8_000);
});
