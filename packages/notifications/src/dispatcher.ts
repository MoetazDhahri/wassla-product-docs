/**
 * Delivery dispatch, `P4-010`, with retries and channel fallback, `P4-018`.
 *
 * The guarantees, in order of importance:
 *
 *   1. a provider outage never fails the business transaction that triggered a
 *      message — so `dispatch` never rejects, it records a failed attempt;
 *   2. a critical message that cannot be delivered on its first channel falls
 *      back to another within the documented budget (`BL11` §3);
 *   3. the same event is delivered once per channel — a re-delivered domain
 *      event does not send a second SMS.
 *
 * The clock, the sleep and the rail behaviour are all injected, so the retry
 * schedule is tested without waiting in real time.
 */

import type {
  ChannelSender,
  DeliveryAttempt,
  DeliveryResult,
  OutboundMessage,
} from './channels.ts';
import type { Channel, Logger, NotificationRecord } from './types.ts';

/** Opt-in retry schedule. Without it, a channel is attempted exactly once. */
export interface RetryPolicy {
  /** Attempts per channel, including the first. */
  maxAttempts: number;
  /** Delay before the second attempt, in milliseconds. */
  baseDelayMs: number;
  /** Multiplier applied to each subsequent delay. */
  factor: number;
  /** Ceiling for one delay. */
  maxDelayMs: number;
  /**
   * Total scheduling budget for a critical message. Once the accumulated
   * delays would exceed it, no further attempt is scheduled (`BL11` §3).
   */
  criticalBudgetMs: number;
}

/** The documented default: 3 attempts inside a 2-minute budget. */
export const DEFAULT_RETRY_POLICY: RetryPolicy = {
  maxAttempts: 3,
  baseDelayMs: 500,
  factor: 2,
  maxDelayMs: 30_000,
  criticalBudgetMs: 120_000,
};

/** Which channel to try when a critical message exhausts its primary channel. */
export type FallbackMap = Partial<Record<Channel, Channel>>;

/** `NT-O03` and `NT-O23` are push-first; SMS is the guaranteed rail (`BL11` §3). */
export const DEFAULT_CRITICAL_FALLBACK: FallbackMap = {
  push: 'sms',
  whatsapp: 'sms',
};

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
  /** Opt-in retry; omit for a single attempt per channel. */
  retry?: RetryPolicy;
  /** Opt-in fallback for critical messages; defaults to `DEFAULT_CRITICAL_FALLBACK`. */
  fallback?: FallbackMap;
  /** Injected delay, so tests do not wait. */
  sleep?: (ms: number) => Promise<void>;
}

function attemptKey(dedupeKey: string, channel: Channel): string {
  return `${dedupeKey}|${channel}`;
}

export interface DispatchOutcome {
  /** The record that was attempted. */
  record: NotificationRecord;
  /** The final logged attempt: the fallback if one was used, else the last primary. */
  attempt?: DeliveryAttempt;
  /** Every attempt made for this record, in order. */
  attempts: DeliveryAttempt[];
  /** True when a previous attempt for this event and channel already exists. */
  suppressed: boolean;
  /** The channel that finally carried the message, when it differs from the record. */
  fallbackUsed?: Channel;
}

/** The support view of one event (`P4-018`). */
export interface DeliverySummary {
  dedupeKey: string;
  status: 'delivered' | 'failed' | 'unknown' | 'not_attempted';
  channels: Channel[];
  attempts: number;
  lastAttemptAt?: Date;
}

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

export class NotificationDispatcher {
  private readonly senders: Partial<Record<Channel, ChannelSender>>;
  private readonly now: () => Date;
  private readonly logger?: Logger;
  private readonly logLimit: number;
  private readonly retry?: RetryPolicy;
  private readonly fallback: FallbackMap;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly log: DeliveryAttempt[] = [];
  private readonly attempted = new Map<string, DeliveryAttempt>();

  constructor(options: DispatcherOptions) {
    this.senders = options.senders;
    this.now = options.now;
    this.logLimit = options.logLimit ?? 2_000;
    this.fallback = options.fallback ?? DEFAULT_CRITICAL_FALLBACK;
    this.sleep = options.sleep ?? defaultSleep;
    if (options.logger) this.logger = options.logger;
    if (options.retry) this.retry = options.retry;
  }

