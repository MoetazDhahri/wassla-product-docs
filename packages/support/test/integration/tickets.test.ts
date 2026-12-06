import { randomInt, randomUUID } from 'node:crypto';
import { AuditLog } from '@wassla/audit';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PgSupportDatabase, SupportError, SupportTicketService } from '../../src/index.js';

const databaseUrl = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
const hasDatabase = Boolean(databaseUrl);

function phone(): string {
  return `+2165${String(randomInt(10_000_000, 99_999_999))}`;
}

describe.skipIf(!hasDatabase)('support tickets integration', () => {
  let pool: Pool;
  let service: SupportTicketService;
  const notifications: string[] = [];

  beforeAll(() => {
    pool = new Pool({ connectionString: databaseUrl });
    const database = new PgSupportDatabase(pool);
    service = new SupportTicketService(database, new AuditLog(database), {
      replied: async (input) => {
        notifications.push(`replied:${input.ticketId}`);
      },
      closed: async (input) => {
        notifications.push(`closed:${input.ticketId}`);
      },
    });
  });

  afterAll(async () => {
    await pool.end();
  });

  async function createUser(): Promise<string> {
    const id = randomUUID();
    await pool.query(
      `INSERT INTO auth.users (id, phone_e164, language, kyc_level)
       VALUES ($1, $2, 'fr', 'L1')`,
      [id, phone()],
    );
    return id;
  }

  it('creates a ticket, keeps it owner-only and lets Ops reply and close it', async () => {
    const userId = await createUser();
    const otherUser = await createUser();
    const ticket = await service.create({
      userId,
      language: 'fr',
      screen: 'SC-43',
      subject: 'Colis en retard',
      body: 'Bonjour, mon colis est en retard.',
    });

    expect(ticket.status).toBe('OPEN');
    expect(ticket.messages[0]?.body).toContain('colis');
    await expect(service.getForUser(ticket.id, otherUser)).resolves.toBeNull();

    const staffId = randomUUID();
    await service.replyAsOps({
      ticketId: ticket.id,
      staffId,
      body: 'Nous vérifions avec le transporteur.',
    });
    const detail = await service.getForOps(ticket.id);
    expect(detail.status).toBe('REPLIED');
    expect(detail.messages).toHaveLength(2);
    expect(notifications).toContain(`replied:${ticket.id}`);

    await service.replyAsUser({
      ticketId: ticket.id,
      userId,
      body: 'Merci.',
    });
    await service.close({ ticketId: ticket.id, staffId });
    await expect(service.getForOps(ticket.id)).resolves.toMatchObject({ status: 'CLOSED' });
    expect(notifications).toContain(`closed:${ticket.id}`);
    await expect(service.listOpen()).resolves.not.toEqual(
      expect.arrayContaining([expect.objectContaining({ id: ticket.id })]),
    );

    const audit = await pool.query(
      `SELECT action FROM audit.entries WHERE subject_id = $1 ORDER BY occurred_at`,
      [ticket.id],
    );
    expect(audit.rows.map((row) => row.action)).toEqual([
      'support.ticket.created',
      'support.ticket.ops_replied',
      'support.ticket.user_replied',
      'support.ticket.closed',
    ]);
  });

  it('rejects card or bank numbers and replies to a closed ticket', async () => {
    const userId = await createUser();
    await expect(
      service.create({
        userId,
        language: 'en',
        subject: 'Card',
        body: 'My card is 4111 1111 1111 1111',
      }),
    ).rejects.toBeInstanceOf(SupportError);

    const ticket = await service.create({
      userId,
      language: 'en',
      subject: 'Help',
      body: 'A normal request',
    });
    await service.close({ ticketId: ticket.id, staffId: randomUUID() });
    await expect(
      service.replyAsUser({ ticketId: ticket.id, userId, body: 'One more thing' }),
    ).rejects.toMatchObject({ code: 'invalid_state' });
  });
});
