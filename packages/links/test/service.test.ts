import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  IdempotencyConflictError,
  InMemoryLinkRepository,
  LinkNotFoundError,
  LinkService,
  LinkStateError,
} from '../src/index.ts';
import type { CreateLinkRequest, ProhibitedGoodsRule, SellerEligibility } from '../src/index.ts';

const now = new Date('2026-01-10T09:00:00Z');
const l1: SellerEligibility = { level: 'L1', perOrderLimitMinor: 30_000 };
const l0: SellerEligibility = { level: 'L0', perOrderLimitMinor: 0 };

let sequence = 0;
function service(overrides: { prohibitedGoods?: ProhibitedGoodsRule[] } = {}): LinkService {
  sequence = 0;
  return new LinkService({
    repository: new InMemoryLinkRepository(),
    now: () => now,
    publicBaseUrl: 'https://wassla.example/p/',
    idFactory: () => `id-${String((sequence += 1)).padStart(20, '0')}`,
    pricingVersion: '2026-01',
    ...(overrides.prohibitedGoods ? { prohibitedGoods: overrides.prohibitedGoods } : {}),
  });
}

function request(overrides: Partial<CreateLinkRequest> = {}): CreateLinkRequest {
  return {
    title: "Huile d'olive 5L",
    goodsCategory: 'food',
    unitPriceMinor: 7_000,
    shippingMinor: 1_000,
    allowedCountries: ['FR', 'IT'],
    ...overrides,
  };
}

function create(svc: LinkService, overrides: Partial<CreateLinkRequest> = {}, key = 'key-1') {
  return svc.create({
    sellerId: 'seller-1',
    request: request(overrides),
    eligibility: l1,
    idempotencyKey: key,
  });
}

test('creating a link returns a draft with a public URL and the buyer total', async () => {
  const view = await create(service());

  assert.equal(view.link.status, 'DRAFT');
  assert.equal(view.link.sellerId, 'seller-1');
  assert.equal(view.buyerTotalMinor, 8_000);
  assert.match(view.publicUrl, /^https:\/\/wassla\.example\/p\/huile-d-olive-5l-/);
  assert.equal(view.link.pricingVersion, '2026-01');
});

test('a replay with the same key and body returns the first link', async () => {
  const svc = service();
  const first = await create(svc);
  const replay = await create(svc);

  assert.equal(replay.link.id, first.link.id);
});

test('the same key with a different body is a conflict (BR-SEC-08)', async () => {
  const svc = service();
  await create(svc);

  await assert.rejects(
    svc.create({
      sellerId: 'seller-1',
      request: request({ unitPriceMinor: 9_000 }),
      eligibility: l1,
      idempotencyKey: 'key-1',
    }),
    IdempotencyConflictError,
  );
});

test("another seller's link reads as not found, not forbidden (P2-011)", async () => {
  const svc = service();
  const view = await create(svc);

  await assert.rejects(svc.get('seller-2', view.link.id), LinkNotFoundError);
  await assert.rejects(svc.pause('seller-2', view.link.id), LinkNotFoundError);
  await assert.rejects(svc.cancel('seller-2', view.link.id), LinkNotFoundError);
});

test('the list is seller-scoped, newest first and paginated', async () => {
  const repository = new InMemoryLinkRepository();
  let clock = now;
  const svc = new LinkService({
    repository,
    now: () => clock,
    publicBaseUrl: 'https://wassla.example/p',
    idFactory: () => `id-${String((sequence += 1)).padStart(20, '0')}`,
    pricingVersion: '2026-01',
  });

  const first = await svc.create({
    sellerId: 'seller-1',
    request: request({ title: 'First item' }),
    eligibility: l1,
    idempotencyKey: 'k1',
  });
  clock = new Date(now.getTime() + 60_000);
  const second = await svc.create({
    sellerId: 'seller-1',
    request: request({ title: 'Second item' }),
    eligibility: l1,
    idempotencyKey: 'k2',
  });

  const page = await svc.list('seller-1', { limit: 1 });
  assert.equal(page.items.length, 1);
  assert.equal(page.items[0]?.link.id, second.link.id);
  assert.ok(page.nextCursor);

  const next = await svc.list('seller-1', { limit: 1, cursor: page.nextCursor ?? '' });
  assert.equal(next.items[0]?.link.id, first.link.id);

  assert.deepEqual((await svc.list('seller-2')).items, []);
});

