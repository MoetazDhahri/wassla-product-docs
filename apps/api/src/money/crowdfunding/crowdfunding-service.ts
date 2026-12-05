import { createHash, randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import {
  GuardFailedError,
  Money,
  NotFoundError,
  ValidationError,
  crowdfundingPledgePosting,
  crowdfundingRefundHeldPosting,
  crowdfundingRefundPaidPosting,
  crowdfundingReleasePosting,
} from '@wassla/domain';
import {
  activateCampaign,
  cancelCampaign,
  closeCampaign,
  contractStateFor,
  createCampaign,
  createEscrowContract,
  pledgeToCampaign,
  refundCampaign,
  releaseCampaign,
  settlementFor,
  type Campaign,
  type CampaignState,
  type EscrowContract,
  type Pledge,
  type PledgeState,
} from '@wassla/crowdfunding';
import { withTransaction } from '../../db/client.js';
import type { LedgerRepository } from '../ledger/ledger-repository.js';
import type { Clock } from '../platform/clock.js';

interface CampaignRow {
  id: string;
  creator_id: string;
  title: string;
  description: string;
  reward_description: string;
  goal_minor: string;
  currency: 'EUR';
  deadline: Date;
  state: CampaignState;
  pledged_minor: string;
  backer_count: number;
  version: number;
  created_at: Date;
  activated_at: Date | null;
  closed_at: Date | null;
  settled_at: Date | null;
}

interface PledgeRow {
  id: string;
  campaign_id: string;
  backer_id: string;
  amount_minor: string;
  reward_units: number;
  status: PledgeState;
  created_at: Date;
}

interface ContractRow {
  id: string;
  campaign_id: string;
  creator_id: string;
  platform_id: string;
  contract_version: number;
  terms_hash: string;
  state: EscrowContract['state'];
  currency: 'EUR';
  goal_minor: string;
  funded_minor: string;
  fee_minor: string;
  net_minor: string;
  deadline: Date;
  fee_bps: number;
  created_at: Date;
}

function safeNumber(value: string | number, label: string): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isSafeInteger(parsed)) {
    throw new ValidationError(`${label} is outside the safe integer range`);
  }
  return parsed;
}

function mapCampaign(row: CampaignRow): Campaign {
  return {
    id: row.id,
    creatorId: row.creator_id,
    title: row.title,
    description: row.description,
    rewardDescription: row.reward_description,
    goalMinor: safeNumber(row.goal_minor, 'goal'),
    currency: row.currency,
    deadline: row.deadline,
    state: row.state,
    pledgedMinor: safeNumber(row.pledged_minor, 'pledged amount'),
    backerCount: row.backer_count,
    version: row.version,
    createdAt: row.created_at,
    activatedAt: row.activated_at,
    closedAt: row.closed_at,
    settledAt: row.settled_at,
  };
}

function mapPledge(row: PledgeRow): Pledge {
  return {
    id: row.id,
    campaignId: row.campaign_id,
    backerId: row.backer_id,
    amountMinor: safeNumber(row.amount_minor, 'pledge amount'),
    rewardUnits: row.reward_units,
    state: row.status,
    createdAt: row.created_at,
  };
}

