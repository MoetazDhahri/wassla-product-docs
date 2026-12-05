import { MIN_ORDER_TOTAL_MINOR, buyerTotalMinor } from '@wassla/domain';
import type { components } from '@wassla/api-client';
import { parseMoneyInput, parseWholeNumber } from '../../lib/money-input';

export type CreateLinkRequest = components['schemas']['CreateLinkRequest'];

export interface CreateLinkValues {
  title: string;
  description: string;
  price: string;
  quantity: string;
  shipping: string;
}

export type CreateLinkField = keyof CreateLinkValues;

export type FieldError =
  'titleRequired' | 'priceInvalid' | 'priceTooLow' | 'quantityInvalid' | 'shippingInvalid';

export type Validation =
  | { ok: true; body: CreateLinkRequest }
  | { ok: false; errors: Partial<Record<CreateLinkField, FieldError>> };

export const EMPTY_VALUES: CreateLinkValues = {
  title: '',
  description: '',
  price: '',
  quantity: '1',
  shipping: '0',
};

/** Checks one field the way the contract and BR-ORD-10 require. Used on blur. */
export function validateField(
  field: CreateLinkField,
  values: CreateLinkValues,
): FieldError | undefined {
  switch (field) {
    case 'title':
      return values.title.trim() === '' || values.title.trim().length > 120
        ? 'titleRequired'
        : undefined;
    case 'price': {
      const price = parseMoneyInput(values.price);
      if (!price.ok || price.minor <= 0) return 'priceInvalid';
      return totalError(values);
    }
    case 'quantity': {
      const quantity = parseWholeNumber(values.quantity);
      return quantity === null || quantity < 1 || quantity > 99 ? 'quantityInvalid' : undefined;
    }
    case 'shipping':
      return parseMoneyInput(values.shipping).ok ? undefined : 'shippingInvalid';
    case 'description':
      return undefined;
  }
}

function totalError(values: CreateLinkValues): FieldError | undefined {
  const preview = previewTotal(values);
  return preview !== null && preview < MIN_ORDER_TOTAL_MINOR ? 'priceTooLow' : undefined;
}

/** Price × quantity + shipping in cents, or null while the inputs are incomplete. */
export function previewTotal(values: CreateLinkValues): number | null {
  const price = parseMoneyInput(values.price);
  const shipping = parseMoneyInput(values.shipping);
  const quantity = parseWholeNumber(values.quantity);
  if (
    !price.ok ||
    !shipping.ok ||
    quantity === null ||
    quantity < 1 ||
    quantity > 99 ||
    price.minor <= 0
  ) {
    return null;
  }
  return buyerTotalMinor({ unitPriceMinor: price.minor, quantity, shippingMinor: shipping.minor });
}

export function validateAll(values: CreateLinkValues): Validation {
  const errors: Partial<Record<CreateLinkField, FieldError>> = {};
  for (const field of ['title', 'price', 'quantity', 'shipping'] as const) {
    const error = validateField(field, values);
    if (error) errors[field] = error;
  }
  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  const price = parseMoneyInput(values.price);
  const shipping = parseMoneyInput(values.shipping);
  const quantity = parseWholeNumber(values.quantity);
  if (!price.ok || !shipping.ok || quantity === null) {
    return { ok: false, errors: { price: 'priceInvalid' } };
  }

  const description = values.description.trim();
  return {
    ok: true,
    body: {
      title: values.title.trim(),
      amount_minor: price.minor,
      currency: 'EUR',
      shipping_minor: shipping.minor,
      quantity,
      ...(description !== '' ? { description } : {}),
    },
  };
}
