import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PgAuthDatabase, SessionsService } from '@wassla/auth';
import { MemoryErrorTracker, createLogger, createTracing } from '@wassla/observability';
import { createDatabasePool } from '../../src/db/client.js';
import { seedDemoData } from '../../src/db/seed.js';
import { appDatabaseUrl, migrationDatabaseUrl } from '../../src/db/urls.js';
import { createApiServer } from '../../src/http/server.js';
import { CrowdfundingService } from '../../src/money/crowdfunding/crowdfunding-service.js';
import { LedgerRepository } from '../../src/money/ledger/ledger-repository.js';
import { OrderService } from '../../src/money/orders/order-service.js';
import { TimerService, TimerStore } from '../../src/money/orders/timers.js';
import { Clock, DURATION } from '../../src/money/platform/clock.js';
import { SandboxPartnerAdapter } from '../../src/money/platform/partner-adapter.js';
import { SandboxRiskAssessor } from '../../src/money/platform/risk.js';

const hasDatabase = Boolean(process.env.MIGRATION_DATABASE_URL && process.env.DATABASE_URL);
const SELLER = '018f0f47-6a1e-7c55-9f31-3f0a4f24a103';
const BACKER = '018f0f47-6a1e-7c55-9f31-3f0a4f24c001';
const JWT_SECRET = 'integration-test-jwt-secret-at-least-32-characters';

