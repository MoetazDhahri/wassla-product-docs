/**
 * Delivery dispatch, `P4-010`.
 *
 * Two promises matter more than the rest here:
 *
 *   1. a provider outage never fails the business transaction that triggered a
 *      message — so `dispatch` never rejects, it records a failed attempt;
 *   2. the same event is delivered once per channel — so a re-delivered domain
 *      event does not send a second SMS.
 *
 * The clock is injected and the log is in memory for now; `P4-018` adds
 * backoff, channel fallback and the Ops view over the same log.
 */

import type {
  ChannelSender,
  DeliveryAttempt,
  DeliveryResult,
  OutboundMessage,
} from './channels.ts';
import type { Channel, Logger, NotificationRecord } from './types.ts';

export interface DispatchTarget {
  /** Opaque handle, never an email address or a phone number. */
  recipientRef: string;
}

export interface DispatcherOptions {
  senders: Partial<Record<Channel, ChannelSender>>;
  /** The caller's clock; nothing here reads the system time. */
  now: () => Date;
  logger?: Logger;
  /** How many recent attempts to keep in memory. Defaults to 2,000. */
  logLimit?: number;
}

function attemptKey(dedupeKey: string, channel: Channel): string {
  return `${dedupeKey}|${channel}`;
}

export interface DispatchOutcome {
  /** The record that was attempted. */
  record: NotificationRecord;
  /** The logged attempt, or `undefined` when the channel is not dispatched by a rail. */
  attempt?: DeliveryAttempt;
  /** True when a previous attempt for this event and channel already exists. */
  suppressed: boolean;
}

/**
 * Sends notification records through their channel senders and keeps a
 * delivery log. It is safe to call from inside a request handler: it never
 * throws and never rejects.
 */
export class NotificationDispatcher {
  private readonly senders: Partial<Record<Channel, ChannelSender>>;
  private readonly now: () => Date;
  private readonly logger?: Logger;
  private readonly logLimit: number;
  private readonly log: DeliveryAttempt[] = [];
  private readonly attempted = new Map<string, DeliveryAttempt>();

  constructor(options: DispatcherOptions) {
    this.senders = options.senders;
    this.now = options.now;
    this.logLimit = options.logLimit ?? 2_000;
    if (options.logger) this.logger = options.logger;
  }

  /**
   * Dispatches one record. Returns `suppressed` when this event and channel
   * were already attempted, and an absent `attempt` when no rail handles the
   * channel (for example `in-app`, which the notification centre stores).
   */
  async dispatch(record: NotificationRecord, target: DispatchTarget): Promise<DispatchOutcome> {
    const key = attemptKey(record.dedupeKey, record.channel);
    const previous = this.attempted.get(key);
    if (previous) {
      return { record, attempt: previous, suppressed: true };
    }

    const sender = this.senders[record.channel];
    if (!sender) {
      return { record, suppressed: false };
    }

    const message: OutboundMessage = {
      notificationId: record.notificationId,
      templateKey: record.templateKey,
      eventId: record.eventId,
      channel: record.channel,
      locale: record.locale,
      title: record.title,
      body: record.body,
      dedupeKey: record.dedupeKey,
      recipientRef: target.recipientRef,
    };

    let result: DeliveryResult;
    try {
      result = await sender.send(message);
    } catch (error) {
      // A rail that throws must not take the caller down with it. The reason
      // is a fixed code, never the error text, which could carry a payload.
      result = {
        status: 'failed',
        reason: error instanceof Error ? 'sender_threw' : 'sender_threw_unknown',
      };
    }

    const attempt: DeliveryAttempt = {
      ...result,
      notificationId: record.notificationId,
      templateKey: record.templateKey,
      eventId: record.eventId,
      channel: record.channel,
      dedupeKey: record.dedupeKey,
      recipientRef: target.recipientRef,
      attemptedAt: this.now(),
    };

    this.attempted.set(key, attempt);
    this.remember(attempt);

    if (attempt.status !== 'delivered') {
      this.logger?.warn('notification delivery did not succeed', {
        notificationId: attempt.notificationId,
        templateKey: attempt.templateKey,
        channel: attempt.channel,
        status: attempt.status,
        reason: attempt.reason,
      });
    }

    return { record, attempt, suppressed: false };
  }

  /** Dispatches a batch in order. Never rejects. */
  async dispatchAll(
    records: readonly NotificationRecord[],
    target: DispatchTarget,
  ): Promise<DispatchOutcome[]> {
    const outcomes: DispatchOutcome[] = [];
    for (const record of records) {
      outcomes.push(await this.dispatch(record, target));
    }
    return outcomes;
  }

  /** Every attempt for one event, for the support view of `P4-018`. */
  attemptsFor(dedupeKey: string): DeliveryAttempt[] {
    return this.log.filter((attempt) => attempt.dedupeKey === dedupeKey);
  }

  /** The most recent attempts, newest last. */
  recentAttempts(): readonly DeliveryAttempt[] {
    return this.log;
  }

  private remember(attempt: DeliveryAttempt): void {
    this.log.push(attempt);
    if (this.log.length > this.logLimit) {
      this.log.splice(0, this.log.length - this.logLimit);
    }
  }
}
