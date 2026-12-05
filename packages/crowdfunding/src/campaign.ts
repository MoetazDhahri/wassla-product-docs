import { GuardFailedError, ValidationError, computeFee, type Money } from '@wassla/domain';
import {
  type Campaign,
  type CampaignSettlement,
  type CloseCampaignResult,
  type CreateCampaignInput,
  type EscrowContract,
  type Pledge,
  type PledgeResult,
} from './types.ts';

export const MIN_GOAL_MINOR = 1_000;
export const MAX_TITLE_LENGTH = 120;
export const MAX_DESCRIPTION_LENGTH = 2_000;

function assertPositiveInteger(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new ValidationError(`${label} must be a positive integer`);
  }
}

function assertDeadline(deadline: Date, now: Date): void {
  if (!(deadline instanceof Date) || Number.isNaN(deadline.getTime())) {
    throw new ValidationError('deadline must be a valid Date');
  }
  if (deadline.getTime() <= now.getTime()) {
    throw new ValidationError('deadline must be in the future');
  }
}

export function createCampaign(input: CreateCampaignInput): Campaign {
  if (input.title.trim().length === 0 || input.title.length > MAX_TITLE_LENGTH) {
    throw new ValidationError(`title must be 1-${MAX_TITLE_LENGTH} characters`);
  }
  if (input.description.length > MAX_DESCRIPTION_LENGTH) {
    throw new ValidationError(`description must be at most ${MAX_DESCRIPTION_LENGTH} characters`);
  }
  if (input.rewardDescription.trim().length === 0) {
    throw new ValidationError('rewardDescription is required');
  }
  assertPositiveInteger(input.goalMinor, 'goalMinor');
  if (input.goalMinor < MIN_GOAL_MINOR) {
    throw new ValidationError(`goalMinor must be at least ${MIN_GOAL_MINOR}`);
  }
  assertDeadline(input.deadline, input.createdAt);

  return {
    id: input.id,
    creatorId: input.creatorId,
    title: input.title.trim(),
    description: input.description,
    rewardDescription: input.rewardDescription.trim(),
    goalMinor: input.goalMinor,
    currency: 'EUR',
    deadline: new Date(input.deadline.getTime()),
    state: 'DRAFT',
    pledgedMinor: 0,
    backerCount: 0,
    version: 0,
    createdAt: new Date(input.createdAt.getTime()),
    activatedAt: null,
    closedAt: null,
    settledAt: null,
  };
}

export function activateCampaign(campaign: Campaign, now: Date): Campaign {
  if (campaign.state !== 'DRAFT') {
    throw new GuardFailedError('campaign_is_draft');
  }
  assertDeadline(campaign.deadline, now);
  return {
    ...campaign,
    state: 'ACTIVE',
    activatedAt: new Date(now.getTime()),
    version: campaign.version + 1,
  };
}

export function pledgeToCampaign(
  campaign: Campaign,
  input: {
    pledgeId: string;
    backerId: string;
    amountMinor: number;
    rewardUnits: number;
    now: Date;
  },
): PledgeResult {
  if (campaign.state !== 'ACTIVE') {
    throw new GuardFailedError('campaign_is_active');
  }
  if (input.now.getTime() >= campaign.deadline.getTime()) {
    throw new GuardFailedError('campaign_not_expired');
  }
  if (input.backerId.trim().length === 0) {
    throw new ValidationError('backerId is required');
  }
  assertPositiveInteger(input.amountMinor, 'amountMinor');
  assertPositiveInteger(input.rewardUnits, 'rewardUnits');

  const pledge: Pledge = {
    id: input.pledgeId,
    campaignId: campaign.id,
    backerId: input.backerId,
    amountMinor: input.amountMinor,
    rewardUnits: input.rewardUnits,
    state: 'PLEDGED',
    createdAt: new Date(input.now.getTime()),
  };

  return {
    campaign: {
      ...campaign,
      pledgedMinor: campaign.pledgedMinor + input.amountMinor,
      backerCount: campaign.backerCount + 1,
      version: campaign.version + 1,
    },
    pledge,
  };
}