test('activation publishes a draft once every P4-008 rule passes', async () => {
  const svc = service();
  const view = await create(svc);

  const active = await svc.activate('seller-1', view.link.id, l1);
  assert.equal(active.link.status, 'ACTIVE');
  assert.equal(active.link.version, 2);
});

test('an L0 seller may draft but cannot publish', async () => {
  const svc = service();

  // Drafting is allowed.
  const view = await create(svc, { unitPriceMinor: 7_000, shippingMinor: 1_000 });
  // Publishing is not.
  await assert.rejects(
    svc.activate('seller-1', view.link.id, l0),
    (error: unknown) =>
      error instanceof LinkStateError &&
      error.issues.some((issue) => issue.code === 'SELLER_NOT_ELIGIBLE'),
  );
});

test('a suspended seller cannot publish a link', async () => {
  const svc = service();
  const view = await create(svc, { unitPriceMinor: 7_000, shippingMinor: 1_000 });

  await assert.rejects(
    svc.activate('seller-1', view.link.id, {
      level: 'L1',
      perOrderLimitMinor: 30_000,
      suspended: true,
    }),
    (error: unknown) =>
      error instanceof LinkStateError &&
      error.issues.some((issue) => issue.code === 'SELLER_SUSPENDED'),
  );
});

test('a link above the per-order limit cannot be saved at all', async () => {
  const svc = service();

  await assert.rejects(
    create(svc, { unitPriceMinor: 29_001, shippingMinor: 1_000 }),
    (error: unknown) =>
      error instanceof LinkStateError && error.issues.some((issue) => issue.code === 'LIMIT_ORDER'),
  );
});

test('prohibited goods are refused at creation', async () => {
  const svc = service();

  await assert.rejects(
    create(svc, { title: 'Fusil de chasse' }),
    (error: unknown) =>
      error instanceof LinkStateError &&
      error.issues.some((issue) => issue.code === 'PROHIBITED_GOODS'),
  );
});

test('pause keeps the link, cancel disables it', async () => {
  const svc = service();
  const view = await create(svc);

  await svc.activate('seller-1', view.link.id, l1);
  const paused = await svc.pause('seller-1', view.link.id);
  assert.equal(paused.link.status, 'PAUSED');

  const cancelled = await svc.cancel('seller-1', view.link.id);
  assert.equal(cancelled.link.status, 'DISABLED');
});

test('a disabled link cannot be activated again', async () => {
  const svc = service();
  const view = await create(svc);
  await svc.cancel('seller-1', view.link.id);

  await assert.rejects(svc.activate('seller-1', view.link.id, l1), LinkStateError);
});

test('an active link past its expiry is expired by the sweep', async () => {
  const repository = new InMemoryLinkRepository();
  let clock = now;
  const svc = new LinkService({
    repository,
    now: () => clock,
    publicBaseUrl: 'https://wassla.example/p',
    idFactory: () => `id-${String((sequence += 1)).padStart(20, '0')}`,
    pricingVersion: '2026-01',
  });

  const view = await create(svc, { expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000) });
  await svc.activate('seller-1', view.link.id, l1);

  // Not due yet.
  assert.equal(await svc.expireDue(), 0);

  clock = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);
  assert.equal(await svc.expireDue(), 1);

  const after = await svc.get('seller-1', view.link.id);
  assert.equal(after.link.status, 'EXPIRED');
});

test('expiring one link leaves a link that is not due alone', async () => {
  const svc = service();
  const view = await create(svc, { expiresAt: new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000) });
  await svc.activate('seller-1', view.link.id, l1);

  const result = await svc.expire(view.link.id);
  assert.equal(result?.status, 'ACTIVE');
});

test('the prohibited list can be replaced from configuration', async () => {
  const svc = service({
    prohibitedGoods: [{ id: 'pilot', reason: 'not in the pilot', terms: ['huile'] }],
  });

  await assert.rejects(create(svc), LinkStateError);
});
