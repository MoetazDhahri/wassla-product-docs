import { randomUUID } from 'node:crypto';
import { NotFoundError, ValidationError } from '@wassla/domain';
import { withTransaction, type Db } from '../db/database.js';
import { emitOutbox } from '../orders/events.js';
import type { Clock } from '../platform/clock.js';

export interface LinkedAccountRecord {
  readonly id: string;
  readonly sellerId: string;
  readonly bankName: string;
  readonly ribLast4: string;
  readonly holderName: string;
  readonly currency: 'EUR' | 'TND';
  readonly status: 'PENDING' | 'VERIFIED' | 'REJECTED';
  readonly nameMatch: 'UNKNOWN' | 'MATCH' | 'MISMATCH' | 'MANUAL_OK';
  readonly createdAt: string;
  readonly verifiedAt: string | null;
}

interface LinkedAccountRow {
  id: string;
  seller_id: string;
  bank_name: string;
  rib_last4: string;
  holder_name: string;
  currency: 'EUR' | 'TND';
  status: 'PENDING' | 'VERIFIED' | 'REJECTED';
  name_match: 'UNKNOWN' | 'MATCH' | 'MISMATCH' | 'MANUAL_OK';
  created_at: string;
  verified_at: string | null;
}

function map(row: LinkedAccountRow): LinkedAccountRecord {
  return {
    id: row.id,
    sellerId: row.seller_id,
    bankName: row.bank_name,
    ribLast4: row.rib_last4,
    holderName: row.holder_name,
    currency: row.currency,
    status: row.status,
    nameMatch: row.name_match,
    createdAt: row.created_at,
    verifiedAt: row.verified_at,
  };
}

/**
 * S-21 linked accounts. This is the gap ticket from the P1 backlog. Only the
 * last four RIB characters and the holder name are stored; the full RIB belongs
 * to P2's payout-account module and is never duplicated here.
 */
export class LinkedAccountService {
  constructor(
    private readonly db: Db,
    private readonly clock: Clock,
  ) {}

  add(
    sellerId: string,
    input: {
      bankName: string;
      rib: string;
      holderName: string;
      currency?: 'EUR' | 'TND';
    },
  ): LinkedAccountRecord {
    const rib = input.rib.replace(/\s+/g, '');
    if (rib.length < 8) {
      throw new ValidationError('the RIB is too short');
    }
    if (input.bankName.trim() === '' || input.holderName.trim() === '') {
      throw new ValidationError('bankName and holderName are required');
    }
    return withTransaction(this.db, () => {
      const now = this.clock.now();
      const id = `lnk_${randomUUID()}`;
      this.db
        .prepare(
          `INSERT INTO linked_accounts
             (id, seller_id, bank_name, rib_last4, holder_name, currency,
              status, name_match, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'PENDING', 'UNKNOWN', ?)`,
        )
        .run(
          id,
          sellerId,
          input.bankName,
          rib.slice(-4),
          input.holderName,
          input.currency ?? 'EUR',
          now.toISOString(),
        );
      emitOutbox(this.db, {
        eventType: 'linked_account.added',
        aggregateType: 'LINKED_ACCOUNT',
        aggregateId: id,
        aggregateVersion: 0,
        payload: { sellerId, bankName: input.bankName, ribLast4: rib.slice(-4) },
        occurredAt: now,
      });
      return this.get(id);
    });
  }

  list(sellerId: string): readonly LinkedAccountRecord[] {
    const rows = this.db
      .prepare(
        'SELECT * FROM linked_accounts WHERE seller_id = ? ORDER BY created_at DESC',
      )
      .all(sellerId) as unknown as LinkedAccountRow[];
    return rows.map(map);
  }

  get(id: string): LinkedAccountRecord {
    const row = this.db
      .prepare('SELECT * FROM linked_accounts WHERE id = ?')
      .get(id) as unknown as LinkedAccountRow | undefined;
    if (row === undefined) throw new NotFoundError(`linked account ${id}`);
    return map(row);
  }

  verify(
    id: string,
    nameMatch: 'MATCH' | 'MISMATCH' | 'MANUAL_OK' = 'MATCH',
  ): LinkedAccountRecord {
    return withTransaction(this.db, () => {
      const account = this.get(id);
      if (account.status === 'VERIFIED') return account;
      const now = this.clock.now();
      this.db
        .prepare(
          `UPDATE linked_accounts
              SET status = ?, name_match = ?, verified_at = ?
            WHERE id = ?`,
        )
        .run(
          nameMatch === 'MISMATCH' ? 'REJECTED' : 'VERIFIED',
          nameMatch,
          now.toISOString(),
          id,
        );
      emitOutbox(this.db, {
        eventType: 'linked_account.verified',
        aggregateType: 'LINKED_ACCOUNT',
        aggregateId: id,
        aggregateVersion: 0,
        payload: { sellerId: account.sellerId, nameMatch },
        occurredAt: now,
      });
      return this.get(id);
    });
  }

  reject(id: string): LinkedAccountRecord {
    return this.verify(id, 'MISMATCH');
  }
}
