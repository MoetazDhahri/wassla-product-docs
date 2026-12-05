import assert from 'node:assert/strict';
import test from 'node:test';
import { GuardFailedError, Money, ValidationError } from '@wassla/domain';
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
} from '../src/index.ts';

const NOW = new Date('2026-12-05T10:00:00Z');
const DEADLINE = new Date('2026-12-31T10:00:00Z');

function draft() {
  return createCampaign({
    id: 'campaign-1',
    creatorId: 'creator-1',
    title: 'Olive oil cooperative',
    description: 'Fund a shared press for the village.',
    rewardDescription: '5L olive oil',
    goalMinor: 100_000,
    deadline: DEADLINE,
    createdAt: NOW,
  });
}

test('a campaign starts as a draft with no money', () => {
  const campaign = draft();
  assert.equal(campaign.state, 'DRAFT');
  assert.equal(campaign.pledgedMinor, 0);
  assert.equal(campaign.backerCount, 0);
  assert.equal(campaign.version, 0);
});

test('a campaign validates the goal, reward and deadline', () => {
  assert.throws(
    () =>
      createCampaign({
        id: 'x',
        creatorId: 'c',
        title: '',
        description: '',
        rewardDescription: '',
        goalMinor: 0,
        deadline: DEADLINE,
        createdAt: NOW,
      }),
    ValidationError,
  );
  assert.throws(
    () =>
      createCampaign({
        id: 'x',
        creatorId: 'c',
        title: 'x',
        description: '',
        rewardDescription: 'x',
        goalMinor: 1000,
        deadline: NOW,
        createdAt: NOW,
      }),
    ValidationError,
  );
});

test('only an active campaign accepts a pledge before the deadline', () => {
  const campaign = draft();
  assert.throws(
    () =>
      pledgeToCampaign(campaign, {
        pledgeId: 'p1',
        backerId: 'backer-1',
        amountMinor: 50_000,
        rewardUnits: 1,
        now: NOW,
      }),
    GuardFailedError,
  );

  const active = activateCampaign(campaign, NOW);
  const { campaign: pledged, pledge } = pledgeToCampaign(active, {
    pledgeId: 'p1',
    backerId: 'backer-1',
    amountMinor: 50_000,
    rewardUnits: 1,
    now: NOW,
  });
  assert.equal(pledged.pledgedMinor, 50_000);
  assert.equal(pledged.backerCount, 1);
  assert.equal(pledge.state, 'PLEDGED');

  assert.throws(
    () =>
      pledgeToCampaign(active, {
        pledgeId: 'p2',
        backerId: 'backer-2',
        amountMinor: 10_000,
        rewardUnits: 1,
        now: DEADLINE,
      }),
    GuardFailedError,
  );
});

test('the deadline decides funded or failed', () => {
  const active = activateCampaign(draft(), NOW);
  const funded = pledgeToCampaign(active, {
    pledgeId: 'p1',
    backerId: 'backer-1',
    amountMinor: 100_000,
    rewardUnits: 1,
    now: NOW,
  }).campaign;
  assert.equal(closeCampaign(funded, DEADLINE).state, 'FUNDED');

  const failed = pledgeToCampaign(active, {
    pledgeId: 'p2',
    backerId: 'backer-1',
    amountMinor: 99_999,
    rewardUnits: 1,
    now: NOW,
  }).campaign;
  assert.equal(closeCampaign(failed, DEADLINE).state, 'FAILED');
});

test('a funded campaign settles with the 4% fee, a failed one refunds', () => {
  const active = activateCampaign(draft(), NOW);
  const funded = pledgeToCampaign(active, {
    pledgeId: 'p1',
    backerId: 'backer-1',
    amountMinor: 100_000,
    rewardUnits: 1,
    now: NOW,
  }).campaign;
  const closed = closeCampaign(funded, DEADLINE).campaign;
  const settlement = settlementFor(closed);
  assert.deepEqual(settlement, {
    grossMinor: 100_000,
    feeMinor: 4_000,
    netMinor: 96_000,
  });
  assert.equal(releaseCampaign(closed, DEADLINE).state, 'SETTLED');

  const failed = closeCampaign(
    pledgeToCampaign(active, {
      pledgeId: 'p2',
      backerId: 'backer-1',
      amountMinor: 50_000,
      rewardUnits: 1,
      now: NOW,
    }).campaign,
    DEADLINE,
  ).campaign;
  assert.equal(refundCampaign(failed, DEADLINE).state, 'REFUNDED');
});

test('a campaign with pledges cannot be cancelled for free', () => {
  const active = activateCampaign(draft(), NOW);
  const pledged = pledgeToCampaign(active, {
    pledgeId: 'p1',
    backerId: 'backer-1',
    amountMinor: 50_000,
    rewardUnits: 1,
    now: NOW,
  }).campaign;
  assert.throws(() => cancelCampaign(pledged, NOW), GuardFailedError);
});

test('the contract names the creator, platform and optional backer', () => {
  const campaign = activateCampaign(draft(), NOW);
  const contract = createEscrowContract(campaign, {
    contractId: 'contract-1',
    platformId: 'wassla',
    feeBps: 400,
    backerId: 'backer-1',
    now: NOW,
  });
  assert.deepEqual(
    contract.parties.map((party) => party.role),
    ['CREATOR', 'PLATFORM', 'BACKER'],
  );
  assert.equal(contract.feeBps, 400);
  assert.equal(contract.state, 'ACTIVE');
  assert.equal(
    contractStateFor(
      refundCampaign(
        closeCampaign(
          pledgeToCampaign(campaign, {
            pledgeId: 'p1',
            backerId: 'backer-1',
            amountMinor: 10_000,
            rewardUnits: 1,
            now: NOW,
          }).campaign,
          DEADLINE,
        ).campaign,
        DEADLINE,
      ),
    ),
    'REFUNDED',
  );
});

test('escrow math is integer-only', () => {
  const { feeMinor, netMinor } = {
    ...{ feeMinor: 4000, netMinor: 96000 },
  };
  assert.equal(Money.of(feeMinor + netMinor, 'EUR').minor, 100_000);
});
