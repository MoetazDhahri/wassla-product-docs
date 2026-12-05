/**
 * Payment-link domain rules, `P4-004`.
 *
 * The link is the seller's product offer: one product, a fixed EUR price, a
 * stock count, the countries it ships to and an expiry. A limit reached here
 * blocks `P4-007` from saving a link and `P1-010` from starting a checkout.
 *
 * Everything is a pure function of the link, the caller's clock and the
 * caller's country. Nothing reads the system time and nothing writes to a
 * database; the API layer in `P4-007` owns persistence.
 */

import type {
  CreatedVia,
  DestinationCountry,
  LinkGuard,
  LinkStatus,
  PaymentLink,
  ReceiveCurrency,
} from './types.ts';

/** Countries Wassla serves, `BR-ORD-12`. */
export const SERVED_COUNTRIES: readonly DestinationCountry[] = ['FR', 'IT', 'DE'];

export const TITLE_MIN_LENGTH = 3;
export const TITLE_MAX_LENGTH = 80;
export const DESCRIPTION_MAX_LENGTH = 500;
export const POLICY_MAX_LENGTH = 300;

/** Unit price floor, `BL12` §2.1 `[PROPOSED]`. */
export const MIN_UNIT_PRICE_MINOR = 100;
export const MIN_QUANTITY = 1;
export const MAX_QUANTITY = 999;

/** Expiry window, `BR-CHK-02`: default 7 days, minimum 1, maximum 30. */
export const DEFAULT_EXPIRY_DAYS = 7;
export const MIN_EXPIRY_DAYS = 1;
export const MAX_EXPIRY_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1_000;

/** Raised on a field that cannot be saved. It names the field, never the person. */
export class LinkValidationError extends Error {
  readonly field: string;

  constructor(field: string, message: string) {
    super(`${field}: ${message}`);
    this.name = 'LinkValidationError';
    this.field = field;
  }
}

export interface CreateLinkInput {
  id: string;
  sellerId: string;
  slug: string;
  title: string;
  description?: string;
  imageFileIds?: readonly string[];
  goodsCategory: string;
  unitPriceMinor: number;
  shippingMinor?: number;
  allowedCountries: readonly DestinationCountry[];
  quantityTotal?: number;
  refundPolicyText?: string;
  receiveCurrency?: ReceiveCurrency;
  /** Defaults to `now + 7 days` (`BR-ORD-01`). */
  expiresAt?: Date;
  createdVia?: CreatedVia;
  agentRunId?: string;
  pricingVersion: string;
  /** The caller's clock. */
  now: Date;
}

function assertValidDate(value: Date, field: string): Date {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw new LinkValidationError(field, 'must be a valid date');
  }
  return value;
}

function assertIntegerInRange(value: number, field: string, min: number, max: number): number {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new LinkValidationError(field, `must be an integer from ${min} to ${max}`);
  }
  return value;
}

/**
 * A public identifier must carry at least 128 bits of randomness and must not
 * be sequential (`BR-CHK-01`). Base64url of 16 bytes is 22 characters.
 */
export function isUnguessableId(value: string): boolean {
  return typeof value === 'string' && value.length >= 22 && /^[A-Za-z0-9_-]+$/.test(value);
}

function validateText(value: string, field: string, min: number, max: number): string {
  if (typeof value !== 'string') {
    throw new LinkValidationError(field, 'must be text');
  }
  const trimmed = value.trim();
  if (trimmed.length < min || trimmed.length > max) {
    throw new LinkValidationError(field, `must be ${min} to ${max} characters`);
  }
  return trimmed;
}

/**
 * Builds a `DRAFT` link and validates every field of `BL12` §2.2.
 *
 * The seller-level checks (L0 cannot share) and the per-order limit belong to
 * `P2` and `P4-008`; this function only enforces what the link itself owns.
 */
