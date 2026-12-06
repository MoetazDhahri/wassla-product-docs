import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  InMemoryShippingProofRepository,
  ShippingProofError,
  ShippingProofService,
  assertCompleteProof,
  proofVisibility,
} from '../src/index.ts';
import type { ShippingProof } from '../src/index.ts';

const now = new Date('2026-01-10T09:00:00Z');

function service(): { service: ShippingProofService; shipped: ShippingProof[] } {
  const shipped: ShippingProof[] = [];
  const serviceInstance = new ShippingProofService({
    repository: new InMemoryShippingProofRepository(),
    now: () => now,
    onShipped: (proof: ShippingProof) => {
      shipped.push(proof);
    },
  });
  return { service: serviceInstance, shipped };
}

const proof = {
  orderId: 'order-1',
  sellerId: 'seller-1',
  carrier: 'CTM',
  trackingNumber: 'TN-123',
  parcelPhotoId: 'file-parcel',
  receiptPhotoId: 'file-receipt',
};

test('the four items of BR-ORD-11 are required, and the missing one is named', () => {
  for (const field of ['carrier', 'trackingNumber', 'parcelPhotoId', 'receiptPhotoId'] as const) {
    assert.throws(
      () => assertCompleteProof({ ...proof, [field]: undefined }),
      (error: unknown) => error instanceof ShippingProofError && error.field === field,
      `${field} must be required`,
    );
  }

  // Whitespace is not a value.
  assert.throws(
    () => assertCompleteProof({ ...proof, carrier: '   ' }),
    (error: unknown) => error instanceof ShippingProofError && error.field === 'carrier',
  );
});

test('the first submission is version 1 and triggers the shipped hook once', async () => {
  const { service: svc, shipped } = service();

  const stored = await svc.submit(proof);

  assert.equal(stored.version, 1);
  assert.equal(stored.correctionReason, undefined);
  assert.equal(stored.supersedesVersion, undefined);
  assert.equal(shipped.length, 1);
  assert.equal(shipped[0]?.orderId, 'order-1');
});

test('a correction needs a reason, keeps the original and increments the version', async () => {
  const { service: svc, shipped } = service();
  await svc.submit(proof);

  await assert.rejects(svc.submit({ ...proof, trackingNumber: 'TN-456' }), ShippingProofError);

  const corrected = await svc.submit({
    ...proof,
    trackingNumber: 'TN-456',
    correctionReason: 'wrong label on the first parcel',
  });

  assert.equal(corrected.version, 2);
  assert.equal(corrected.supersedesVersion, 1);
  assert.equal(corrected.correctionReason, 'wrong label on the first parcel');

  const history = await svc.history('order-1');
  assert.equal(history.length, 2);
  assert.equal(history[0]?.trackingNumber, 'TN-123');
  assert.equal(history[0]?.version, 1);

  // The order was already shipped; a correction does not ship it again.
  assert.equal(shipped.length, 1);
});

test('the current proof is the newest version', async () => {
  const { service: svc } = service();
  await svc.submit(proof);
  await svc.submit({ ...proof, trackingNumber: 'TN-999', correctionReason: 'relabelled' });

  assert.equal((await svc.current('order-1'))?.trackingNumber, 'TN-999');
});

test('an order without a proof has no current proof', async () => {
  const { service: svc } = service();
  assert.equal(await svc.current('order-none'), undefined);
});

test('a version is written once: the repository refuses a duplicate', async () => {
  const repository = new InMemoryShippingProofRepository();
  const svc = new ShippingProofService({ repository, now: () => now });

  const stored = await svc.submit(proof);
  await assert.rejects(repository.append(stored), ShippingProofError);
});

test('visibility follows the three audiences of P4-009', () => {
  assert.deepEqual(proofVisibility('seller'), { canSee: true, full: true });
  assert.deepEqual(proofVisibility('ops'), { canSee: true, full: true });
  // The buyer sees a thumbnail, never the full receipt.
  assert.deepEqual(proofVisibility('buyer'), { canSee: true, full: false });
  assert.deepEqual(proofVisibility('other'), { canSee: false, full: false });
});

test('the trimmed values are stored without surrounding space', async () => {
  const { service: svc } = service();
  const stored = await svc.submit({ ...proof, carrier: '  CTM  ', trackingNumber: ' TN-1 ' });

  assert.equal(stored.carrier, 'CTM');
  assert.equal(stored.trackingNumber, 'TN-1');
});
