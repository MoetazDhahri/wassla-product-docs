import { randomUUID } from 'node:crypto';
import type { AuditLog } from '@wassla/audit';
import type { Pool } from 'pg';

export const SUPPORT_LANGUAGES = ['ar-TN', 'fr', 'en'] as const;
export type SupportLanguage = (typeof SUPPORT_LANGUAGES)[number];

export interface SupportMessage {
  id: string;
  authorType: 'USER' | 'OPS';
  authorId: string | null;
  body: string;
  createdAt: Date;
}

export interface SupportTicket {
  id: string;
  userId: string;
  language: SupportLanguage;
  screen: string | null;
  orderId: string | null;
  subject: string;
  status: 'OPEN' | 'REPLIED' | 'CLOSED';
  createdAt: Date;
  updatedAt: Date;
  messages: SupportMessage[];
}

export interface SupportNotifier {
  replied(input: { ticketId: string; userId: string }): Promise<void>;
  closed(input: { ticketId: string; userId: string }): Promise<void>;
}

export class SupportError extends Error {
  constructor(
    readonly code: 'validation_failed' | 'not_found' | 'invalid_state' | 'sensitive_data',
    message: string,
    readonly status: 400 | 404 | 409 | 422,
  ) {
    super(message);
    this.name = 'SupportError';
  }
}

const SENSITIVE_PATTERN = /\b(?:\d[ -]?){12,24}\b/;

/** BR-AI-02 style filter: never accept a card, RIB or long document number. */
export function findSensitiveData(text: string): string | null {
  if (SENSITIVE_PATTERN.test(text)) return 'card_or_bank_number';
  return null;
}

export interface SupportDatabase {
  query(text: string, values?: readonly unknown[]): Promise<{ rows: unknown[] }>;
  transaction<T>(work: (tx: SupportQueryable) => Promise<T>): Promise<T>;
}

export interface SupportQueryable {
  query(text: string, values?: readonly unknown[]): Promise<{ rows: unknown[] }>;
}

function valuesOf(values?: readonly unknown[]): unknown[] | undefined {
  return values ? [...values] : undefined;
}

export class PgSupportDatabase implements SupportDatabase {
  constructor(private readonly pool: Pool) {}

  query(text: string, values?: readonly unknown[]): Promise<{ rows: unknown[] }> {
    return this.pool.query(text, valuesOf(values));
  }

