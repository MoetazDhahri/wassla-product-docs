import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { restoreDatabase, snapshotDatabase } from './snapshot.js';

test('a database snapshot can be restored', () => {
  const directory = mkdtempSync(join(tmpdir(), 'wassla-snapshot-'));
  const database = join(directory, 'demo.db');
  writeFileSync(database, 'before');

  const snapshot = snapshotDatabase(database, directory, new Date('2026-12-05T10:00:00Z'));
  assert.match(snapshot, /wassla-2026-12-05T10-00-00-000Z\.db$/);

  writeFileSync(database, 'after');
  restoreDatabase(database, snapshot);
  assert.equal(readFileSync(database, 'utf8'), 'before');
});

test('an in-memory database cannot be snapshotted', () => {
  assert.throws(() => snapshotDatabase(':memory:'));
});
