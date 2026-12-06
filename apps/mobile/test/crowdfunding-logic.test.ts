import { describe, expect, it } from 'vitest';
import {
  crowdfundingArTN,
  crowdfundingEn,
  crowdfundingFr,
} from '../src/i18n/crowdfunding-messages';
import { campaignShareUrl } from '../src/features/crowdfunding/backer-session';
import { eventLabelKey } from '../src/features/crowdfunding/CampaignContractScreen';
import {
  backersKey,
  barPercent,
  campaignStateLook,
  daysLeft,
  percentFunded,
} from '../src/features/crowdfunding/progress';
import {
  dateInDays,
  deadlineFromDate,
  validateCampaign,
  validateDelivery,
  validatePledge,
} from '../src/features/crowdfunding/validate';

const NOW = new Date('2026-12-06T10:00:00Z');

describe('progress', () => {
  it('rounds the percent down so 100 only means the goal is met', () => {
    expect(percentFunded(0, 200000)).toBe(0);
    expect(percentFunded(85000, 200000)).toBe(42);
    expect(percentFunded(199999, 200000)).toBe(99);
    expect(percentFunded(200000, 200000)).toBe(100);
    expect(percentFunded(210000, 200000)).toBe(105);
    expect(percentFunded(100, 0)).toBe(0);
  });

  it('caps the bar at its track', () => {
    expect(barPercent(210000, 200000)).toBe(100);
    expect(barPercent(1000, 200000)).toBe(0);
  });

  it('counts days left, a started day as a day, and ends at the deadline', () => {
    expect(daysLeft('2027-01-15T22:59:59Z', NOW)).toEqual({ kind: 'days', days: 41 });
    expect(daysLeft('2026-12-06T20:00:00Z', NOW)).toEqual({ kind: 'today' });
    expect(daysLeft('2026-12-06T10:00:00Z', NOW)).toEqual({ kind: 'ended' });
    expect(daysLeft('not a date', NOW)).toEqual({ kind: 'ended' });
  });

  it('picks the backer wording by count and degrades unknown states', () => {
    expect(backersKey(0)).toBe('crowdfunding.backers.none');
    expect(backersKey(1)).toBe('crowdfunding.backers.one');
    expect(backersKey(2)).toBe('crowdfunding.backers.other');
    expect(campaignStateLook('FUNDED').glyph).toBe('✓');
    expect(campaignStateLook('SOMETHING_NEW').labelKey).toBe('crowdfunding.state.unknown');
  });

  it('maps contract events and degrades an unknown one', () => {
    expect(eventLabelKey('contract.delivery.approved')).toBe(
      'crowdfunding.contract.event.deliveryApproved',
    );
    expect(eventLabelKey('contract.brand.new')).toBe('crowdfunding.contract.event.unknown');
  });
});

describe('deadlines', () => {
  it('turns a date into the last second of that day in Tunis (UTC+1)', () => {
    expect(deadlineFromDate('2027-01-15')).toBe('2027-01-15T22:59:59Z');
    expect(deadlineFromDate(' 2027-07-01 ')).toBe('2027-07-01T22:59:59Z');
  });

  it('rejects text that is not a real date', () => {
    expect(deadlineFromDate('15/01/2027')).toBeNull();
    expect(deadlineFromDate('2027-02-30')).toBeNull();
    expect(deadlineFromDate('')).toBeNull();
  });

  it('computes the quick-deadline dates in Tunis time', () => {
    expect(dateInDays(30, NOW)).toBe('2027-01-05');
    expect(dateInDays(14, new Date('2026-12-06T23:30:00Z'))).toBe('2026-12-21');
  });
});

describe('validation', () => {
  const good = {
    title: ' Atelier loom ',
    story: '',
    goal: '2 000',
    deadline: '2027-01-15',
    reward: 'A scarf',
  };

  it('accepts a campaign and trims it into the contract body', () => {
    expect(validateCampaign({ ...good, goal: '2000' }, NOW)).toEqual({
      ok: true,
      body: {
        title: 'Atelier loom',
        description: '',
        reward_description: 'A scarf',
        goal_minor: 200000,
        deadline: '2027-01-15T22:59:59Z',
      },
    });
  });

  it('applies the goal minimum of 10.00 EUR and the title and reward limits', () => {
    const result = validateCampaign(
      { ...good, goal: '9.99', title: 'x'.repeat(121), reward: ' ' },
      NOW,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toMatchObject({
        goal: 'goalTooLow',
        title: 'titleTooLong',
        reward: 'rewardRequired',
      });
    }
    expect(validateCampaign({ ...good, goal: '10' }, NOW).ok).toBe(true);
  });

  it('requires a delivery note and keeps the tracking reference optional', () => {
    expect(validateDelivery(' ', '')).toEqual({ ok: false, errors: { note: 'noteRequired' } });
    expect(validateDelivery('Posted', '')).toEqual({
      ok: true,
      body: { note: 'Posted', tracking_reference: null },
    });
  });

  it('requires an amount, 1 to 99 rewards, an email, a name and the ticked terms', () => {
    const base = { amount: '40', units: '2', email: 'a@b.fr', name: 'Lea', terms: true };
    expect(validatePledge(base)).toEqual({
      ok: true,
      body: {
        backer_email: 'a@b.fr',
        backer_name: 'Lea',
        amount_minor: 4000,
        reward_units: 2,
        accept_terms: true,
      },
    });
    for (const [patch, field] of [
      [{ amount: '0' }, 'amount'],
      [{ amount: 'abc' }, 'amount'],
      [{ units: '0' }, 'units'],
      [{ units: '100' }, 'units'],
      [{ email: 'a@b' }, 'email'],
      [{ name: ' ' }, 'name'],
      [{ terms: false }, 'terms'],
    ] as const) {
      const result = validatePledge({ ...base, ...patch });
      expect(result.ok).toBe(false);
      if (!result.ok) expect(Object.keys(result.errors)).toContain(field);
    }
  });
});

describe('copy', () => {
  it('has the same keys in French and darija as in English', () => {
    expect(Object.keys(crowdfundingFr).sort()).toEqual(Object.keys(crowdfundingEn).sort());
    expect(Object.keys(crowdfundingArTN).sort()).toEqual(Object.keys(crowdfundingEn).sort());
  });

  it('prefixes every key and keeps placeholders identical in all languages', () => {
    for (const [key, value] of Object.entries(crowdfundingEn)) {
      expect(key.startsWith('crowdfunding.')).toBe(true);
      const holes = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
      expect(holes(crowdfundingFr[key as keyof typeof crowdfundingFr])).toEqual(holes(value));
      expect(holes(crowdfundingArTN[key as keyof typeof crowdfundingArTN])).toEqual(holes(value));
    }
  });

  it('keeps seller words ("fee", "release") off the public pages', () => {
    const publicKeys = Object.entries(crowdfundingEn).filter(([key]) =>
      /^crowdfunding\.(pub|pledge|pledgeStatus)\./.test(key),
    );
    expect(publicKeys.length).toBeGreaterThan(30);
    for (const [, value] of publicKeys) {
      expect(value.toLowerCase()).not.toMatch(/\bfees?\b/);
      expect(value.toLowerCase()).not.toContain('release');
    }
  });

  it('builds the share link from the campaign id', () => {
    expect(campaignShareUrl('abc')).toMatch(/\/c\/abc$/);
  });
});
