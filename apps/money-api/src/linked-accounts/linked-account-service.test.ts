import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDatabase } from '../db/database.js';
import { Clock } from '../platform/clock.js';
import { LinkedAccountService } from './linked-account-service.js';

function setup(): { accounts: LinkedAccountService; db: ReturnType<typeof openDatabase> } {
  const db = openDatabase(':memory:');
  const clock = new Clock('ACCELERATED', new Date('2026-12-05T10:00:00Z'));
  return { accounts: new LinkedAccountService(db, clock), db };
}

const SELLER = 'seller-hamdi';
const RIB = 'TN59 1234 5678 9012 3456 7890';

test('a linked account keeps only the last four RIB characters', () => {
  const { accounts, db } = setup();
  const account = accounts.add(SELLER, {
    bankName: 'BIAT',
    rib: RIB,
    holderName: 'Hamdi Ben Ali',
  });
  assert.equal(account.status, 'PENDING');
  assert.equal(account.ribLast4, '7890');
  assert.equal(JSON.stringify(account).includes('1234 5678'), false);
  const rows = db.prepare('SELECT * FROM linked_accounts').all() as Array<
    Record<string, unknown>
  >;
  assert.equal(rows[0]?.['rib_last4'], '7890');
  assert.equal('rib' in (rows[0] ?? {}), false);
});

test('an account can be verified or rejected by name match', () => {
  const { accounts } = setup();
  const verified = accounts.add(SELLER, {
    bankName: 'BIAT',
    rib: RIB,
    holderName: 'Hamdi Ben Ali',
  });
  assert.equal(accounts.verify(verified.id, 'MATCH').status, 'VERIFIED');
  assert.equal(accounts.get(verified.id).nameMatch, 'MATCH');

  const rejected = accounts.add(SELLER, {
    bankName: 'Amen',
    rib: 'TN59 0000 1111 2222 3333 4444',
    holderName: 'Other Person',
  });
  assert.equal(accounts.reject(rejected.id).status, 'REJECTED');
  assert.equal(accounts.list(SELLER).length, 2);
});

test('invalid linked-account input is refused', () => {
  const { accounts } = setup();
  assert.throws(() =>
    accounts.add(SELLER, { bankName: '', rib: RIB, holderName: 'Hamdi' }),
  );
  assert.throws(() =>
    accounts.add(SELLER, { bankName: 'BIAT', rib: '123', holderName: 'Hamdi' }),
  );
});
