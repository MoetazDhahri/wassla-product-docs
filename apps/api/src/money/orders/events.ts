import { createHash, randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import type { OrderState, TransitionResult } from '@wassla/domain';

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
 * Appends one immutable event per transition with a per-order sequence and a
 * hash chain, then writes the outbox rows in the same transaction (P1-017,
 * P1-020, ADR-007/ADR-008).
 */
export async function appendTransitionEvents(
  client: PoolClient,
  orderId: string,
  orderVersionAfter: number,
  transition: TransitionResult,
  occurredAt: Date,
  context: EventContext = {},
): Promise<TransitionEvents> {
  const previous = await client.query<{ order_seq: number; row_hash: string }>(
    `SELECT order_seq, row_hash
       FROM money.order_events
      WHERE order_id = $1
      ORDER BY order_seq DESC
      LIMIT 1`,
    [orderId],
  );

  let orderSeq = (previous.rows[0]?.order_seq ?? 0) + 1;
  let prevHash = previous.rows[0]?.row_hash ?? null;
  const types = [transition.event, ...transition.additionalEvents];
  const recordedAt = new Date();

  const evidence = JSON.stringify({
    transitionId: transition.transitionId,
    ledger: transition.ledger,
    ...context.evidence,
  });

  for (const type of types) {
    const eventId = randomUUID();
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
      recordedAt: recordedAt.toISOString(),
      prevHash,
    });
    const rowHash = sha256(body);

    await client.query(
      `INSERT INTO money.order_events
         (id, order_id, order_seq, type, from_state, to_state, actor_type,
          actor_id, reason_code, evidence_json, order_version_after,
          occurred_at, recorded_at, prev_hash, row_hash)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, $12, $13, $14, $15)`,
      [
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
        occurredAt,
        recordedAt,
        prevHash,
        rowHash,
      ],
    );

    await emitOutbox(client, {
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
export async function appendRawEvent(
  client: PoolClient,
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
): Promise<void> {
  const previous = await client.query<{ order_seq: number; row_hash: string }>(
    `SELECT order_seq, row_hash
       FROM money.order_events
      WHERE order_id = $1
      ORDER BY order_seq DESC
      LIMIT 1`,
    [input.orderId],
  );
  const orderSeq = (previous.rows[0]?.order_seq ?? 0) + 1;
  const prevHash = previous.rows[0]?.row_hash ?? null;
  const recordedAt = new Date();
  const body = JSON.stringify({
    orderId: input.orderId,
    orderSeq,
    type: input.type,
    state: input.state,
    occurredAt: input.occurredAt.toISOString(),
    recordedAt: recordedAt.toISOString(),
    prevHash,
  });

  await client.query(
    `INSERT INTO money.order_events
       (id, order_id, order_seq, type, from_state, to_state, actor_type,
        actor_id, reason_code, evidence_json, order_version_after,
        occurred_at, recorded_at, prev_hash, row_hash)
     VALUES ($1, $2, $3, $4, $5, $5, $6, NULL, $7, $8::jsonb, $9, $10, $11, $12, $13)`,
    [
      randomUUID(),
      input.orderId,
      orderSeq,
      input.type,
      input.state,
      input.actorType,
      input.reasonCode ?? null,
      JSON.stringify(input.evidence ?? {}),
      input.orderVersionAfter,
      input.occurredAt,
      recordedAt,
      prevHash,
      sha256(body),
    ],
  );

  await emitOutbox(client, {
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

export async function emitOutbox(
  client: PoolClient,
  input: {
    eventType: string;
    aggregateType: string;
    aggregateId: string;
    aggregateVersion: number;
    payload: Record<string, unknown>;
    occurredAt: Date;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO money.outbox
       (event_id, event_type, aggregate_type, aggregate_id, aggregate_version,
        payload_json, occurred_at, status, next_attempt_at, created_at)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, 'PENDING', $8, $8)`,
    [
      randomUUID(),
      input.eventType,
      input.aggregateType,
      input.aggregateId,
      input.aggregateVersion,
      JSON.stringify(input.payload),
      input.occurredAt,
      new Date(),
    ],
  );
}
