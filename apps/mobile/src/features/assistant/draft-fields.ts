import { PLANNING_RATE_MICRO, currencyExponent, currencyFactor } from '@wassla/domain';
import type { components } from '@wassla/api-client';
import type { MessageKey } from '../../i18n/messages';
import type { Proposal, ProposalParameters } from './assistant-api';

type Currency = components['schemas']['Currency'];

/** A single amount above this many TND needs a spoken-style question first (BR-AI-01). */
export const HIGH_VALUE_TND_MILLIMES = 1_000 * 1_000;

/** Parses what a seller types into minor units of `currency` without floating point. */
export function parseAmount(text: string, currency: Currency): number | null {
  const digits = currencyExponent(currency);
  const match = new RegExp(`^(\\d{1,9})(?:[.,](\\d{1,${digits}}))?$`).exec(text.trim());
  if (!match) return null;
  const fraction = (match[2] ?? '').padEnd(digits, '0');
  return Number(match[1]) * currencyFactor(currency) + Number(fraction === '' ? '0' : fraction);
}

/** Minor units back to what the field shows: "80", "80.5", "12.345". Western digits. */
export function amountToInput(minor: number, currency: Currency): string {
  const factor = currencyFactor(currency);
  const whole = Math.floor(minor / factor);
  const fraction = String(minor % factor)
    .padStart(currencyExponent(currency), '0')
    .replace(/0+$/, '');
  return fraction === '' ? String(whole) : `${whole}.${fraction}`;
}

/** True when one amount is above 1,000 TND. A euro amount is compared at the planning rate. */
export function isHighValue(minor: number, currency: Currency): boolean {
  const millimes =
    currency === 'TND' ? minor : Math.round((minor * 10 * PLANNING_RATE_MICRO) / 1_000_000);
  return millimes > HIGH_VALUE_TND_MILLIMES;
}

/** Every amount a draft would move, for the high-value check. */
export function draftAmounts(
  parameters: ProposalParameters,
): { minor: number; currency: Currency }[] {
  switch (parameters.kind) {
    case 'create_link':
      return [
        { minor: parameters.amount_minor, currency: parameters.currency },
        { minor: parameters.shipping_minor, currency: parameters.currency },
      ];
    case 'record_entry':
    case 'bill_payment':
      return [{ minor: parameters.amount_minor, currency: parameters.currency }];
    default:
      return [];
  }
}

/** The amount the question repeats back: the largest one that tripped the rule, else the main one. */
export function questionAmount(
  parameters: ProposalParameters,
): { minor: number; currency: Currency } | null {
  const amounts = draftAmounts(parameters);
  const high = amounts.find((a) => isHighValue(a.minor, a.currency));
  return high ?? amounts[0] ?? null;
}

/** Normalises `amount_minor` and `amount` to the same name. */
function fieldName(name: string): string {
  return name.replace(/_minor$/, '');
}

/** True when the server marked this parameter as under the 0.80 confidence threshold. */
export function isLowConfidence(proposal: Proposal, field: string): boolean {
  return proposal.low_confidence_fields.some((name) => fieldName(name) === fieldName(field));
}

export interface DraftQuestion {
  reason: 'low_confidence' | 'high_value';
}

/** The question to answer before saving, or null (BR-AI-01: confidence under 0.80 or a single amount above 1,000 TND). */
export function draftQuestion(proposal: Proposal): DraftQuestion | null {
  if (proposal.low_confidence_fields.length > 0) return { reason: 'low_confidence' };
  if (draftAmounts(proposal.parameters).some((a) => isHighValue(a.minor, a.currency))) {
    return { reason: 'high_value' };
  }
  return null;
}

/** The button names the result: "Create link", "Save sale". */
export function confirmVerbKey(parameters: ProposalParameters): MessageKey {
  switch (parameters.kind) {
    case 'create_link':
      return 'cards.draft.verb.create_link';
    case 'record_entry':
      return parameters.entry_kind === 'income'
        ? 'cards.draft.verb.record_income'
        : 'cards.draft.verb.record_expense';
    case 'bill_payment':
      return 'cards.draft.verb.bill_payment';
    case 'biller_change':
      return parameters.change === 'remove'
        ? 'cards.draft.verb.biller_remove'
        : 'cards.draft.verb.biller_save';
    default:
      return 'cards.draft.verb.generic';
  }
}

/** What the draft is, for the card title. */
export function draftKindKey(parameters: ProposalParameters): MessageKey {
  switch (parameters.kind) {
    case 'create_link':
      return 'cards.draft.kind.create_link';
    case 'record_entry':
      return parameters.entry_kind === 'income'
        ? 'cards.draft.kind.record_income'
        : 'cards.draft.kind.record_expense';
    case 'bill_payment':
      return 'cards.draft.kind.bill_payment';
    case 'biller_change':
      return 'cards.draft.kind.biller_change';
    default:
      return 'cards.draft.kind.generic';
  }
}

