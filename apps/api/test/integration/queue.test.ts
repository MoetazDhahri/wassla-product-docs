import { randomUUID } from 'node:crypto';
import type { Queue } from 'bullmq';
import type { Redis } from 'ioredis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AcceleratedClock } from '../../src/platform/clock.js';
import {
  createQueue,
  createRedisConnection,
  createWorker,
  enqueueDelayedJob,
} from '../../src/platform/queue.js';

const hasRedis = Boolean(process.env.REDIS_URL);

describe.skipIf(!hasRedis)('BullMQ with the accelerated clock', () => {
  const queueName = 'timers' as const;
  let queueConnection: Redis;
  let workerConnection: Redis;
  let queue: Queue;
  let worker: ReturnType<typeof createWorker> | undefined;

  beforeAll(async () => {
    queueConnection = createRedisConnection(process.env.REDIS_URL ?? '');
    workerConnection = createRedisConnection(process.env.REDIS_URL ?? '');
    queue = createQueue(queueName, queueConnection);
    await queue.obliterate({ force: true });
  });

  afterAll(async () => {
    await worker?.close();
    await queue.obliterate({ force: true });
    await queue.close();
    await queueConnection.quit();
    await workerConnection.quit();
  });

  it('runs a delayed job after the accelerated real delay', async () => {
    const jobId = `p2-007-${randomUUID()}`;
    const received = new Promise<Record<string, unknown>>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error('delayed job did not run within 10 seconds')),
        10_000,
      );

      worker = createWorker(
        queueName,
        async (job) => {
          clearTimeout(timer);
          resolve(job.data);
        },
        workerConnection,
      );
    });

    const clock = new AcceleratedClock({
      factor: 1440,
      startAt: Date.now(),
    });

    await enqueueDelayedJob(queue, {
      name: 'timer.demo',
      data: { orderId: '018f0f47-6a1e-7c55-9f31-3f0a4f24a502' },
      // One simulated day becomes one real minute; this test uses 1.44s of
      // simulated time, which maps to 1ms of real queue delay.
      domainDelayMs: 1_440,
      clock,
      jobId,
    });

    const data = await received;
    expect(data.orderId).toBe('018f0f47-6a1e-7c55-9f31-3f0a4f24a502');
  });
});
