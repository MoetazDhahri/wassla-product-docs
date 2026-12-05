import { DatabaseSync } from 'node:sqlite';
import { MIGRATIONS } from './migrations.js';

export type Db = DatabaseSync;

/**
 * Open a SQLite database for the hackathon build and migrate it forward.
 *
 * The documented production database is PostgreSQL 17. This service keeps the
 * same tables and invariants but uses Node's built-in SQLite so the whole money
 * path runs with zero infrastructure on a demo laptop. The repository layer is
 * the only place that knows SQL.
 */
export function openDatabase(path = ':memory:'): Db {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON;');
  if (path !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }
  migrate(db);
  return db;
}

export function migrate(db: Db): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  for (const migration of MIGRATIONS) {
    const applied = db
      .prepare('SELECT version FROM schema_migrations WHERE version = ?')
      .get(migration.version);
    if (applied !== undefined) continue;

    db.exec('BEGIN IMMEDIATE;');
    try {
      db.exec(migration.sql);
      db.prepare(
        'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)',
      ).run(migration.version, migration.name, new Date().toISOString());
      db.exec('COMMIT;');
    } catch (error) {
      db.exec('ROLLBACK;');
      throw error;
    }
  }
}

/** Run a unit of work atomically. Nested calls use savepoints. */
const transactionDepth = new WeakMap<Db, number>();

export function withTransaction<T>(db: Db, work: () => T): T {
  const depth = transactionDepth.get(db) ?? 0;
  const savepoint = `sp_${depth}_${Date.now()}_${Math.floor(Math.random() * 1_000_000)}`;

  if (depth > 0) {
    db.exec(`SAVEPOINT ${savepoint};`);
    transactionDepth.set(db, depth + 1);
    try {
      const result = work();
      db.exec(`RELEASE ${savepoint};`);
      return result;
    } catch (error) {
      db.exec(`ROLLBACK TO ${savepoint};`);
      db.exec(`RELEASE ${savepoint};`);
      throw error;
    } finally {
      transactionDepth.set(db, depth);
    }
  }

  db.exec('BEGIN IMMEDIATE;');
  transactionDepth.set(db, 1);
  try {
    const result = work();
    db.exec('COMMIT;');
    return result;
  } catch (error) {
    db.exec('ROLLBACK;');
    throw error;
  } finally {
    transactionDepth.set(db, 0);
  }
}

