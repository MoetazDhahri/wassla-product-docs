import {
  MAX_ORDER_PAGE_SIZE,
  OPS_ORDER_STATES,
  OpsOrderFilterError,
  type OpsOrderFilter,
  type OpsOrderState,
  type OpsOrderSummary,
} from './types.js';

function parseInteger(value: string | undefined, field: string, minimum = 0): number | undefined {
  if (value === undefined || value.trim() === '') return undefined;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < minimum) {
    throw new OpsOrderFilterError(field, `${field} must be a non-negative integer.`);
  }
  return parsed;
}

function parseDate(value: string | undefined, field: string): Date | undefined {
  if (value === undefined || value.trim() === '') return undefined;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new OpsOrderFilterError(field, `${field} must be an ISO date.`);
  }
  return parsed;
}

function parseState(value: string | undefined): OpsOrderState | undefined {
  if (value === undefined || value.trim() === '') return undefined;
  if (!(OPS_ORDER_STATES as readonly string[]).includes(value)) {
    throw new OpsOrderFilterError('state', 'state is not a known order state.');
  }
  return value as OpsOrderState;
}

/** Parses the queue query string into the typed filter used by the repository. */
export function parseOrderFilter(
  params: Readonly<Record<string, string | undefined>>,
): OpsOrderFilter {
  const from = parseDate(params.from, 'from');
  const to = parseDate(params.to, 'to');
  if (from && to && from > to) {
    throw new OpsOrderFilterError('from', 'from must be before to.');
  }

  const state = parseState(params.state);
  const minTotalMinor = parseInteger(params.min_total, 'min_total');
  const maxTotalMinor = parseInteger(params.max_total, 'max_total');

  return {
    ...(state ? { state } : {}),
    ...(params.seller?.trim() ? { sellerId: params.seller.trim() } : {}),
    ...(minTotalMinor !== undefined ? { minTotalMinor } : {}),
    ...(maxTotalMinor !== undefined ? { maxTotalMinor } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
  };
}

export function parsePage(input: { limit?: string | undefined; offset?: string | undefined }): {
  limit: number;
  offset: number;
} {
  const limit = parseInteger(input.limit, 'limit', 1) ?? 25;
  const offset = parseInteger(input.offset, 'offset') ?? 0;
  if (limit > MAX_ORDER_PAGE_SIZE) {
    throw new OpsOrderFilterError('limit', `limit cannot exceed ${MAX_ORDER_PAGE_SIZE}.`);
  }
  return { limit, offset };
}

export function matchesOrderFilter(order: OpsOrderSummary, filter: OpsOrderFilter): boolean {
  if (filter.state !== undefined && order.state !== filter.state) return false;
  if (filter.sellerId !== undefined && order.sellerId !== filter.sellerId) return false;
  if (filter.minTotalMinor !== undefined && order.totalMinor < filter.minTotalMinor) {
    return false;
  }
  if (filter.maxTotalMinor !== undefined && order.totalMinor > filter.maxTotalMinor) {
    return false;
  }
  if (filter.from !== undefined && order.createdAt < filter.from) return false;
  if (filter.to !== undefined && order.createdAt > filter.to) return false;
  return true;
}

/** Newest first, then by id so the order is stable across pages. */
export function sortOrders(orders: readonly OpsOrderSummary[]): OpsOrderSummary[] {
  return [...orders].sort(
    (left, right) =>
      right.createdAt.getTime() - left.createdAt.getTime() || left.id.localeCompare(right.id),
  );
}

export function filterOrders(
  orders: readonly OpsOrderSummary[],
  filter: OpsOrderFilter,
): OpsOrderSummary[] {
  return sortOrders(orders.filter((order) => matchesOrderFilter(order, filter)));
}