  /**
   * Dispatches one record. Never throws and never rejects, whatever a rail does.
   *
   * A `suppressed` outcome means this event and channel were already attempted.
   * An outcome with no `attempt` means no rail handles the channel, for example
   * `in-app`, which the notification centre stores.
   */
  async dispatch(record: NotificationRecord, target: DispatchTarget): Promise<DispatchOutcome> {
    const key = attemptKey(record.dedupeKey, record.channel);
    const previous = this.attempted.get(key);
    if (previous) {
      return { record, attempt: previous, attempts: [previous], suppressed: true };
    }

    if (!this.senders[record.channel]) {
      return { record, attempts: [], suppressed: false };
    }

    const primary = await this.tryWithRetry(record, target);
    if (primary.final.status === 'delivered') {
      return { record, attempt: primary.final, attempts: primary.attempts, suppressed: false };
    }

    const fallbackChannel = this.fallbackFor(record, primary.final);
    if (!fallbackChannel || !this.senders[fallbackChannel]) {
      return { record, attempt: primary.final, attempts: primary.attempts, suppressed: false };
    }

    // The fallback is a single attempt on another rail: the point is speed, not
    // another retry loop (`BL11` §3, "within 2 minutes").
    const fallbackAttempt = await this.attemptOn(
      { ...record, channel: fallbackChannel },
      target,
      fallbackChannel,
    );
    this.attempted.set(attemptKey(record.dedupeKey, fallbackChannel), fallbackAttempt);

    this.logger?.warn('notification fell back to another channel', {
      notificationId: record.notificationId,
      templateKey: record.templateKey,
      from: record.channel,
      to: fallbackChannel,
      status: fallbackAttempt.status,
    });

    return {
      record,
      attempt: fallbackAttempt,
      attempts: [...primary.attempts, fallbackAttempt],
      suppressed: false,
      fallbackUsed: fallbackChannel,
    };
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

  /** What Ops sees for one event: the outcome, the channels tried, the count. */
  summaryFor(dedupeKey: string): DeliverySummary {
    const attempts = this.attemptsFor(dedupeKey);
    if (attempts.length === 0) {
      return { dedupeKey, status: 'not_attempted', channels: [], attempts: 0 };
    }

    const last = attempts[attempts.length - 1] as DeliveryAttempt;
    // A delivered attempt anywhere in the chain wins: the message did go out.
    const delivered = attempts.find((attempt) => attempt.status === 'delivered');

    return {
      dedupeKey,
      status: delivered ? 'delivered' : last.status,
      channels: [...new Set(attempts.map((attempt) => attempt.channel))],
      attempts: attempts.length,
      lastAttemptAt: last.attemptedAt,
    };
  }

  private async tryWithRetry(
    record: NotificationRecord,
    target: DispatchTarget,
  ): Promise<{ attempts: DeliveryAttempt[]; final: DeliveryAttempt }> {
    const attempts: DeliveryAttempt[] = [];
    const policy = this.retry;
    const maxAttempts = policy?.maxAttempts ?? 1;
    let waitedMs = 0;

    for (let index = 0; index < maxAttempts; index += 1) {
      const attempt = await this.attemptOn(record, target, record.channel);
      attempts.push(attempt);

      if (attempt.status !== 'failed') {
        // `unknown` is not retried: the rail may already have delivered, and a
        // retry could send the same message twice.
        return { attempts, final: attempt };
      }

      const isLast = index === maxAttempts - 1;
      if (isLast || !policy) {
        return { attempts, final: attempt };
      }

      // A missing credential is a configuration error, not a transient outage:
      // retrying reads the same broken store and only wastes the budget.
      if (attempt.reason === 'missing_credential') {
        return { attempts, final: attempt };
      }

      const delay = Math.min(policy.baseDelayMs * policy.factor ** index, policy.maxDelayMs);
      if (record.priority === 'critical' && waitedMs + delay > policy.criticalBudgetMs) {
        return { attempts, final: attempt };
      }

      waitedMs += delay;
      await this.sleep(delay);
    }

    return { attempts, final: attempts[attempts.length - 1] as DeliveryAttempt };
  }

  private async attemptOn(
    record: NotificationRecord,
    target: DispatchTarget,
    channel: Channel,
  ): Promise<DeliveryAttempt> {
    const sender = this.senders[channel] as ChannelSender;
    const message: OutboundMessage = {
      notificationId: record.notificationId,
      templateKey: record.templateKey,
      eventId: record.eventId,
      channel,
      locale: record.locale,
      title: record.title,
      body: record.body,
      dedupeKey: record.dedupeKey,
      recipientRef: target.recipientRef,
    };

    let result: DeliveryResult;
    try {
      result = await sender.send(message);
    } catch {
      // A rail that throws must not take the caller down with it. The reason is
      // a fixed code, never the error text, which could carry a payload.
      result = { status: 'failed', reason: 'sender_threw' };
    }

    const attempt: DeliveryAttempt = {
      ...result,
      notificationId: record.notificationId,
      templateKey: record.templateKey,
      eventId: record.eventId,
      channel,
      dedupeKey: record.dedupeKey,
      recipientRef: target.recipientRef,
      attemptedAt: this.now(),
    };

    if (channel === record.channel) {
      this.attempted.set(attemptKey(record.dedupeKey, channel), attempt);
    }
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

    return attempt;
  }

  private fallbackFor(record: NotificationRecord, last: DeliveryAttempt): Channel | undefined {
    if (record.priority !== 'critical') return undefined;
    // Only a definite failure falls back. `unknown` might have been delivered.
    if (last.status !== 'failed') return undefined;
    // A missing credential is a configuration error: the other rail would read
    // the same broken store, so falling back would just burn the budget.
    if (last.reason === 'missing_credential') return undefined;
    return this.fallback[record.channel];
  }

  private remember(attempt: DeliveryAttempt): void {
    this.log.push(attempt);
    if (this.log.length > this.logLimit) {
      this.log.splice(0, this.log.length - this.logLimit);
    }
  }
}
