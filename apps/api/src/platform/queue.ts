import { Queue, Worker, type Job, type JobsOptions } from 'bullmq';
import { Redis } from 'ioredis';
import type { DomainClock } from './clock.js';

export type QueueName = 'timers' | 'notifications' | 'webhooks' | 'ai';

export const QUEUE_NAMES: readonly QueueName[] = ['timers', 'notifications', 'webhooks', 'ai'];

/**
 * BullMQ requires `maxRetriesPerRequest: null` for blocking commands. Each
 * producer and worker gets its own connection; do not share one instance.
 */
export function createRedisConnection(url: string): Redis {
  return new Redis(url, {
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
    lazyConnect: false,
  });
}

export function createQueue(name: QueueName, connection: Redis): Queue {
  return new Queue(name, { connection });
}

export function createWorker(
  name: QueueName,
  processor: (job: Job) => Promise<void>,
  connection: Redis,
): Worker {
  return new Worker(name, processor, {
    connection,
    concurrency: 4,
  });
}

export interface DelayedJobOptions {
  name: string;
  data: Record<string, unknown>;
  /** Delay in simulated domain milliseconds. */
  domainDelayMs: number;
  clock: DomainClock;
  jobId?: string;
  attempts?: number;
}

/**
 * The only place a domain delay becomes a real queue delay. P1 uses the same
 * clock for timers, so accelerated demo time and queue time cannot drift.
 */
export async function enqueueDelayedJob(queue: Queue, options: DelayedJobOptions): Promise<Job> {
  const jobsOptions: JobsOptions = {
    delay: options.clock.toRealDelay(options.domainDelayMs),
    attempts: options.attempts ?? 3,
    backoff: { type: 'exponential', delay: 1_000 },
    removeOnComplete: 1_000,
    removeOnFail: 1_000,
    ...(options.jobId ? { jobId: options.jobId } : {}),
  };

  return queue.add(options.name, options.data, jobsOptions);
}