function contractTermsHash(campaign: Campaign): string {
  return createHash('sha256')
    .update(
      JSON.stringify({
        campaignId: campaign.id,
        creatorId: campaign.creatorId,
        goalMinor: campaign.goalMinor,
        currency: campaign.currency,
        deadline: campaign.deadline.toISOString(),
        rewardDescription: campaign.rewardDescription,
      }),
    )
    .digest('hex');
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export interface CreateCampaignServiceInput {
  readonly creatorId: string;
  readonly title: string;
  readonly description: string;
  readonly rewardDescription: string;
  readonly goalMinor: number;
  readonly deadline: Date;
}

/**
 * Rewards/pre-order crowdfunding and its internal multi-party escrow contract.
 *
 * Pledges are held in the creator's HELD ledger account. A funded campaign
 * releases only after the delivery milestone is approved; a failed campaign
 * refunds every pledge from escrow.
 */
export class CrowdfundingService {
  constructor(
    private readonly pool: Pool,
    private readonly ledger: LedgerRepository,
    private readonly clock: Clock,
    private readonly platformId = 'wassla',
    private readonly feeBps = 400,
  ) {}

  async createCampaign(
    input: CreateCampaignServiceInput,
    client?: PoolClient,
  ): Promise<{ campaign: Campaign; contract: EscrowContract }> {
    return this.run(client, async (tx) => {
      const now = this.clock.now();
      const campaign = createCampaign({
        id: randomUUID(),
        creatorId: input.creatorId,
        title: input.title,
        description: input.description,
        rewardDescription: input.rewardDescription,
        goalMinor: input.goalMinor,
        deadline: input.deadline,
        createdAt: now,
      });
      const contract = createEscrowContract(campaign, {
        contractId: randomUUID(),
        platformId: this.platformId,
        feeBps: this.feeBps,
        now,
      });
      const termsHash = contractTermsHash(campaign);

      await tx.query(
        `INSERT INTO money.campaigns
           (id, creator_id, title, description, reward_description, goal_minor,
            currency, deadline, state, pledged_minor, backer_count, fee_bps,
            version, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 0, 0, $10, 0, $11)`,
        [
          campaign.id,
          campaign.creatorId,
          campaign.title,
          campaign.description,
          campaign.rewardDescription,
          campaign.goalMinor,
          campaign.currency,
          campaign.deadline,
          campaign.state,
          this.feeBps,
          now,
        ],
      );
      await tx.query(
        `INSERT INTO money.escrow_contracts
           (id, campaign_id, creator_id, platform_id, contract_version,
            terms_hash, state, currency, goal_minor, funded_minor, fee_minor,
            net_minor, deadline, fee_bps, created_at, updated_at, version)
         VALUES ($1, $2, $3, $4, 1, $5, $6, $7, $8, 0, 0, 0, $9, $10, $11, $11, 0)`,
        [
          contract.id,
          campaign.id,
          campaign.creatorId,
          this.platformId,
          termsHash,
          contract.state,
          campaign.currency,
          campaign.goalMinor,
          campaign.deadline,
          this.feeBps,
          now,
        ],
      );
      await tx.query(
        `INSERT INTO money.contract_milestones
           (id, contract_id, sequence, title, amount_minor, status)
         VALUES ($1, $2, 1, 'Reward delivery', $3, 'PENDING')`,
        [randomUUID(), contract.id, campaign.goalMinor],
      );
      await this.appendContractEvent(
        tx,
        contract.id,
        'contract.created',
        'CREATOR',
        campaign.creatorId,
        {
          campaignId: campaign.id,
          goalMinor: campaign.goalMinor,
        },
        now,
      );

      return { campaign, contract: { ...contract, id: contract.id } };
    });
  }

  async getCampaign(id: string): Promise<Campaign> {
    return this.loadCampaign(this.pool, id);
  }

  async listCampaigns(creatorId?: string): Promise<readonly Campaign[]> {
    const { rows } =
      creatorId === undefined
        ? await this.pool.query<CampaignRow>(
            'SELECT * FROM money.campaigns ORDER BY created_at DESC',
          )
        : await this.pool.query<CampaignRow>(
            'SELECT * FROM money.campaigns WHERE creator_id = $1 ORDER BY created_at DESC',
            [creatorId],
          );
    return rows.map(mapCampaign);
  }

  async getContract(campaignId: string): Promise<EscrowContract> {
    const { rows } = await this.pool.query<ContractRow>(
      'SELECT * FROM money.escrow_contracts WHERE campaign_id = $1',
      [campaignId],
    );
    const row = rows[0];
    if (row === undefined) throw new NotFoundError(`contract for campaign ${campaignId}`);
    const campaign = await this.loadCampaign(this.pool, campaignId);
    const contract = createEscrowContract(campaign, {
      contractId: row.id,
      platformId: row.platform_id,
      feeBps: row.fee_bps,
      now: row.created_at,
    });
    return { ...contract, state: row.state };
  }

  async activateCampaign(campaignId: string, client?: PoolClient): Promise<Campaign> {
    return this.run(client, async (tx) => {
      const current = await this.loadCampaign(tx, campaignId);
      const next = activateCampaign(current, this.clock.now());
      await this.persistCampaign(tx, next, current.version);
      await this.persistContractState(tx, next, 'ACTIVE');
      await this.appendContractEvent(
        tx,
        await this.contractId(tx, campaignId),
        'contract.activated',
        'CREATOR',
        current.creatorId,
        {},
        this.clock.now(),
      );
      return next;
    });
  }

  async pledge(
    campaignId: string,
    input: {
      backerId: string;
      amountMinor: number;
      rewardUnits: number;
      requestKey?: string;
    },
    client?: PoolClient,
  ): Promise<Pledge> {
    return this.run(client, async (tx) => {
      if (input.requestKey !== undefined) {
        const existing = await tx.query<PledgeRow>(
          `SELECT * FROM money.campaign_pledges
            WHERE campaign_id = $1 AND backer_id = $2 AND request_key = $3`,
          [campaignId, input.backerId, input.requestKey],
        );
        if (existing.rows[0] !== undefined) return mapPledge(existing.rows[0]);
      }

      const current = await this.loadCampaign(tx, campaignId);
      const now = this.clock.now();
      const { campaign: next, pledge } = pledgeToCampaign(current, {
        pledgeId: randomUUID(),
        backerId: input.backerId,
        amountMinor: input.amountMinor,
        rewardUnits: input.rewardUnits,
        now,
      });
      await tx.query(
        `INSERT INTO money.campaign_pledges
           (id, campaign_id, backer_id, amount_minor, reward_units, status,
            request_key, created_at)
         VALUES ($1, $2, $3, $4, $5, 'PLEDGED', $6, $7)`,
        [
          pledge.id,
          pledge.campaignId,
          pledge.backerId,
          pledge.amountMinor,
          pledge.rewardUnits,
          input.requestKey ?? null,
          now,
        ],
      );
      await this.ledger.post(
        crowdfundingPledgePosting({
          campaignId,
          pledgeId: pledge.id,
          sellerId: current.creatorId,
          amount: Money.of(pledge.amountMinor, 'EUR'),
          effectiveAt: now,
        }),
        now,
        tx,
      );
      await this.persistCampaign(tx, next, current.version);
      await this.appendContractEvent(
        tx,
        await this.contractId(tx, campaignId),
        'contract.pledged',
        'BACKER',
        input.backerId,
        {
          pledgeId: pledge.id,
          amountMinor: pledge.amountMinor,
        },
        now,
      );
      return pledge;
    });
  }

  async closeCampaign(campaignId: string, client?: PoolClient): Promise<Campaign> {
    return this.run(client, async (tx) => {
      const current = await this.loadCampaign(tx, campaignId);
      const closed = closeCampaign(current, this.clock.now()).campaign;
      await this.persistCampaign(tx, closed, current.version);
      await this.persistContractState(tx, closed, contractStateFor(closed));
      await this.appendContractEvent(
        tx,
        await this.contractId(tx, campaignId),
        closed.state === 'FUNDED' ? 'contract.funded' : 'contract.failed',
        'SYSTEM',
        null,
        {
          pledgedMinor: closed.pledgedMinor,
          goalMinor: closed.goalMinor,
        },
        this.clock.now(),
      );
      return closed;
    });
  }

  async cancelCampaign(campaignId: string, client?: PoolClient): Promise<Campaign> {
    return this.run(client, async (tx) => {
      const current = await this.loadCampaign(tx, campaignId);
      const cancelled = cancelCampaign(current, this.clock.now());
      await this.persistCampaign(tx, cancelled, current.version);
      await this.persistContractState(tx, cancelled, 'CANCELLED');
      await this.appendContractEvent(
        tx,
        await this.contractId(tx, campaignId),
        'contract.cancelled',
        'PLATFORM',
        this.platformId,
        {},
        this.clock.now(),
      );
      return cancelled;
    });
  }

  async confirmDelivery(
    campaignId: string,
    input: { actorId: string; evidence?: Record<string, unknown> },
    client?: PoolClient,
  ): Promise<void> {
    await this.run(client, async (tx) => {
      const contractId = await this.contractId(tx, campaignId);
      const now = this.clock.now();
      const updated = await tx.query(
        `UPDATE money.contract_milestones
            SET status = 'APPROVED', evidence_json = $1::jsonb,
                approved_at = $2
          WHERE contract_id = $3 AND sequence = 1 AND status = 'PENDING'`,
        [JSON.stringify(input.evidence ?? {}), now, contractId],
      );
      if (updated.rowCount !== 1) {
        throw new GuardFailedError('delivery_milestone_is_pending');
      }
      await this.appendContractEvent(
        tx,
        contractId,
        'contract.delivery.approved',
        'PLATFORM',
        input.actorId,
        input.evidence ?? {},
        now,
      );
    });
  }

  async releaseCampaign(campaignId: string, client?: PoolClient): Promise<Campaign> {
    return this.run(client, async (tx) => {
      const current = await this.loadCampaign(tx, campaignId);
      const contractId = await this.contractId(tx, campaignId);
      const milestone = await tx.query<{ status: string }>(
        `SELECT status FROM money.contract_milestones
          WHERE contract_id = $1 AND sequence = 1`,
        [contractId],
      );
      if (milestone.rows[0]?.status !== 'APPROVED') {
        throw new GuardFailedError('delivery_milestone_approved');
      }
      const settlement = settlementFor(current);
      const now = this.clock.now();
      const released = releaseCampaign(current, now);
      const gross = Money.of(settlement.grossMinor, 'EUR');
      const fee = Money.of(settlement.feeMinor, 'EUR');
      const net = Money.of(settlement.netMinor, 'EUR');
      await this.ledger.post(
        crowdfundingReleasePosting({
          campaignId,
          sellerId: current.creatorId,
          gross,
          fee,
          net,
          effectiveAt: now,
        }),
        now,
        tx,
      );
      await this.persistCampaign(tx, released, current.version);
      await tx.query(
        `UPDATE money.escrow_contracts
            SET state = 'SETTLED', funded_minor = $1, fee_minor = $2,
                net_minor = $3, version = version + 1, updated_at = $4
          WHERE campaign_id = $5`,
        [settlement.grossMinor, settlement.feeMinor, settlement.netMinor, now, campaignId],
      );
      await tx.query(
        `UPDATE money.campaign_pledges SET status = 'RELEASED' WHERE campaign_id = $1`,
        [campaignId],
      );
      await tx.query(
        `UPDATE money.contract_milestones SET status = 'RELEASED', released_at = $1
          WHERE contract_id = $2 AND sequence = 1`,
        [now, contractId],
      );
      await this.appendContractEvent(
        tx,
        contractId,
        'contract.released',
        'PLATFORM',
        this.platformId,
        { ...settlement },
        now,
      );
      return released;
    });
  }

  async refundCampaign(campaignId: string, client?: PoolClient): Promise<Campaign> {
    return this.run(client, async (tx) => {
      const current = await this.loadCampaign(tx, campaignId);
      const now = this.clock.now();
      const refunded = refundCampaign(current, now);
      const pledges = await tx.query<PledgeRow>(
        `SELECT * FROM money.campaign_pledges
          WHERE campaign_id = $1 AND status = 'PLEDGED'`,
        [campaignId],
      );
      for (const row of pledges.rows) {
        const pledge = mapPledge(row);
        const amount = Money.of(pledge.amountMinor, 'EUR');
        await this.ledger.post(
          crowdfundingRefundHeldPosting({
            campaignId,
            pledgeId: pledge.id,
            sellerId: current.creatorId,
            amount,
            effectiveAt: now,
          }),
          now,
          tx,
        );
        await this.ledger.post(
          crowdfundingRefundPaidPosting({
            campaignId,
            pledgeId: pledge.id,
            amount,
            effectiveAt: now,
          }),
          now,
          tx,
        );
        await tx.query(
          `UPDATE money.campaign_pledges
              SET status = 'REFUNDED', refunded_at = $1
            WHERE id = $2`,
          [now, pledge.id],
        );
      }
      await this.persistCampaign(tx, refunded, current.version);
      await this.persistContractState(tx, refunded, 'REFUNDED');
      await this.appendContractEvent(
        tx,
        await this.contractId(tx, campaignId),
        'contract.refunded',
        'PLATFORM',
        this.platformId,
        {
          pledges: pledges.rowCount,
        },
        now,
      );
      return refunded;
    });
  }

  private async loadCampaign(client: Pool | PoolClient, id: string): Promise<Campaign> {
    const { rows } = await client.query<CampaignRow>(
      'SELECT * FROM money.campaigns WHERE id = $1',
      [id],
    );
    const row = rows[0];
    if (row === undefined) throw new NotFoundError(`campaign ${id}`);
    return mapCampaign(row);
  }

  private async persistCampaign(
    tx: PoolClient,
    campaign: Campaign,
    previousVersion: number,
  ): Promise<void> {
    const result = await tx.query(
      `UPDATE money.campaigns
          SET state = $1, pledged_minor = $2, backer_count = $3,
              activated_at = $4, closed_at = $5, settled_at = $6,
              version = $7, updated_at = $8
        WHERE id = $9 AND version = $10`,
      [
        campaign.state,
        campaign.pledgedMinor,
        campaign.backerCount,
        campaign.activatedAt,
        campaign.closedAt,
        campaign.settledAt,
        campaign.version,
        this.clock.now(),
        campaign.id,
        previousVersion,
      ],
    );
    if (result.rowCount !== 1) {
      throw new ValidationError('campaign changed concurrently');
    }
  }

  private async persistContractState(
    tx: PoolClient,
    campaign: Campaign,
    state: EscrowContract['state'],
  ): Promise<void> {
    await tx.query(
      `UPDATE money.escrow_contracts
          SET state = $1, version = version + 1, updated_at = $2
        WHERE campaign_id = $3`,
      [state, this.clock.now(), campaign.id],
    );
  }

  private async contractId(tx: Pool | PoolClient, campaignId: string): Promise<string> {
    const { rows } = await tx.query<{ id: string }>(
      'SELECT id FROM money.escrow_contracts WHERE campaign_id = $1',
      [campaignId],
    );
    const id = rows[0]?.id;
    if (id === undefined) throw new NotFoundError(`contract for campaign ${campaignId}`);
    return id;
  }

  private async appendContractEvent(
    tx: PoolClient,
    contractId: string,
    type: string,
    actorType: 'CREATOR' | 'BACKER' | 'PLATFORM' | 'SYSTEM',
    actorId: string | null,
    payload: Record<string, unknown>,
    occurredAt: Date,
  ): Promise<void> {
    const previous = await tx.query<{ sequence: number; row_hash: string }>(
      `SELECT sequence, row_hash FROM money.contract_events
        WHERE contract_id = $1 ORDER BY sequence DESC LIMIT 1`,
      [contractId],
    );
    const sequence = (previous.rows[0]?.sequence ?? 0) + 1;
    const prevHash = previous.rows[0]?.row_hash ?? null;
    const body = JSON.stringify({
      contractId,
      sequence,
      type,
      actorType,
      actorId,
      payload,
      occurredAt: occurredAt.toISOString(),
    });
    await tx.query(
      `INSERT INTO money.contract_events
         (id, contract_id, sequence, type, actor_type, actor_id, payload_json,
          occurred_at, prev_hash, row_hash)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10)`,
      [
        randomUUID(),
        contractId,
        sequence,
        type,
        actorType,
        actorId,
        JSON.stringify(payload),
        occurredAt,
        prevHash,
        sha256(body),
      ],
    );
  }

  private async run<T>(
    client: PoolClient | undefined,
    work: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    if (client !== undefined) return work(client);
    return withTransaction(this.pool, work);
  }
}