export function createPaymentLink(input: CreateLinkInput): PaymentLink {
  const now = assertValidDate(input.now, 'now');

  if (!isUnguessableId(input.id)) {
    throw new LinkValidationError('id', 'needs at least 128 bits of randomness');
  }
  if (typeof input.slug !== 'string' || input.slug.length === 0) {
    throw new LinkValidationError('slug', 'is required');
  }
  if (typeof input.sellerId !== 'string' || input.sellerId.length === 0) {
    throw new LinkValidationError('sellerId', 'is required');
  }

  const title = validateText(input.title, 'title', TITLE_MIN_LENGTH, TITLE_MAX_LENGTH);
  const description =
    input.description === undefined
      ? undefined
      : validateText(input.description, 'description', 0, DESCRIPTION_MAX_LENGTH);
  const refundPolicyText =
    input.refundPolicyText === undefined
      ? undefined
      : validateText(input.refundPolicyText, 'refundPolicyText', 0, POLICY_MAX_LENGTH);

  const unitPriceMinor = assertIntegerInRange(
    input.unitPriceMinor,
    'unitPriceMinor',
    MIN_UNIT_PRICE_MINOR,
    Number.MAX_SAFE_INTEGER,
  );
  const shippingMinor = assertIntegerInRange(
    input.shippingMinor ?? 0,
    'shippingMinor',
    0,
    Number.MAX_SAFE_INTEGER,
  );
  const quantityTotal = assertIntegerInRange(
    input.quantityTotal ?? 1,
    'quantityTotal',
    MIN_QUANTITY,
    MAX_QUANTITY,
  );

  if (!Array.isArray(input.allowedCountries) || input.allowedCountries.length === 0) {
    throw new LinkValidationError('allowedCountries', 'needs at least one served country');
  }
  for (const country of input.allowedCountries) {
    if (!SERVED_COUNTRIES.includes(country)) {
      throw new LinkValidationError(
        'allowedCountries',
        `${country} is not served; only France, Italy and Germany are (BR-ORD-12)`,
      );
    }
  }
  const countries = [...new Set(input.allowedCountries)];

  const expiresAt =
    input.expiresAt === undefined
      ? new Date(now.getTime() + DEFAULT_EXPIRY_DAYS * DAY_MS)
      : assertValidDate(input.expiresAt, 'expiresAt');

  const minExpiry = now.getTime() + MIN_EXPIRY_DAYS * DAY_MS;
  const maxExpiry = now.getTime() + MAX_EXPIRY_DAYS * DAY_MS;
  if (expiresAt.getTime() <= now.getTime()) {
    throw new LinkValidationError('expiresAt', 'must be in the future');
  }
  if (expiresAt.getTime() < minExpiry) {
    throw new LinkValidationError('expiresAt', `must be at least ${MIN_EXPIRY_DAYS} day away`);
  }
  if (expiresAt.getTime() > maxExpiry) {
    throw new LinkValidationError(
      'expiresAt',
      `must be at most ${MAX_EXPIRY_DAYS} days away (BR-CHK-02)`,
    );
  }

  if (typeof input.goodsCategory !== 'string' || input.goodsCategory.length === 0) {
    throw new LinkValidationError('goodsCategory', 'is required');
  }
  if (typeof input.pricingVersion !== 'string' || input.pricingVersion.length === 0) {
    throw new LinkValidationError('pricingVersion', 'is required');
  }

  const imageFileIds = [...(input.imageFileIds ?? [])];
  if (imageFileIds.length > 5) {
    throw new LinkValidationError('imageFileIds', 'allows at most 5 images');
  }

  return {
    id: input.id,
    sellerId: input.sellerId,
    slug: input.slug,
    title,
    ...(description === undefined ? {} : { description }),
    imageFileIds,
    goodsCategory: input.goodsCategory,
    unitPriceMinor,
    shippingMinor,
    currency: 'EUR',
    receiveCurrency: input.receiveCurrency ?? 'EUR',
    allowedCountries: countries,
    quantityTotal,
    quantityRemaining: quantityTotal,
    ...(refundPolicyText === undefined ? {} : { refundPolicyText }),
    status: 'DRAFT',
    expiresAt: new Date(expiresAt.getTime()),
    createdVia: input.createdVia ?? 'APP',
    ...(input.agentRunId === undefined ? {} : { agentRunId: input.agentRunId }),
    pricingVersion: input.pricingVersion,
    createdAt: new Date(now.getTime()),
    updatedAt: new Date(now.getTime()),
    version: 1,
  };
}

/**
 * `BR-ORD-13`: quantity above 1 makes the link reusable; a single-use link is
 * paid once and then has no stock left.
 */
export function isReusable(link: PaymentLink): boolean {
  return link.quantityTotal > 1;
}

/** The order total for a given quantity, in EUR cents (`BR-ORD-10`). */
export function orderTotalMinor(link: PaymentLink, quantity: number): number {
  // An order can only take stock that is still there. Checking `quantityTotal`
  // here would let a link with one unit left price an order for three.
  return amountFor(link, quantity, link.quantityRemaining);
}

