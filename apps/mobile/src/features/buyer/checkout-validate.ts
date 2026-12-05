import type { Lang } from '@wassla/ui';
import { parseWholeNumber } from '../../lib/money-input';
import type { CreateOrderRequest } from './buyer-api';

export interface CheckoutValues {
  email: string;
  name: string;
  country: string;
  line1: string;
  line2: string;
  postalCode: string;
  city: string;
  quantity: string;
  terms: boolean;
}

export type CheckoutField = keyof CheckoutValues;

export type CheckoutError =
  | 'emailRequired'
  | 'emailInvalid'
  | 'nameRequired'
  | 'line1Required'
  | 'postalCodeRequired'
  | 'cityRequired'
  | 'quantityInvalid'
  | 'termsRequired';

export type CheckoutValidation =
  | { ok: true; body: CreateOrderRequest }
  | { ok: false; errors: Partial<Record<CheckoutField, CheckoutError>> };

/** What the link allows: how many can be bought and where it can be sent. */
export interface CheckoutRules {
  maxQuantity: number;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function emptyCheckout(country: string): CheckoutValues {
  return {
    email: '',
    name: '',
    country,
    line1: '',
    line2: '',
    postalCode: '',
    city: '',
    quantity: '1',
    terms: false,
  };
}

/** The quantity the form holds, or null when it is not a whole number in range. */
export function parseQuantity(text: string, rules: CheckoutRules): number | null {
  const quantity = parseWholeNumber(text);
  return quantity === null || quantity < 1 || quantity > rules.maxQuantity ? null : quantity;
}

/** Checks one field on blur. The terms box is never pre-ticked, and must be ticked to continue. */
export function validateCheckoutField(
  field: CheckoutField,
  values: CheckoutValues,
  rules: CheckoutRules,
): CheckoutError | undefined {
  switch (field) {
    case 'email': {
      const email = values.email.trim();
      if (email === '') return 'emailRequired';
      return EMAIL.test(email) ? undefined : 'emailInvalid';
    }
    case 'name':
      return values.name.trim() === '' ? 'nameRequired' : undefined;
    case 'line1':
      return values.line1.trim() === '' ? 'line1Required' : undefined;
    case 'postalCode':
      return values.postalCode.trim() === '' ? 'postalCodeRequired' : undefined;
    case 'city':
      return values.city.trim() === '' ? 'cityRequired' : undefined;
    case 'quantity':
      return parseQuantity(values.quantity, rules) === null ? 'quantityInvalid' : undefined;
    case 'terms':
      return values.terms ? undefined : 'termsRequired';
    case 'country':
    case 'line2':
      return undefined;
  }
}

const REQUIRED: CheckoutField[] = [
  'email',
  'name',
  'line1',
  'postalCode',
  'city',
  'quantity',
  'terms',
];

/** Validates everything and, when valid, builds the exact request body for the contract. */
export function validateCheckout(
  values: CheckoutValues,
  rules: CheckoutRules,
  lang: Lang,
): CheckoutValidation {
  const errors: Partial<Record<CheckoutField, CheckoutError>> = {};
  for (const field of REQUIRED) {
    const error = validateCheckoutField(field, values, rules);
    if (error) errors[field] = error;
  }
  const quantity = parseQuantity(values.quantity, rules);
  if (Object.keys(errors).length > 0 || quantity === null) return { ok: false, errors };

  const line2 = values.line2.trim();
  return {
    ok: true,
    body: {
      buyer_email: values.email.trim(),
      buyer_name: values.name.trim(),
      address: {
        line1: values.line1.trim(),
        line2: line2 === '' ? null : line2,
        postal_code: values.postalCode.trim(),
        city: values.city.trim(),
        country: values.country,
      },
      quantity,
      language: lang,
      accept_terms: true,
    },
  };
}
