export const CAMPAIGN_STATES = [
  'DRAFT',
  'ACTIVE',
  'FUNDED',
  'SETTLED',
  'FAILED',
  'REFUNDED',
  'CANCELLED',
] as const;

export type CampaignState = (typeof CAMPAIGN_STATES)[number];

export const PLEDGE_STATES = ['PLEDGED', 'RELEASED', 'REFUNDED'] as const;

export type PledgeState = (typeof PLEDGE_STATES)[number];

export const CONTRACT_STATES = [
  'DRAFT',
  'ACTIVE',
  'FUNDED',
  'SETTLED',
  'REFUNDED',
  'CANCELLED',
] as const;

export type ContractState = (typeof CONTRACT_STATES)[number];

export interface Campaign {
  readonly id: string;
  readonly creatorId: string;
  readonly title: string;
  readonly description: string;
  readonly rewardDescription: string;
  readonly goalMinor: number;
  readonly currency: 'EUR';
  readonly deadline: Date;
  readonly state: CampaignState;
  readonly pledgedMinor: number;
  readonly backerCount: number;
  readonly version: number;
  readonly createdAt: Date;
  readonly activatedAt: Date | null;
  readonly closedAt: Date | null;
  readonly settledAt: Date | null;
}

export interface Pledge {
  readonly id: string;
  readonly campaignId: string;
  readonly backerId: string;
  readonly amountMinor: number;
  readonly rewardUnits: number;
  readonly state: PledgeState;
  readonly createdAt: Date;
}

export interface ContractParty {
  readonly role: 'CREATOR' | 'BACKER' | 'PLATFORM';
  readonly id: string;
}

export interface EscrowContract {
  readonly id: string;
  readonly campaignId: string;
  readonly creatorId: string;
  readonly platformId: string;
  readonly state: ContractState;
  readonly currency: 'EUR';
  readonly goalMinor: number;
  readonly deadline: Date;
  readonly feeBps: number;
  readonly rewardDescription: string;
  readonly parties: readonly ContractParty[];
  readonly createdAt: Date;
}

export interface CreateCampaignInput {
  readonly id: string;
  readonly creatorId: string;
  readonly title: string;
  readonly description: string;
  readonly rewardDescription: string;
  readonly goalMinor: number;
  readonly deadline: Date;
  readonly createdAt: Date;
}

export interface PledgeResult {
  readonly campaign: Campaign;
  readonly pledge: Pledge;
}

export interface CloseCampaignResult {
  readonly campaign: Campaign;
  readonly state: 'FUNDED' | 'FAILED';
}

export interface CampaignSettlement {
  readonly grossMinor: number;
  readonly feeMinor: number;
  readonly netMinor: number;
}
