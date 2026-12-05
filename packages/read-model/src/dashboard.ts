/**
 * Dashboard read model, `P4-013`.
 *
 * Three disjoint buckets, all in the order's own currency:
 *
 * - **held** — the partner still holds the money: paid, confirmed, disputed;
 * - **in transit** — shipped or delivered, still held but on its way;
 * - **released** — the seller was paid, net of any refund.
 *
 * They are disjoint on purpose: `held + inTransit + released` equals the sum of
 * the matching order totals, which is the acceptance property of `P4-013`.
 * Amounts of different currencies are never added together.
 */

import type { Currency, DashboardSummary, OrderProjection, OrderState } from './types.ts';

const HELD_STATES: ReadonlySet<OrderState> = new Set(['PAID_HELD', 'CONFIRMED', 'DISPUTED']);
const IN_TRANSIT_STATES: ReadonlySet<OrderState> = new Set(['SHIPPED', 'DELIVERED_PENDING']);
const RELEASED_STATES: ReadonlySet<OrderState> = new Set(['RELEASED', 'PARTIALLY_REFUNDED']);

export interface DashboardOptions {
  /** Defaults to EUR, the only buyer currency in v1 (`BR-FX-01`). */
  currency?: Currency;
}

/**
 * Aggregates projections into the dashboard for one currency.
 *
 * An order from another currency is skipped rather than converted: the
 * dashboard shows one currency at a time.
 */
export function buildDashboard(
  projections: Iterable<OrderProjection>,
  options: DashboardOptions = {},
): DashboardSummary {
  const currency: Currency = options.currency ?? 'EUR';

  let heldMinor = 0;
  let inTransitMinor = 0;
  let releasedMinor = 0;
  let updatedAt = new Date(0);
  const countsByState: Partial<Record<OrderState, number>> = {};

  for (const projection of projections) {
    const { order } = projection;
    if (order.currency !== currency) continue;

    countsByState[projection.state] = (countsByState[projection.state] ?? 0) + 1;
    if (projection.updatedAt.getTime() > updatedAt.getTime()) {
      updatedAt = projection.updatedAt;
    }

    if (HELD_STATES.has(projection.state)) {
      heldMinor += order.totalMinor;
    } else if (IN_TRANSIT_STATES.has(projection.state)) {
      inTransitMinor += order.totalMinor;
    } else if (RELEASED_STATES.has(projection.state)) {
      // A partially refunded order released the retained part rather than the
      // gross. The release event records the exact net; fall back to the total
      // minus what was refunded when it is absent.
      releasedMinor += projection.netMinor ?? order.totalMinor - projection.refundedMinor;
    }
  }

  return {
    currency,
    heldMinor,
    inTransitMinor,
    releasedMinor,
    countsByState,
    updatedAt,
  };
}

/** The states each bucket covers, exported so a UI can label them consistently. */
export const DASHBOARD_BUCKETS = {
  held: [...HELD_STATES],
  inTransit: [...IN_TRANSIT_STATES],
  released: [...RELEASED_STATES],
} as const;
