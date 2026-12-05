import type { components } from '@wassla/api-client';
import { parseMoneyInput, parseWholeNumber } from '../../lib/money-input';

export type CreateCampaignRequest = components['schemas']['CreateCampaignRequest'];
export type CreatePledgeRequest = components['schemas']['CreatePledgeRequest'];

/** Limits from `CreateCampaignRequest`, `DeliveryDeclarationRequest` and `@wassla/crowdfunding`. */
export const MIN_GOAL_MINOR = 1_000;
export const MAX_TITLE = 120;
export const MAX_STORY = 2_000;
export const MAX_REWARD = 500;
export const MAX_NOTE = 1_000;
export const MAX_TRACKING = 100;

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
/** Tunis is UTC+1 all year (no daylight saving since 2009). */
const TUNIS_OFFSET_HOURS = 1;

/**
 * A date the seller typed (`2027-01-15`) as the last second of that day in Tunis, as an ISO instant
 * (`2027-01-15T22:59:59Z`). Null when it is not a real calendar date.
 */
export function deadlineFromDate(text: string): string | null {
  const match = DATE.exec(text.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  const end = new Date(Date.UTC(year, month - 1, day, 23 - TUNIS_OFFSET_HOURS, 59, 59));
  return end.toISOString().replace('.000Z', 'Z');
}

/** `YYYY-MM-DD` in Tunis time, `days` from `now`. Used by the quick-deadline chips. */
export function dateInDays(days: number, now: Date): string {
  const shifted = new Date(now.getTime() + (TUNIS_OFFSET_HOURS * 60 + days * 24 * 60) * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
}

export interface CampaignValues {
  title: string;
  story: string;
  goal: string;
  deadline: string;
  reward: string;
}

export type CampaignField = keyof CampaignValues;

export type CampaignError =
  | 'titleRequired'
  | 'titleTooLong'
  | 'storyTooLong'
  | 'goalInvalid'
  | 'goalTooLow'
  | 'deadlineInvalid'
  | 'deadlinePast'
  | 'rewardRequired'
  | 'rewardTooLong';

/** A 30-day deadline is pre-filled so the seller starts from a sensible default. */
export function emptyCampaign(now: Date): CampaignValues {
  return { title: '', story: '', goal: '', deadline: dateInDays(30, now), reward: '' };
}

export function validateCampaignField(
  field: CampaignField,
  values: CampaignValues,
  now: Date,
): CampaignError | undefined {
  switch (field) {
    case 'title':
      if (values.title.trim() === '') return 'titleRequired';
      return values.title.trim().length > MAX_TITLE ? 'titleTooLong' : undefined;
    case 'story':
      return values.story.length > MAX_STORY ? 'storyTooLong' : undefined;
    case 'goal': {
      const goal = parseMoneyInput(values.goal);
      if (!goal.ok) return 'goalInvalid';
      return goal.minor < MIN_GOAL_MINOR ? 'goalTooLow' : undefined;
    }
    case 'deadline': {
      const iso = deadlineFromDate(values.deadline);
      if (iso === null) return 'deadlineInvalid';
      return new Date(iso).getTime() <= now.getTime() ? 'deadlinePast' : undefined;
    }
    case 'reward':
      if (values.reward.trim() === '') return 'rewardRequired';
      return values.reward.trim().length > MAX_REWARD ? 'rewardTooLong' : undefined;
  }
}

const FIELDS: readonly CampaignField[] = ['title', 'story', 'goal', 'deadline', 'reward'];

export type CampaignValidation =
  | { ok: true; body: CreateCampaignRequest }
  | { ok: false; errors: Partial<Record<CampaignField, CampaignError>> };

export function validateCampaign(values: CampaignValues, now: Date): CampaignValidation {
  const errors: Partial<Record<CampaignField, CampaignError>> = {};
  for (const field of FIELDS) {
    const error = validateCampaignField(field, values, now);
    if (error) errors[field] = error;
  }
  const goal = parseMoneyInput(values.goal);
  const deadline = deadlineFromDate(values.deadline);
  if (Object.keys(errors).length > 0 || !goal.ok || deadline === null) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    body: {
      title: values.title.trim(),
      description: values.story.trim(),
      reward_description: values.reward.trim(),
      goal_minor: goal.minor,
      deadline,
    },
  };
}

export type DeliveryError = 'noteRequired' | 'noteTooLong' | 'trackingTooLong';

export interface DeliveryBody {
  note: string;
  tracking_reference: string | null;
}

export type DeliveryValidation =
  | { ok: true; body: DeliveryBody }
  | { ok: false; errors: { note?: DeliveryError; tracking?: DeliveryError } };

export function validateDelivery(note: string, tracking: string): DeliveryValidation {
  const errors: { note?: DeliveryError; tracking?: DeliveryError } = {};
  if (note.trim() === '') errors.note = 'noteRequired';
  else if (note.trim().length > MAX_NOTE) errors.note = 'noteTooLong';
  if (tracking.trim().length > MAX_TRACKING) errors.tracking = 'trackingTooLong';
  if (errors.note || errors.tracking) return { ok: false, errors };
  return {
    ok: true,
    body: {
      note: note.trim(),
      tracking_reference: tracking.trim() === '' ? null : tracking.trim(),
    },
  };
}

export interface PledgeValues {
  amount: string;
  units: string;
  email: string;
  name: string;
  terms: boolean;
}

export type PledgeField = keyof PledgeValues;

export type PledgeError =
  | 'amountInvalid'
  | 'amountZero'
  | 'unitsInvalid'
  | 'emailRequired'
  | 'emailInvalid'
  | 'nameRequired'
  | 'termsRequired';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** The terms box is never pre-ticked. One reward is the sensible default. */
export const EMPTY_PLEDGE: PledgeValues = {
  amount: '',
  units: '1',
  email: '',
  name: '',
  terms: false,
};

export function validatePledgeField(
  field: PledgeField,
  values: PledgeValues,
): PledgeError | undefined {
  switch (field) {
    case 'amount': {
      const amount = parseMoneyInput(values.amount);
      if (!amount.ok) return 'amountInvalid';
      return amount.minor < 1 ? 'amountZero' : undefined;
    }
    case 'units': {
      const units = parseWholeNumber(values.units);
      return units === null || units < 1 || units > 99 ? 'unitsInvalid' : undefined;
    }
    case 'email': {
      const email = values.email.trim();
      if (email === '') return 'emailRequired';
      return EMAIL.test(email) ? undefined : 'emailInvalid';
    }
    case 'name':
      return values.name.trim() === '' ? 'nameRequired' : undefined;
    case 'terms':
      return values.terms ? undefined : 'termsRequired';
  }
}

export type PledgeBody = Omit<CreatePledgeRequest, 'return_url' | 'language'>;

export type PledgeValidation =
  { ok: true; body: PledgeBody } | { ok: false; errors: Partial<Record<PledgeField, PledgeError>> };

const PLEDGE_FIELDS: readonly PledgeField[] = ['amount', 'units', 'email', 'name', 'terms'];

export function validatePledge(values: PledgeValues): PledgeValidation {
  const errors: Partial<Record<PledgeField, PledgeError>> = {};
  for (const field of PLEDGE_FIELDS) {
    const error = validatePledgeField(field, values);
    if (error) errors[field] = error;
  }
  const amount = parseMoneyInput(values.amount);
  const units = parseWholeNumber(values.units);
  if (Object.keys(errors).length > 0 || !amount.ok || units === null) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    body: {
      backer_email: values.email.trim(),
      backer_name: values.name.trim(),
      amount_minor: amount.minor,
      reward_units: units,
      accept_terms: true,
    },
  };
}
