import { createHash, randomUUID } from 'node:crypto';
import { IdempotencyConflictError } from '@wassla/domain';
import type { Db } from '../db/database.js';

interface IdempotencyRow {
  request_fingerprint: string;
  status: string;
  response_status: number | null;
  response_body: string | null;
}

export interface IdempotentResult<T> {
  readonly value: T;
  readonly replayed: boolean;
}

/**
 * P1-007 / ADR-008. A state-changing request carries an Idempotency-Key.
 * The first run stores its response; a replay returns the same body and does
 * nothing. Reusing the key with a different fingerprint is a 409.
 */
export class IdempotencyStore {
  constructor(private readonly db: Db) {}

  execute<T>(
    scopeType: string,
    scopeId: string,
    key: string,
    fingerprint: string,
    work: () => T,
  ): IdempotentResult<T> {
    const row = this.db
      .prepare(
        `SELECT request_fingerprint, status, response_status, response_body
           FROM idempotency_keys
          WHERE scope_type = ? AND scope_id = ? AND key = ?`,
      )
      .get(scopeType, scopeId, key) as IdempotencyRow | undefined;

    if (row !== undefined) {
      if (row.request_fingerprint !== fingerprint) {
        throw new IdempotencyConflictError(key);
      }
      if (row.status === 'COMPLETED' && row.response_body !== null) {
        return {
          value: JSON.parse(row.response_body) as T,
          replayed: true,
        };
      }
    }

    const now = new Date().toISOString();
    if (row === undefined) {
      this.db
        .prepare(
          `INSERT INTO idempotency_keys
             (id, scope_type, scope_id, key, request_fingerprint, status, created_at)
           VALUES (?, ?, ?, ?, ?, 'IN_PROGRESS', ?)`,
        )
        .run(
          `idm_${randomUUID()}`,
          scopeType,
          scopeId,
          key,
          fingerprint,
          now,
        );
    }

    // The command owns its transaction(s). A failure leaves the key
    // IN_PROGRESS so a retry can run it again; a success is recorded after the
    // command commits, never inside its transaction.
    const value = work();
    this.db
      .prepare(
        `UPDATE idempotency_keys
            SET status = 'COMPLETED', response_status = 200,
                response_body = ?, completed_at = ?
          WHERE scope_type = ? AND scope_id = ? AND key = ?`,
      )
      .run(JSON.stringify(value), now, scopeType, scopeId, key);
    return { value, replayed: false };
  }
}

export function requestFingerprint(
  method: string,
  path: string,
  body: unknown,
): string {
  return createHash('sha256')
    .update(`${method}\n${path}\n${JSON.stringify(body ?? null)}`)
    .digest('hex');
}
