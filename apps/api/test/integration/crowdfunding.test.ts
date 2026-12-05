import type { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { GuardFailedError, Money } from '@wassla/domain';
import { createDatabasePool } from '../../src/db/client.js';
import { seedDemoData } from '../../src/db/seed.js';
import { appDatabaseUrl, migrationDatabaseUrl } from '../../src/db/urls.js';
import { LedgerRepository } from '../../src/money/ledger/ledger-repository.js';
import { Clock, DURATION } from '../../src/money/platform/clock.js';
import { CrowdfundingService } from '../../src/money/crowdfunding/crowdfunding-service.js';

const hasDatabase = Boolean(process.env.MIGRATION_DATABASE_URL && process.env.DATABASE_URL);
const CREATOR = '018f0f47-6a1e-7c55-9f31-3f0a4f24a103';
const BACKER = '018f0f47-6a1e-7c55-9f31-3f0a4f24b001';

describe.skipIf(!hasDatabase)('Postgres crowdfunding escrow', () => {
  let adminPool: Pool;
  let appPool: Pool;
  let ledger: LedgerRepository;
  let crowdfunding: CrowdfundingService;
  let clock: Clock;

  beforeAll(async () => {
    adminPool = createDatabasePool(migrationDatabaseUrl(), {
      applicationName: 'wassla-crowdfunding-it-admin',
    });
    appPool = createDatabasePool(appDatabaseUrl(), {
      applicationName: 'wassla-crowdfunding-it-app',
    });
    await seedDemoData(adminPool);
    await adminPool.query(
      `INSERT INTO auth.users (id, phone_e164, display_name)
       VALUES ($1, '+21620000009', 'Backer')
       ON CONFLICT (id) DO NOTHING`,
      [BACKER],
    );
  });

  beforeEach(async () => {
    await adminPool.query(
      `TRUNCATE money.contract_events, money.contract_milestones,
                money.escrow_contracts, money.campaign_pledges,
                money.campaigns, money.ledger_lines, money.ledger_postings,
                money.ledger_accounts, money.outbox CASCADE`,
    );
    await adminPool.query('ALTER SEQUENCE money.ledger_seq RESTART WITH 1');
    clock = new Clock('ACCELERATED', new Date('2026-12-05T10:00:00.000Z'));
    ledger = new LedgerRepository(appPool);
    crowdfunding = new CrowdfundingService(appPool, ledger, clock);
  });

  afterAll(async () => {
    await Promise.all([adminPool?.end(), appPool?.end()]);
  });

  async function campaign(goalMinor = 100_000) {
    return crowdfunding.createCampaign({
      creatorId: CREATOR,
      title: 'Shared olive press',
      description: 'A press for the village cooperative.',
      rewardDescription: '5L olive oil',
      goalMinor,
      deadline: new Date('2026-12-31T10:00:00.000Z'),
    });
  }

  it('funds, approves delivery, releases net and books the fee', async () => {
    const created = await campaign();
    await crowdfunding.activateCampaign(created.campaign.id);
    await crowdfunding.pledge(created.campaign.id, {
      backerId: BACKER,
      amountMinor: 100_000,
      rewardUnits: 1,
      requestKey: 'pledge-1',
    });
    clock.advanceDomain(DURATION.days(30));
    const closed = await crowdfunding.closeCampaign(created.campaign.id);
    expect(closed.state).toBe('FUNDED');

    await expect(crowdfunding.releaseCampaign(closed.id)).rejects.toThrow(GuardFailedError);
    await crowdfunding.confirmDelivery(closed.id, {
      actorId: 'ops-user',
      evidence: { carrier: 'Aramex', tracking: 'TN-CF-1' },
    });
    const released = await crowdfunding.releaseCampaign(closed.id);
    expect(released.state).toBe('SETTLED');

    expect((await ledger.getBalance('LA-201', CREATOR, 'EUR')).minor).toBe(0);
    expect((await ledger.getBalance('LA-202', CREATOR, 'EUR')).minor).toBe(96_000);
    expect((await ledger.getBalance('LA-301', undefined, 'EUR')).minor).toBe(4_000);
    expect((await ledger.integrityCheck()).ok).toBe(true);

    const events = await adminPool.query<{ count: string }>(
      `SELECT count(*) AS count FROM money.contract_events e
        JOIN money.escrow_contracts c ON c.id = e.contract_id
       WHERE c.campaign_id = $1`,
      [closed.id],
    );
    expect(Number(events.rows[0]?.count)).toBeGreaterThanOrEqual(5);
  });

  it('refunds every pledge when the goal is missed', async () => {
    const created = await campaign();
    await crowdfunding.activateCampaign(created.campaign.id);
    const pledge = await crowdfunding.pledge(created.campaign.id, {
      backerId: BACKER,
      amountMinor: 50_000,
      rewardUnits: 1,
    });
    clock.advanceDomain(DURATION.days(30));
    const closed = await crowdfunding.closeCampaign(created.campaign.id);
    expect(closed.state).toBe('FAILED');

    const refunded = await crowdfunding.refundCampaign(closed.id);
    expect(refunded.state).toBe('REFUNDED');
    expect((await ledger.getBalance('LA-201', CREATOR, 'EUR')).minor).toBe(0);
    expect((await ledger.getBalance('LA-211', undefined, 'EUR')).minor).toBe(0);
    expect((await ledger.getBalance('LA-101', undefined, 'EUR')).minor).toBe(0);
    expect((await ledger.integrityCheck()).ok).toBe(true);

    const row = await adminPool.query<{ status: string }>(
      'SELECT status FROM money.campaign_pledges WHERE id = $1',
      [pledge.id],
    );
    expect(row.rows[0]?.status).toBe('REFUNDED');
  });

  it('returns the first pledge for a repeated request key', async () => {
    const created = await campaign();
    await crowdfunding.activateCampaign(created.campaign.id);
    const input = {
      backerId: BACKER,
      amountMinor: 10_000,
      rewardUnits: 1,
      requestKey: 'same-request',
    };
    const first = await crowdfunding.pledge(created.campaign.id, input);
    const second = await crowdfunding.pledge(created.campaign.id, input);
    expect(second.id).toBe(first.id);

    const count = await adminPool.query<{ count: string }>(
      'SELECT count(*) AS count FROM money.campaign_pledges WHERE campaign_id = $1',
      [created.campaign.id],
    );
    expect(Number(count.rows[0]?.count)).toBe(1);
    expect((await ledger.getBalance('LA-201', CREATOR, 'EUR')).minor).toBe(10_000);
  });

  it('rejects a pledge before activation and after the deadline', async () => {
    const created = await campaign();
    await expect(
      crowdfunding.pledge(created.campaign.id, {
        backerId: BACKER,
        amountMinor: 10_000,
        rewardUnits: 1,
      }),
    ).rejects.toThrow(GuardFailedError);

    await crowdfunding.activateCampaign(created.campaign.id);
    clock.advanceDomain(DURATION.days(30));
    await expect(
      crowdfunding.pledge(created.campaign.id, {
        backerId: BACKER,
        amountMinor: 10_000,
        rewardUnits: 1,
      }),
    ).rejects.toThrow(GuardFailedError);
  });

  it('uses integer minor units for every pledge and settlement', async () => {
    const created = await campaign();
    await crowdfunding.activateCampaign(created.campaign.id);
    await crowdfunding.pledge(created.campaign.id, {
      backerId: BACKER,
      amountMinor: 12_345,
      rewardUnits: 1,
    });
    expect(Money.of(12_345, 'EUR').toDecimalString()).toBe('123.45');
    expect((await crowdfunding.getCampaign(created.campaign.id)).pledgedMinor).toBe(12_345);
  });
});
