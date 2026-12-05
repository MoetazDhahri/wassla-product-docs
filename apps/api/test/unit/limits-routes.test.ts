import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { SessionsService } from '@wassla/auth';
import type { KycService, SellerLimits } from '@wassla/kyc';
import {
  MemoryErrorTracker,
  createLogger,
  createTracing,
  type Tracing,
} from '@wassla/observability';
import { createApiServer } from '../../src/http/server.js';

const limits: SellerLimits = {
  level: 'L1',
  perOrderMinor: 30_000,
  monthlyMinor: 100_000,
  usedThisMonthMinor: 8_000,
  remainingThisMonthMinor: 92_000,
  currency: 'EUR',
  resetsAt: new Date('2026-12-31T23:00:00Z'),
};

describe('limits route', () => {
  let server: Server;
  let baseUrl: string;
  let tracing: Tracing;

  beforeEach(async () => {
    tracing = createTracing({ serviceName: 'wassla-api-test', environment: 'test' });
    server = createApiServer({
      environment: 'test',
      simulation: true,
      clockMode: 'ACCELERATED',
      version: '0.1.0',
      logger: createLogger({ service: 'wassla-api-test', environment: 'test', level: 'error' }),
      tracing,
      errorTracker: new MemoryErrorTracker(),
      auth: {
        sessions: {
          verifyAccessToken: async () => ({ userId: 'seller-1' }),
        } as unknown as SessionsService,
      },
      limits: {
        service: {
          getLimits: async () => limits,
        } as unknown as Pick<KycService, 'getLimits'>,
      },
    });

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterEach(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await tracing.shutdown();
  });

  it('returns the seller limits and usage in contract shape', async () => {
    const response = await fetch(`${baseUrl}/v1/limits`, {
      headers: { authorization: 'Bearer token' },
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      level: 'L1',
      per_order_minor: 30_000,
      monthly_minor: 100_000,
      used_this_month_minor: 8_000,
      remaining_this_month_minor: 92_000,
      currency: 'EUR',
      resets_at: '2026-12-31T23:00:00.000Z',
    });
  });

  it('requires a seller session', async () => {
    const response = await fetch(`${baseUrl}/v1/limits`);
    expect(response.status).toBe(401);
  });
});
