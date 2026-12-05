import type { DisputeReason, OpenDisputeRequest } from './buyer-api';

export const PROBLEM_TEXT_MAX = 2000;

export const DISPUTE_REASONS: readonly DisputeReason[] = [
  'NOT_RECEIVED',
  'NOT_AS_DESCRIBED',
  'DAMAGED',
  'OTHER',
];

export interface ProblemValues {
  reason: DisputeReason | null;
  text: string;
  contact: string;
}

export type ProblemField = keyof ProblemValues;
export type ProblemError = 'reasonRequired' | 'textRequired' | 'contactRequired';

export type ProblemValidation =
  | { ok: true; body: OpenDisputeRequest }
  | { ok: false; errors: Partial<Record<ProblemField, ProblemError>> };

export const emptyProblem: ProblemValues = { reason: null, text: '', contact: '' };

export function validateProblemField(
  field: ProblemField,
  values: ProblemValues,
): ProblemError | undefined {
  switch (field) {
    case 'reason':
      return values.reason === null ? 'reasonRequired' : undefined;
    case 'text':
      return values.text.trim() === '' ? 'textRequired' : undefined;
    case 'contact':
      return values.contact.trim() === '' ? 'contactRequired' : undefined;
  }
}

const FIELDS: ProblemField[] = ['reason', 'text', 'contact'];

/** Validates the report and, when valid, builds the exact request body for the contract. */
export function validateProblem(values: ProblemValues): ProblemValidation {
  const errors: Partial<Record<ProblemField, ProblemError>> = {};
  for (const field of FIELDS) {
    const error = validateProblemField(field, values);
    if (error) errors[field] = error;
  }
  if (Object.keys(errors).length > 0 || values.reason === null) return { ok: false, errors };
  return {
    ok: true,
    body: {
      reason: values.reason,
      text: values.text.trim().slice(0, PROBLEM_TEXT_MAX),
      buyer_contact: values.contact.trim(),
    },
  };
}