  async transaction<T>(work: (tx: SupportQueryable) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await work({
        query: (text, values) => client.query(text, valuesOf(values)),
      });
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}

interface TicketRow {
  id: string;
  user_id: string;
  language: SupportLanguage;
  screen: string | null;
  order_id: string | null;
  subject: string;
  status: 'OPEN' | 'REPLIED' | 'CLOSED';
  created_at: Date;
  updated_at: Date;
}

interface MessageRow {
  id: string;
  author_type: 'USER' | 'OPS';
  author_id: string | null;
  body: string;
  created_at: Date;
}

function ticketOf(row: TicketRow, messages: MessageRow[] = []): SupportTicket {
  return {
    id: row.id,
    userId: row.user_id,
    language: row.language,
    screen: row.screen,
    orderId: row.order_id,
    subject: row.subject,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    messages: messages.map((message) => ({
      id: message.id,
      authorType: message.author_type,
      authorId: message.author_id,
      body: message.body,
      createdAt: message.created_at,
    })),
  };
}

/**
 * P2-047: help requests carry the user, language, screen/order and a filtered
 * text. Ops replies and closes; the ticket is visible only to its owner and Ops.
 */
export class SupportTicketService {
  constructor(
    private readonly database: SupportDatabase,
    private readonly audit: Pick<AuditLog, 'record'>,
    private readonly notifier?: SupportNotifier,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async create(input: {
    userId: string;
    language: SupportLanguage;
    screen?: string | null;
    orderId?: string | null;
    subject: string;
    body: string;
    traceId?: string | null;
  }): Promise<SupportTicket> {
    if (!(SUPPORT_LANGUAGES as readonly string[]).includes(input.language)) {
      throw new SupportError('validation_failed', 'Choose a supported language.', 400);
    }
    const subject = input.subject.trim();
    const body = input.body.trim();
    if (subject.length === 0 || subject.length > 120) {
      throw new SupportError('validation_failed', 'Add a short subject.', 400);
    }
    if (body.length === 0 || body.length > 2_000) {
      throw new SupportError('validation_failed', 'Add a message up to 2000 characters.', 400);
    }
    if (findSensitiveData(subject) ?? findSensitiveData(body)) {
      throw new SupportError(
        'sensitive_data',
        'Remove card, bank or document numbers from the message.',
        422,
      );
    }

    return this.database.transaction(async (tx) => {
      const id = randomUUID();
      const now = this.clock();
      await tx.query(
        `INSERT INTO ops.support_tickets
           (id, user_id, language, screen, order_id, subject, status, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, 'OPEN', $7, $7)`,
        [
          id,
          input.userId,
          input.language,
          input.screen ?? null,
          input.orderId ?? null,
          subject,
          now.toISOString(),
        ],
      );
      const messageId = randomUUID();
      await tx.query(
        `INSERT INTO ops.support_messages
           (id, ticket_id, author_type, author_id, body, created_at)
         VALUES ($1, $2, 'USER', $3, $4, $5)`,
        [messageId, id, input.userId, body, now.toISOString()],
      );
      await this.audit.record({
        actor: { type: 'seller', id: input.userId },
        action: 'support.ticket.created',
        subject: { type: 'support_ticket', id },
        outcome: 'success',
        summary: 'Help request created',
        traceId: input.traceId ?? null,
      });
      return ticketOf(
        {
          id,
          user_id: input.userId,
          language: input.language,
          screen: input.screen ?? null,
          order_id: input.orderId ?? null,
          subject,
          status: 'OPEN',
          created_at: now,
          updated_at: now,
        },
        [
          {
            id: messageId,
            author_type: 'USER',
            author_id: input.userId,
            body,
            created_at: now,
          },
        ],
      );
    });
  }

  async replyAsUser(input: {
    ticketId: string;
    userId: string;
    body: string;
    traceId?: string | null;
  }): Promise<SupportMessage> {
    return this.database.transaction(async (tx) => {
      const ticket = await this.requireOwner(tx, input.ticketId, input.userId);
      if (ticket.status === 'CLOSED') {
        throw new SupportError('invalid_state', 'This ticket is closed.', 409);
      }
      const message = await this.insertMessage(tx, {
        ticketId: input.ticketId,
        authorType: 'USER',
        authorId: input.userId,
        body: input.body,
      });
      await tx.query(
        `UPDATE ops.support_tickets SET status = 'OPEN', updated_at = now() WHERE id = $1`,
        [input.ticketId],
      );
      await this.audit.record({
        actor: { type: 'seller', id: input.userId },
        action: 'support.ticket.user_replied',
        subject: { type: 'support_ticket', id: input.ticketId },
        outcome: 'success',
        summary: 'Seller replied to a help request',
        traceId: input.traceId ?? null,
      });
      return message;
    });
  }

  async replyAsOps(input: {
    ticketId: string;
    staffId: string;
    body: string;
    traceId?: string | null;
  }): Promise<SupportMessage> {
    const ticket = await this.getForOps(input.ticketId);
    if (ticket.status === 'CLOSED') {
      throw new SupportError('invalid_state', 'This ticket is closed.', 409);
    }
    const message = await this.database.transaction(async (tx) => {
      const created = await this.insertMessage(tx, {
        ticketId: input.ticketId,
        authorType: 'OPS',
        authorId: input.staffId,
        body: input.body,
      });
      await tx.query(
        `UPDATE ops.support_tickets SET status = 'REPLIED', updated_at = now() WHERE id = $1`,
        [input.ticketId],
      );
      await this.audit.record({
        actor: { type: 'staff', id: input.staffId },
        action: 'support.ticket.ops_replied',
        subject: { type: 'support_ticket', id: input.ticketId },
        outcome: 'success',
        summary: 'Ops replied to a help request',
        traceId: input.traceId ?? null,
      });
      return created;
    });
    if (this.notifier) {
      await this.notifier
        .replied({ ticketId: input.ticketId, userId: ticket.userId })
        .catch(() => undefined);
    }
    return message;
  }

  async close(input: {
    ticketId: string;
    staffId: string;
    traceId?: string | null;
  }): Promise<void> {
    const ticket = await this.getForOps(input.ticketId);
    if (ticket.status === 'CLOSED') return;
    await this.database.transaction(async (tx) => {
      await tx.query(
        `UPDATE ops.support_tickets SET status = 'CLOSED', updated_at = now() WHERE id = $1`,
        [input.ticketId],
      );
      await this.audit.record({
        actor: { type: 'staff', id: input.staffId },
        action: 'support.ticket.closed',
        subject: { type: 'support_ticket', id: input.ticketId },
        outcome: 'success',
        summary: 'Ops closed a help request',
        traceId: input.traceId ?? null,
      });
    });
    if (this.notifier) {
      await this.notifier
        .closed({ ticketId: input.ticketId, userId: ticket.userId })
        .catch(() => undefined);
    }
  }

  async listForUser(userId: string): Promise<SupportTicket[]> {
    const result = await this.database.query(
      `SELECT id, user_id, language, screen, order_id, subject, status, created_at, updated_at
       FROM ops.support_tickets WHERE user_id = $1 ORDER BY updated_at DESC`,
      [userId],
    );
    return (result.rows as TicketRow[]).map((row) => ticketOf(row));
  }

  async listOpen(): Promise<SupportTicket[]> {
    const result = await this.database.query(
      `SELECT id, user_id, language, screen, order_id, subject, status, created_at, updated_at
       FROM ops.support_tickets WHERE status <> 'CLOSED' ORDER BY created_at ASC`,
    );
    return (result.rows as TicketRow[]).map((row) => ticketOf(row));
  }

  async getForUser(ticketId: string, userId: string): Promise<SupportTicket | null> {
    const ticket = await this.requireOwner(this.database, ticketId, userId).catch(() => null);
    return ticket ? this.hydrate(ticketId, ticket) : null;
  }

  async getForOps(ticketId: string): Promise<SupportTicket> {
    const result = await this.database.query(
      `SELECT id, user_id, language, screen, order_id, subject, status, created_at, updated_at
       FROM ops.support_tickets WHERE id = $1`,
      [ticketId],
    );
    const row = result.rows[0] as TicketRow | undefined;
    if (!row) throw new SupportError('not_found', 'Ticket not found.', 404);
    return this.hydrate(ticketId, row);
  }

  private async hydrate(ticketId: string, row: TicketRow): Promise<SupportTicket> {
    const messages = await this.database.query(
      `SELECT id, author_type, author_id, body, created_at
       FROM ops.support_messages WHERE ticket_id = $1 ORDER BY created_at`,
      [ticketId],
    );
    return ticketOf(row, messages.rows as MessageRow[]);
  }

  private async requireOwner(
    db: SupportQueryable,
    ticketId: string,
    userId: string,
  ): Promise<TicketRow> {
    const result = await db.query(
      `SELECT id, user_id, language, screen, order_id, subject, status, created_at, updated_at
       FROM ops.support_tickets WHERE id = $1 AND user_id = $2`,
      [ticketId, userId],
    );
    const row = result.rows[0] as TicketRow | undefined;
    if (!row) throw new SupportError('not_found', 'Ticket not found.', 404);
    return row;
  }

  private async insertMessage(
    tx: SupportQueryable,
    input: {
      ticketId: string;
      authorType: 'USER' | 'OPS';
      authorId: string;
      body: string;
    },
  ): Promise<SupportMessage> {
    const body = input.body.trim();
    if (body.length === 0 || body.length > 2_000) {
      throw new SupportError('validation_failed', 'Add a message up to 2000 characters.', 400);
    }
    if (findSensitiveData(body)) {
      throw new SupportError(
        'sensitive_data',
        'Remove card, bank or document numbers from the message.',
        422,
      );
    }
    const id = randomUUID();
    const createdAt = this.clock();
    await tx.query(
      `INSERT INTO ops.support_messages
         (id, ticket_id, author_type, author_id, body, created_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [id, input.ticketId, input.authorType, input.authorId, body, createdAt.toISOString()],
    );
    return {
      id,
      authorType: input.authorType,
      authorId: input.authorId,
      body,
      createdAt,
    };
  }
}
