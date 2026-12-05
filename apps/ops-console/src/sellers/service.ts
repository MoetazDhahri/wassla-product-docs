import { randomUUID } from 'node:crypto';
import type { AuditLog } from '@wassla/audit';
import type { OpsSellerDatabase } from './postgres.js';
import {
  SellerOpsError,
  type OpsSeller,
  type SellerAccountStatus,
  type SellerNote,
} from './types.js';

interface SellerRow {
  id: string;
  phone_e164: string;
  display_name: string;
  kyc_level: 'L0' | 'L1' | 'L2' | 'L3';
  status: SellerAccountStatus;
  created_at: Date;
}

interface NoteRow {
  id: string;
  author_id: string;
  body: string;
  created_at: Date;
}

function maskPhone(phone: string): string {
  return phone.length <= 4 ? phone : `${phone.slice(0, 3)}••••${phone.slice(-2)}`;
}

/** P2-025: Ops seller lookup, notes and suspension, all audited. */
export class OpsSellerService {
  constructor(
    private readonly database: OpsSellerDatabase,
    private readonly audit: Pick<AuditLog, 'record'>,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async getSeller(sellerId: string): Promise<OpsSeller | null> {
    const result = await this.database.query(
      `SELECT id, phone_e164, display_name, kyc_level, status, created_at
       FROM auth.users WHERE id = $1`,
      [sellerId],
    );
    const row = result.rows[0] as SellerRow | undefined;
    if (!row) return null;
    const notes = await this.database.query(
      `SELECT id, author_id, body, created_at
       FROM ops.notes WHERE seller_id = $1 ORDER BY created_at DESC`,
      [sellerId],
    );
    return {
      id: row.id,
      phoneMasked: maskPhone(row.phone_e164),
      displayName: row.display_name,
      level: row.kyc_level,
      status: row.status,
      createdAt: row.created_at,
      notes: (notes.rows as NoteRow[]).map((note): SellerNote => ({
        id: note.id,
        authorId: note.author_id,
        body: note.body,
        createdAt: note.created_at,
      })),
    };
  }

  async addNote(input: {
    sellerId: string;
    authorId: string;
    body: string;
    traceId?: string | null;
  }): Promise<SellerNote> {
    const body = input.body.trim();
    if (body.length === 0 || body.length > 4_000) {
      throw new SellerOpsError(
        'validation_failed',
        'Write a note between 1 and 4000 characters.',
        400,
      );
    }
    const createdAt = this.clock();
    const note = await this.database.transaction(async (tx) => {
      const exists = await tx.query(`SELECT id FROM auth.users WHERE id = $1`, [input.sellerId]);
      if (!exists.rows[0]) {
        throw new SellerOpsError('not_found', 'Seller not found.', 404);
      }
      const id = randomUUID();
      await tx.query(
        `INSERT INTO ops.notes (id, seller_id, author_id, body, created_at)
         VALUES ($1, $2, $3, $4, $5)`,
        [id, input.sellerId, input.authorId, body, createdAt.toISOString()],
      );
      await this.audit.record({
        actor: { type: 'staff', id: input.authorId },
        action: 'ops.seller.note.added',
        subject: { type: 'seller', id: input.sellerId },
        outcome: 'success',
        summary: 'Added an internal seller note',
        traceId: input.traceId ?? null,
      });
      return { id, authorId: input.authorId, body, createdAt };
    });
    return note;
  }

  async suspend(input: {
    sellerId: string;
    reviewerId: string;
    reason: string;
    traceId?: string | null;
  }): Promise<OpsSeller> {
    return this.setStatus({
      ...input,
      status: 'suspended',
      action: 'ops.seller.suspended',
      verb: 'Suspended',
    });
  }

  async restore(input: {
    sellerId: string;
    reviewerId: string;
    reason: string;
    traceId?: string | null;
  }): Promise<OpsSeller> {
    return this.setStatus({
      ...input,
      status: 'active',
      action: 'ops.seller.restored',
      verb: 'Restored',
    });
  }

  private async setStatus(input: {
    sellerId: string;
    reviewerId: string;
    reason: string;
    status: 'active' | 'suspended';
    action: string;
    verb: string;
    traceId?: string | null;
  }): Promise<OpsSeller> {
    const reason = input.reason.trim();
    if (reason.length === 0) {
      throw new SellerOpsError('validation_failed', 'A reason is required.', 400);
    }

    await this.database.transaction(async (tx) => {
      const result = await tx.query(`SELECT status FROM auth.users WHERE id = $1 FOR UPDATE`, [
        input.sellerId,
      ]);
      const current = (result.rows[0] as { status: string } | undefined)?.status;
      if (!current) throw new SellerOpsError('not_found', 'Seller not found.', 404);
      if (current === input.status) {
        throw new SellerOpsError('invalid_state', 'The account is already in that state.', 409);
      }
      await tx.query(`UPDATE auth.users SET status = $2, updated_at = now() WHERE id = $1`, [
        input.sellerId,
        input.status,
      ]);
      await this.audit.record({
        actor: { type: 'staff', id: input.reviewerId },
        action: input.action,
        subject: { type: 'seller', id: input.sellerId },
        outcome: 'success',
        summary: `${input.verb}: ${reason}`,
        traceId: input.traceId ?? null,
      });
    });

    const seller = await this.getSeller(input.sellerId);
    if (!seller) throw new SellerOpsError('not_found', 'Seller not found.', 404);
    return seller;
  }
}