/**
 * The worst-case total of the link, used by the per-order limit check at
 * creation (CP-1) before a buyer picks a quantity. It is independent of the
 * remaining stock, because CP-1 runs when the link is saved.
 */
export function linkTotalMinor(link: PaymentLink): number {
  return amountFor(link, link.quantityTotal, link.quantityTotal);
}

function amountFor(link: PaymentLink, quantity: number, available: number): number {
  assertIntegerInRange(quantity, 'quantity', 1, available);
  const total = link.unitPriceMinor * quantity + link.shippingMinor;
  if (!Number.isSafeInteger(total)) {
    throw new LinkValidationError('total', 'overflows the safe integer range');
  }
  return total;
}

/** How many units a buyer may still order. */
export function availableQuantity(link: PaymentLink): number {
  return Math.max(0, Math.min(link.quantityRemaining, link.quantityTotal));
}

/**
 * The status a checkout should see. An `ACTIVE` link past its expiry reads as
 * `EXPIRED` even before a timer writes the column; `SOLD_OUT` is derived from
 * `quantityRemaining` and is not a stored state.
 */
export function effectiveStatus(link: PaymentLink, now: Date): LinkStatus {
  if (link.status === 'ACTIVE' && now.getTime() >= link.expiresAt.getTime()) {
    return 'EXPIRED';
  }
  return link.status;
}

export interface CheckLinkOptions {
  now: Date;
  /** The buyer's country, when the checkout knows it (BY-01 or BY-02). */
  country?: DestinationCountry;
}

/**
 * The checkout guard of `BL12` §5, in the documented order: not found, paused,
 * expired, sold out, country not served.
 *
 * A `DRAFT` link is not public yet, so it reads as not found. A `DISABLED`
 * link is taken down by Ops and must not reveal why, so it also reads as not
 * found.
 */
export function checkLink(link: PaymentLink | undefined, options: CheckLinkOptions): LinkGuard {
  if (!link) return 'LINK_NOT_FOUND';
  if (link.status === 'DRAFT' || link.status === 'DISABLED') return 'LINK_NOT_FOUND';
  if (link.status === 'PAUSED') return 'LINK_PAUSED';
  if (effectiveStatus(link, options.now) === 'EXPIRED') return 'LINK_EXPIRED';
  if (link.quantityRemaining <= 0) return 'OUT_OF_STOCK';
  if (options.country !== undefined && !link.allowedCountries.includes(options.country)) {
    return 'COUNTRY_NOT_SERVED';
  }
  return 'OK';
}

/** True when a buyer could pay the link right now. */
export function isPayable(link: PaymentLink, now: Date, country?: DestinationCountry): boolean {
  return checkLink(link, { now, ...(country === undefined ? {} : { country }) }) === 'OK';
}

/**
 * A draft, or a paused link, becomes active. An expired link cannot be
 * reactivated without a new expiry, which is an edit, not a transition.
 */
export function activateLink(link: PaymentLink, now: Date): PaymentLink {
  if (link.status !== 'DRAFT' && link.status !== 'PAUSED') {
    throw new LinkValidationError('status', `cannot activate a ${link.status} link`);
  }
  if (now.getTime() >= link.expiresAt.getTime()) {
    throw new LinkValidationError('expiresAt', 'the link is already past its expiry');
  }
  if (link.quantityRemaining <= 0) {
    throw new LinkValidationError('quantityRemaining', 'there is no stock left to sell');
  }
  return {
    ...link,
    status: 'ACTIVE',
    updatedAt: new Date(now.getTime()),
    version: link.version + 1,
  };
}

/** The seller pauses the link; open orders continue (`BL12` §2.3). */
export function pauseLink(link: PaymentLink, now: Date): PaymentLink {
  if (link.status !== 'ACTIVE') {
    throw new LinkValidationError('status', `cannot pause a ${link.status} link`);
  }
  return {
    ...link,
    status: 'PAUSED',
    updatedAt: new Date(now.getTime()),
    version: link.version + 1,
  };
}

/** Ops disables the link for prohibited goods, fraud or a legal request. */
export function disableLink(link: PaymentLink, now: Date): PaymentLink {
  if (link.status === 'DISABLED') {
    throw new LinkValidationError('status', 'the link is already disabled');
  }
  return {
    ...link,
    status: 'DISABLED',
    updatedAt: new Date(now.getTime()),
    version: link.version + 1,
  };
}