/** The editable fields as text, so a half-typed value is never lost. */
export type DraftForm = Record<string, string>;
export type DraftErrors = Record<string, MessageKey>;

export function formFromParameters(parameters: ProposalParameters): DraftForm {
  switch (parameters.kind) {
    case 'create_link':
      return {
        title: parameters.title,
        amount: amountToInput(parameters.amount_minor, parameters.currency),
        shipping: amountToInput(parameters.shipping_minor, parameters.currency),
        quantity: String(parameters.quantity),
      };
    case 'record_entry':
      return {
        entryKind: parameters.entry_kind,
        amount: amountToInput(parameters.amount_minor, parameters.currency),
        category: parameters.category_code,
        date: parameters.occurred_on,
        note: parameters.note ?? '',
        counterparty: parameters.counterparty_name ?? '',
      };
    default:
      return {};
  }
}

/** True when the kind has fields the seller can edit here. */
export function isEditable(parameters: ProposalParameters): boolean {
  return parameters.kind === 'create_link' || parameters.kind === 'record_entry';
}

function validDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

/** Checks one field; returns the message to show or null when it is valid. */
export function validateField(
  base: ProposalParameters,
  field: string,
  value: string,
): MessageKey | null {
  if (base.kind === 'create_link') {
    if (field === 'title')
      return value.trim() === '' || value.length > 120 ? 'cards.draft.error.title' : null;
    if (field === 'amount') {
      const minor = parseAmount(value, base.currency);
      return minor === null || minor <= 0 ? 'cards.draft.error.amount' : null;
    }
    if (field === 'shipping') {
      return parseAmount(value, base.currency) === null ? 'cards.draft.error.shipping' : null;
    }
    if (field === 'quantity') {
      return /^\d{1,2}$/.test(value.trim()) && Number(value) >= 1
        ? null
        : 'cards.draft.error.quantity';
    }
  }
  if (base.kind === 'record_entry') {
    if (field === 'amount') {
      const minor = parseAmount(value, base.currency);
      return minor === null || minor <= 0 ? 'cards.draft.error.amount' : null;
    }
    if (field === 'category') return value.trim() === '' ? 'cards.draft.error.category' : null;
    if (field === 'date') return validDate(value.trim()) ? null : 'cards.draft.error.date';
    if (field === 'note') return value.length > 200 ? 'cards.draft.error.note' : null;
  }
  return null;
}

/** Builds the PATCH body from the form, or the errors per field. */
export function parametersFromForm(
  base: ProposalParameters,
  form: DraftForm,
): { ok: true; parameters: ProposalParameters } | { ok: false; errors: DraftErrors } {
  const errors: DraftErrors = {};
  const fields =
    base.kind === 'create_link'
      ? ['title', 'amount', 'shipping', 'quantity']
      : base.kind === 'record_entry'
        ? ['amount', 'category', 'date', 'note']
        : [];
  for (const field of fields) {
    const problem = validateField(base, field, form[field] ?? '');
    if (problem) errors[field] = problem;
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  if (base.kind === 'create_link') {
    return {
      ok: true,
      parameters: {
        ...base,
        title: (form['title'] ?? '').trim(),
        amount_minor: parseAmount(form['amount'] ?? '', base.currency) ?? base.amount_minor,
        shipping_minor: parseAmount(form['shipping'] ?? '', base.currency) ?? base.shipping_minor,
        quantity: Number(form['quantity']),
      },
    };
  }
  if (base.kind === 'record_entry') {
    const note = (form['note'] ?? '').trim();
    const counterparty = (form['counterparty'] ?? '').trim();
    return {
      ok: true,
      parameters: {
        ...base,
        entry_kind: form['entryKind'] === 'expense' ? 'expense' : 'income',
        amount_minor: parseAmount(form['amount'] ?? '', base.currency) ?? base.amount_minor,
        category_code: (form['category'] ?? '').trim(),
        occurred_on: (form['date'] ?? '').trim(),
        note: note === '' ? null : note,
        counterparty_name: counterparty === '' ? null : counterparty,
      },
    };
  }
  return { ok: true, parameters: base };
}

/** True when the form no longer matches the draft the server holds. */
export function isDirty(base: ProposalParameters, form: DraftForm): boolean {
  const original = formFromParameters(base);
  return Object.keys(original).some((key) => (form[key] ?? '') !== original[key]);
}
