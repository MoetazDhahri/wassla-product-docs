import { createHash, randomUUID } from 'node:crypto';
import type { OrderState, TransitionResult } from '@wassla/domain';
import type { Db } from '../db/database.js';

export interface EventContext {
  readonly actorId?: string;
  readonly reasonCode?: string;
  readonly evidence?: Record<string, unknown>;
}

export interface TransitionEvents {
  readonly orderSeq: number;
  readonly types: readonly string[];
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/**
 * Append one immutable event per transition (and any extra event such as
 * `order.held`) with a per-order sequence and a hash chain, then write the
 * outbox rows in the same transaction (P1-017, P1-020, ADR-007/ADR-008).
 */
export function appendTransitionEvents(
  db: Db,
  orderId: string,
  orderVersionAfter: number,
  transition: TransitionResult,
  occurredAt: Date,
  context: EventContext = {},
): TransitionEvents {
  const previous = db
    .prepare(
      `SELECT order_seq, row_hash
         FROM order_events
        WHERE order_id = ?
        ORDER BY order_seq DESC
        LIMIT 1`,
    )
    .get(orderId) as { order_seq: number; row_hash: string } | undefined;

  let orderSeq = (previous?.order_seq ?? 0) + 1;
  let prevHash = previous?.row_hash ?? null;
  const types = [transition.event, ...transition.additionalEvents];
  const recordedAt = new Date().toISOString();

  const evidence = JSON.stringify({
    transitionId: transition.transitionId,
    ledger: transition.ledger,
    ...context.evidence,
  });

  for (const type of types) {
    const eventId = `evt_${randomUUID()}`;
    const body = JSON.stringify({
      orderId,
      orderSeq,
      type,
      from: transition.from,
      to: transition.to,
      actorType: transition.actor,
      actorId: context.actorId ?? null,
      reasonCode: context.reasonCode ?? null,
      occurredAt: occurredAt.toISOString(),
      recordedAt,
      prevHash,
    });
    const rowHash = sha256(body);

    db.prepare(
      `INSERT INTO order_events
         (id, order_id, order_seq, type, from_state, to_state, actor_type,
          actor_id, reason_code, evidence_json, order_version_after,
          occurred_at, recorded_at, prev_hash, row_hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      eventId,
      orderId,
      orderSeq,
      type,
      transition.from,
      transition.to,
      transition.actor,
      context.actorId ?? null,
      context.reasonCode ?? null,
      evidence,
      orderVersionAfter,
      occurredAt.toISOString(),
      recordedAt,
      prevHash,
      rowHash,
    );

    emitOutbox(db, {
      eventType: type,
      aggregateType: 'ORDER',
      aggregateId: orderId,
      aggregateVersion: orderVersionAfter,
      payload: {
        orderId,
        type,
        state: transition.to,
        transitionId: transition.transitionId,
        occurredAt: occurredAt.toISOString(),
      },
      occurredAt,
    });

    orderSeq += 1;
    prevHash = rowHash;
  }

  return { orderSeq: orderSeq - 1, types };
}

/** A non-transition event (reminder, manual review flag). */
export function appendRawEvent(
  db: Db,
  input: {
    orderId: string;
    type: string;
    state: OrderState;
    orderVersionAfter: number;
    actorType: string;
    occurredAt: Date;
    reasonCode?: string;
    evidence?: Record<string, unknown>;
  },
): void {
  const previous = db
    .prepare(
      `SELECT order_seq, row_hash FROM order_events
        WHERE order_id = ? ORDER BY order_seq DESC LIMIT 1`,
    )
    .get(input.orderId) as
    | { order_seq: number; row_hash: string }
    | undefined;
  const orderSeq = (previous?.order_seq ?? 0) + 1;
  const prevHash = previous?.row_hash ?? null;
  const recordedAt = new Date().toISOString();
  const body = JSON.stringify({
    orderId: input.orderId,
    orderSeq,
    type: input.type,
    state: input.state,
    occurredAt: input.occurredAt.toISOString(),
    recordedAt,
    prevHash,
  });
  db.prepare(
    `INSERT INTO order_events
       (id, order_id, order_seq, type, from_state, to_state, actor_type,
        actor_id, reason_code, evidence_json, order_version_after,
        occurred_at, recorded_at, prev_hash, row_hash)
     VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    `evt_${randomUUID()}`,
    input.orderId,
    orderSeq,
    input.type,
    input.state,
    input.state,
    input.actorType,
    input.reasonCode ?? null,
    JSON.stringify(input.evidence ?? {}),
    input.orderVersionAfter,
    input.occurredAt.toISOString(),
    recordedAt,
    prevHash,
    sha256(body),
  );

  emitOutbox(db, {
    eventType: input.type,
    aggregateType: 'ORDER',
    aggregateId: input.orderId,
    aggregateVersion: input.orderVersionAfter,
    payload: {
      orderId: input.orderId,
      type: input.type,
      state: input.state,
      occurredAt: input.occurredAt.toISOString(),
    },
    occurredAt: input.occurredAt,
  });
}

export function emitOutbox(
  db: Db,
  input: {
    eventType: string;
    aggregateType: string;
    aggregateId: string;
    aggregateVersion: number;
    payload: Record<string, unknown>;
    occurredAt: Date;
  },
): void {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO outbox
       (event_id, event_type, aggregate_type, aggregate_id, aggregate_version,
        payload_json, occurred_at, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)`,
  ).run(
    randomUUID(),
    input.eventType,
    input.aggregateType,
    input.aggregateId,
    input.aggregateVersion,
    JSON.stringify(input.payload),
    input.occurredAt.toISOString(),
    now,
  );
}