export function closeCampaign(campaign: Campaign, now: Date): CloseCampaignResult {
  if (campaign.state !== 'ACTIVE') {
    throw new GuardFailedError('campaign_is_active');
  }
  if (now.getTime() < campaign.deadline.getTime()) {
    throw new GuardFailedError('deadline_reached');
  }
  const state = campaign.pledgedMinor >= campaign.goalMinor ? 'FUNDED' : 'FAILED';
  return {
    state,
    campaign: {
      ...campaign,
      state,
      closedAt: new Date(now.getTime()),
      version: campaign.version + 1,
    },
  };
}

export function cancelCampaign(campaign: Campaign, now: Date): Campaign {
  if (campaign.state !== 'DRAFT' && campaign.state !== 'ACTIVE') {
    throw new GuardFailedError('campaign_is_cancellable');
  }
  if (campaign.pledgedMinor > 0) {
    throw new GuardFailedError('campaign_has_no_pledges');
  }
  return {
    ...campaign,
    state: 'CANCELLED',
    closedAt: new Date(now.getTime()),
    version: campaign.version + 1,
  };
}

export function releaseCampaign(campaign: Campaign, now: Date): Campaign {
  if (campaign.state !== 'FUNDED') {
    throw new GuardFailedError('campaign_is_funded');
  }
  return {
    ...campaign,
    state: 'SETTLED',
    settledAt: new Date(now.getTime()),
    version: campaign.version + 1,
  };
}

export function refundCampaign(campaign: Campaign, now: Date): Campaign {
  if (campaign.state !== 'FAILED' && campaign.state !== 'CANCELLED') {
    throw new GuardFailedError('campaign_is_refundable');
  }
  return {
    ...campaign,
    state: 'REFUNDED',
    settledAt: new Date(now.getTime()),
    version: campaign.version + 1,
  };
}

export function settlementFor(campaign: Campaign): CampaignSettlement {
  if (campaign.state !== 'FUNDED' && campaign.state !== 'SETTLED') {
    throw new GuardFailedError('campaign_is_funded');
  }
  const feeMinor = computeFee(campaign.pledgedMinor);
  return {
    grossMinor: campaign.pledgedMinor,
    feeMinor,
    netMinor: campaign.pledgedMinor - feeMinor,
  };
}

export function createEscrowContract(
  campaign: Campaign,
  input: {
    contractId: string;
    platformId: string;
    feeBps: number;
    backerId?: string;
    now: Date;
  },
): EscrowContract {
  if (!Number.isSafeInteger(input.feeBps) || input.feeBps < 0 || input.feeBps > 10_000) {
    throw new ValidationError('feeBps must be between 0 and 10000');
  }
  const parties: EscrowContract['parties'] = [
    { role: 'CREATOR', id: campaign.creatorId },
    { role: 'PLATFORM', id: input.platformId },
    ...(input.backerId === undefined ? [] : [{ role: 'BACKER' as const, id: input.backerId }]),
  ];
  return {
    id: input.contractId,
    campaignId: campaign.id,
    creatorId: campaign.creatorId,
    platformId: input.platformId,
    state: contractStateFor(campaign),
    currency: 'EUR',
    goalMinor: campaign.goalMinor,
    deadline: new Date(campaign.deadline.getTime()),
    feeBps: input.feeBps,
    rewardDescription: campaign.rewardDescription,
    parties,
    createdAt: new Date(input.now.getTime()),
  };
}

export function contractStateFor(campaign: Campaign): EscrowContract['state'] {
  switch (campaign.state) {
    case 'DRAFT':
      return 'DRAFT';
    case 'ACTIVE':
      return 'ACTIVE';
    case 'FUNDED':
      return 'FUNDED';
    case 'SETTLED':
      return 'SETTLED';
    case 'FAILED':
    case 'REFUNDED':
      return 'REFUNDED';
    case 'CANCELLED':
      return 'CANCELLED';
  }
}

/** Escrow math shared by previews and the service. */
export function escrowAmounts(amount: Money): {
  grossMinor: number;
  feeMinor: number;
  netMinor: number;
} {
  if (amount.currency !== 'EUR') {
    throw new ValidationError('crowdfunding is defined in EUR only');
  }
  const feeMinor = computeFee(amount.minor);
  return {
    grossMinor: amount.minor,
    feeMinor,
    netMinor: amount.minor - feeMinor,
  };
}
