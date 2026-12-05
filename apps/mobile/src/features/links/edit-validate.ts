import { parseMoneyInput } from '../../lib/money-input';
import type { Link } from './fetch-links';
import type { UpdateLinkRequest } from './link-api';

export interface EditValues {
  title: string;
  price: string;
  shipping: string;
}

export type EditField = keyof EditValues;

export type EditError = 'titleRequired' | 'priceInvalid' | 'shippingInvalid';

export type EditValidation =
  | { ok: true; body: UpdateLinkRequest }
  | { ok: false; errors: Partial<Record<EditField, EditError>>; nothingChanged: boolean };

/** Starts the edit form from what the link has now, in the same shape the seller types. */
export function editValuesFrom(link: Link): EditValues {
  return {
    title: link.title,
    price: minorToInput(link.amount_minor),
    shipping: minorToInput(link.shipping_minor),
  };
}

function minorToInput(minor: number): string {
  const whole = Math.floor(minor / 100);
  const cents = minor % 100;
  return cents === 0 ? String(whole) : `${whole}.${String(cents).padStart(2, '0')}`;
}

export function validateEditField(field: EditField, values: EditValues): EditError | undefined {
  switch (field) {
    case 'title':
      return values.title.trim() === '' || values.title.trim().length > 120
        ? 'titleRequired'
        : undefined;
    case 'price': {
      const price = parseMoneyInput(values.price);
      return !price.ok || price.minor <= 0 ? 'priceInvalid' : undefined;
    }
    case 'shipping':
      return parseMoneyInput(values.shipping).ok ? undefined : 'shippingInvalid';
  }
}

/**
 * Builds a PATCH body with only the fields that differ from the link, so an edit
 * never overwrites something the seller did not touch. The minimum order total is
 * left to the server because the link's quantity is not part of the read model.
 */
export function validateEdit(link: Link, values: EditValues): EditValidation {
  const errors: Partial<Record<EditField, EditError>> = {};
  for (const field of ['title', 'price', 'shipping'] as const) {
    const error = validateEditField(field, values);
    if (error) errors[field] = error;
  }
  if (Object.keys(errors).length > 0) {
    return { ok: false, errors, nothingChanged: false };
  }

  const price = parseMoneyInput(values.price);
  const shipping = parseMoneyInput(values.shipping);
  const title = values.title.trim();
  const body: UpdateLinkRequest = {};
  if (title !== link.title) body.title = title;
  if (price.ok && price.minor !== link.amount_minor) body.amount_minor = price.minor;
  if (shipping.ok && shipping.minor !== link.shipping_minor) body.shipping_minor = shipping.minor;

  if (Object.keys(body).length === 0) {
    return { ok: false, errors: {}, nothingChanged: true };
  }
  return { ok: true, body };
}
