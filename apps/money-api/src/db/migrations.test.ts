import assert from 'node:assert/strict';
import { test } from 'node:test';
import { migrate, openDatabase } from './database.js';
import { MIGRATIONS } from './migrations.js';

const EXPECTED_TABLES = [
  'schema_migrations',
  'ledger_accounts',
  'ledger_postings',
  'ledger_lines',
  'idempotency_keys',
  'outbox',
  'orders',
  'order_events',
  'order_timers',
  'disputes',
  'chargebacks',
  'seller_settings',
  'topups',
  'fx_quotes',
  'payouts',
  'step_up_challenges',
  'cards',
  'card_authorizations',
  'card_refunds',
  'card_3ds_challenges',
  'passports',
  'linked_accounts',
  'qr_payments',
  'reconciliation_runs',
  'sandbox_reconciliation_offsets',
  'reconciliation_freezes',
  'reserve_holds',
];

test('a fresh database migrates from zero to the latest version', () => {
  const db = openDatabase(':memory:');

  const applied = db
    .prepare('SELECT version FROM schema_migrations ORDER BY version')
    .all() as Array<{ version: number }>;
  assert.deepEqual(
    applied.map((row) => row.version),
    MIGRATIONS.map((migration) => migration.version),
  );

  const tables = new Set(
    (
      db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
        )
        .all() as Array<{ name: string }>
    ).map((row) => row.name),
  );
  for (const table of EXPECTED_TABLES) {
    assert.equal(tables.has(table), true, `missing table ${table}`);
  }
});

test('running the migration gate twice is a no-op', () => {
  const db = openDatabase(':memory:');
  const before = db
    .prepare('SELECT version, name, applied_at FROM schema_migrations')
    .all();

  migrate(db);

  const after = db
    .prepare('SELECT version, name, applied_at FROM schema_migrations')
    .all();
  assert.deepEqual(after, before);
});
