/**
 * The fold, `P4-012`.
 *
 * Events are grouped by order and sorted by `sequence` before folding, so the
 * arrival order of the source array never matters. A sequence that has already
 * been applied is skipped, which makes a replayed log idempotent.
 */

import { ReadModelError } from './types.ts';
import type { OrderEventRecord, OrderProjection } from './types.ts';

function latest(a: Date, b: Date): Date {
  return a.getTime() >= b.getTime() ? a : b;
}

const RELEASED_STATES = new Set(['RELEASED', 'PARTIALLY_REFUNDED', 'REFUNDED']);

/**
 * Folds the event log into one projection per order.
 *
 * An order whose `order.created` row is missing is skipped rather than guessed:
 * a partial log must not invent facts. The caller can compare the count against
 * the orders it expects.
 */
export function foldOrderEvents(events: readonly OrderEventRecord[]): Map<string, OrderProjection> {
  const grouped = new Map<string, OrderEventRecord[]>();

  for (const record of events) {
    if (!Number.isSafeInteger(record.sequence) || record.sequence < 1) {
      throw new ReadModelError(
        `order ${record.orderId}: sequence must be a positive integer, got ${record.sequence}`,
      );
    }
    const list = grouped.get(record.orderId);
    if (list) list.push(record);
    else grouped.set(record.orderId, [record]);
  }

  const projections = new Map<string, OrderProjection>();

  for (const [orderId, records] of grouped) {
    const ordered = [...records].sort(
      (left, right) =>
        left.sequence - right.sequence || left.occurredAt.getTime() - right.occurredAt.getTime(),
    );

    let projection: OrderProjection | undefined;
    let lastSequence = 0;

    for (const record of ordered) {
      // Replay or an event that arrived twice: already applied.
      if (record.sequence <= lastSequence) continue;
      lastSequence = record.sequence;

      if (record.event === 'order.created') {
        if (!record.order) {
          throw new ReadModelError(`order ${orderId}: order.created carries no snapshot`);
        }
        const snapshot = record.order;
        if (snapshot.orderId !== orderId) {
          throw new ReadModelError(
            `order ${orderId}: created snapshot belongs to ${snapshot.orderId}`,
          );
        }
        projection = {
          order: snapshot,
          state: record.state,
          lastSequence,
          updatedAt: latest(snapshot.createdAt, record.occurredAt),
          refundedMinor: record.refundedTotalMinor ?? 0,
        };
        continue;
      }

      if (!projection) {
        // No creation event yet in this log; the order cannot be read.
        continue;
      }

      const refundedMinor = Math.max(projection.refundedMinor, record.refundedTotalMinor ?? 0);
      if (refundedMinor > projection.order.totalMinor) {
        throw new ReadModelError(
          `order ${orderId}: refunded ${refundedMinor} exceeds the total ${projection.order.totalMinor}`,
        );
      }

      const releasedAt =
        projection.releasedAt ??
        (RELEASED_STATES.has(record.state) ? record.occurredAt : undefined);

      projection = {
        ...projection,
        state: record.state,
        lastSequence,
        updatedAt: latest(projection.updatedAt, record.occurredAt),
        refundedMinor,
        ...(record.feeMinor === undefined ? {} : { feeMinor: record.feeMinor }),
        ...(record.netMinor === undefined ? {} : { netMinor: record.netMinor }),
        ...(releasedAt === undefined ? {} : { releasedAt }),
      };
    }

    if (projection) projections.set(orderId, projection);
  }

  return projections;
}