describe.skipIf(!hasDatabase)('money and crowdfunding HTTP routes', () => {
  let adminPool: Pool;
  let appPool: Pool;
  let server: Server;
  let baseUrl: string;
  let sellerToken: string;
  let backerToken: string;
  let clock: Clock;

  beforeAll(async () => {
    adminPool = createDatabasePool(migrationDatabaseUrl(), {
      applicationName: 'wassla-http-it-admin',
    });
    appPool = createDatabasePool(appDatabaseUrl(), {
      applicationName: 'wassla-http-it-app',
    });
    await seedDemoData(adminPool);
    await adminPool.query(
      `INSERT INTO auth.users (id, phone_e164, display_name)
       VALUES ($1, '+21620000008', 'Backer')
       ON CONFLICT (id) DO NOTHING`,
      [BACKER],
    );
    await adminPool.query(
      `TRUNCATE money.contract_events, money.contract_milestones,
                money.escrow_contracts, money.campaign_pledges,
                money.campaigns, money.order_events, money.order_timers,
                money.ledger_lines, money.ledger_postings, money.ledger_accounts,
                money.outbox, money.orders CASCADE`,
    );
    await adminPool.query('ALTER SEQUENCE money.ledger_seq RESTART WITH 1');

    clock = new Clock('ACCELERATED', new Date('2026-12-05T10:00:00.000Z'));
    const ledger = new LedgerRepository(appPool);
    const adapter = new SandboxPartnerAdapter();
    const timerStore = new TimerStore(appPool);
    const orders = new OrderService(
      appPool,
      ledger,
      clock,
      adapter,
      timerStore,
      new SandboxRiskAssessor(),
    );
    const timers = new TimerService(appPool, clock, timerStore, orders);
    const crowdfunding = new CrowdfundingService(appPool, ledger, clock);
    const sessions = new SessionsService(new PgAuthDatabase(appPool), {
      jwtSecret: JWT_SECRET,
    });
    sellerToken = (await sessions.issueForUser(SELLER)).accessToken;
    backerToken = (await sessions.issueForUser(BACKER)).accessToken;

    server = createApiServer({
      environment: 'test',
      simulation: true,
      clockMode: 'ACCELERATED',
      version: '0.1.0',
      logger: createLogger({ service: 'wassla-http-it', environment: 'test' }),
      tracing: createTracing({
        serviceName: 'wassla-http-it',
        environment: 'test',
      }),
      errorTracker: new MemoryErrorTracker(),
      auth: { sessions },
      money: { orders, crowdfunding, timers },
    });
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    await Promise.all([adminPool?.end(), appPool?.end()]);
  });

  async function call(
    method: string,
    path: string,
    token: string | undefined,
    body?: Record<string, unknown>,
  ) {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        ...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const json = (await response.json()) as Record<string, unknown>;
    return { status: response.status, body: json };
  }

  it('runs the seller order flow over authenticated HTTP', async () => {
    const created = await call('POST', '/v1/orders', sellerToken, {
      itemTitle: 'Olive oil 5L',
      unitPriceMinor: 7000,
      quantity: 1,
      shippingMinor: 1000,
    });
    expect(created.status).toBe(201);
    expect(created.body['seller_id']).toBe(SELLER);
    const orderId = created.body['id'] as string;

    const paid = await call('POST', `/v1/orders/${orderId}/pay`, sellerToken);
    expect(paid.status).toBe(200);
    const payment = paid.body['payment'] as Record<string, unknown>;

    const captured = await call('POST', `/v1/orders/${orderId}/capture`, undefined, {
      chargeRef: payment['charge_ref'],
      signature: payment['signature'],
      amountMinor: 8000,
      currency: 'EUR',
    });
    expect(captured.status).toBe(200);
    expect(captured.body['state']).toBe('PAID_HELD');

    const shipped = await call('POST', `/v1/orders/${orderId}/ship`, sellerToken, {
      carrier: 'Aramex',
      trackingNumber: 'TN-HTTP-1',
      parcelPhotoId: 'parcel',
      receiptPhotoId: 'receipt',
    });
    expect(shipped.status).toBe(200);
    expect(shipped.body['state']).toBe('SHIPPED');

    const delivered = await call('POST', `/v1/orders/${orderId}/deliver`, sellerToken, {
      source: 'CARRIER',
    });
    expect(delivered.status).toBe(200);
    const released = await call('POST', `/v1/orders/${orderId}/confirm`, sellerToken, {});
    expect(released.status).toBe(200);
    expect(released.body['state']).toBe('RELEASED');

    const list = await call('GET', '/v1/orders', sellerToken);
    expect(list.status).toBe(200);
    expect(list.body['items']).toHaveLength(1);

    const forbidden = await call('GET', `/v1/orders/${orderId}`, backerToken);
    expect(forbidden.status).toBe(404);
  });

  it('runs a crowdfunding campaign over authenticated HTTP', async () => {
    const created = await call('POST', '/v1/crowdfunding/campaigns', sellerToken, {
      title: 'Shared olive press',
      description: 'A press for the cooperative.',
      rewardDescription: '5L olive oil',
      goalMinor: 100_000,
      deadline: '2026-12-15T10:00:00.000Z',
    });
    expect(created.status).toBe(201);
    const campaignId = created.body['id'] as string;

    const activated = await call(
      'POST',
      `/v1/crowdfunding/campaigns/${campaignId}/activate`,
      sellerToken,
      {},
    );
    expect(activated.status).toBe(200);
    expect(activated.body['state']).toBe('ACTIVE');

    const pledged = await call(
      'POST',
      `/v1/crowdfunding/campaigns/${campaignId}/pledges`,
      backerToken,
      { amountMinor: 100_000, rewardUnits: 1, requestKey: 'http-pledge-1' },
    );
    expect(pledged.status).toBe(201);
    expect(pledged.body['state']).toBe('PLEDGED');

    clock.advanceDomain(DURATION.days(11));
    const closed = await call(
      'POST',
      `/v1/crowdfunding/campaigns/${campaignId}/close`,
      sellerToken,
      {},
    );
    expect(closed.status).toBe(200);
    expect(closed.body['state']).toBe('FUNDED');

    const contract = await call(
      'GET',
      `/v1/crowdfunding/campaigns/${campaignId}/contract`,
      sellerToken,
    );
    expect(contract.status).toBe(200);
    expect(contract.body['state']).toBe('FUNDED');

    const delivery = await call(
      'POST',
      `/v1/crowdfunding/campaigns/${campaignId}/delivery`,
      sellerToken,
      { evidence: { carrier: 'Aramex', tracking: 'TN-CF-HTTP' } },
    );
    expect(delivery.status).toBe(200);

    const released = await call(
      'POST',
      `/v1/crowdfunding/campaigns/${campaignId}/release`,
      sellerToken,
      {},
    );
    expect(released.status).toBe(200);
    expect(released.body['state']).toBe('SETTLED');
  });
});
