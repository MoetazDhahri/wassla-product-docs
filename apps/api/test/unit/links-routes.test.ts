import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { SessionsService } from '@wassla/auth';
import { InMemoryLinkRepository, LinkService } from '@wassla/links';
import type { SellerEligibility } from '@wassla/links';
import {
  MemoryErrorTracker,
  createLogger,
  createTracing,
  type Tracing,
} from '@wassla/observability';
import { createApiServer } from '../../src/http/server.js';

let currentUser = 'seller-1';
let eligibility: SellerEligibility = { level: 'L1', perOrderLimitMinor: 30_000 };
let sequence = 0;

function buildLinks(): LinkService {
  return new LinkService({
    repository: new InMemoryLinkRepository(),
    now: () => new Date('2026-01-10T09:00:00Z'),
    publicBaseUrl: 'https://wassla.example/p',
    idFactory: () => `id-${String((sequence += 1)).padStart(20, '0')}`,
    pricingVersion: '2026-01',
  });
}

function createBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    title: "Huile d'olive 5L",
    amount_minor: 7_000,
    shipping_minor: 1_000,
    quantity: 1,
    ...overrides,
  };
}

describe('link routes', () => {
  let server: Server;
  let baseUrl: string;
  let tracing: Tracing;

  beforeEach(async () => {
    currentUser = 'seller-1';
    eligibility = { level: 'L1', perOrderLimitMinor: 30_000 };
    sequence = 0;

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
          verifyAccessToken: async () => ({ userId: currentUser }),
        } as unknown as SessionsService,
      },
      links: {
        service: buildLinks(),
        eligibility: async () => eligibility,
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

  function post(path: string, body: unknown, key = 'key-1'): Promise<Response> {
    return fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'idempotency-key': key,
        authorization: 'Bearer t',
      },
      body: JSON.stringify(body),
    });
  }

  it('creates a link and returns it active with a share URL', async () => {
    const response = await post('/v1/links', createBody());
    const body = (await response.json()) as Record<string, unknown>;

    expect(response.status).toBe(201);
    expect(body.status).toBe('ACTIVE');
    expect(body.amount_minor).toBe(7_000);
    expect(body.shipping_minor).toBe(1_000);
    expect(body.quantity_available).toBe(1);
    expect(String(body.share_url)).toMatch(/^https:\/\/wassla\.example\/p\//);
  });

  it('replays the same key and body without creating a second link', async () => {
    const first = (await (await post('/v1/links', createBody())).json()) as Record<string, unknown>;
    const second = await post('/v1/links', createBody());

    expect(second.status).toBe(200);
    const body = (await second.json()) as Record<string, unknown>;
    expect(body.id).toBe(first.id);
    const list = (await (
      await fetch(`${baseUrl}/v1/links`, { headers: { authorization: 'Bearer t' } })
    ).json()) as { items: unknown[] };
    expect(list.items).toHaveLength(1);
  });

  it('refuses the same key with a different body (BR-SEC-08)', async () => {
    await post('/v1/links', createBody());
    const response = await post('/v1/links', createBody({ amount_minor: 9_000 }));

    expect(response.status).toBe(409);
    expect(((await response.json()) as Record<string, unknown>).code).toBe('idempotency_conflict');
  });

  it('requires the idempotency header', async () => {
    const response = await fetch(`${baseUrl}/v1/links`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer t' },
      body: JSON.stringify(createBody()),
    });

    expect(response.status).toBe(400);
    expect(((await response.json()) as Record<string, unknown>).code).toBe(
      'idempotency_key_required',
    );
  });

  it('rejects a link above the per-order limit with the issue list', async () => {
    const response = await post('/v1/links', createBody({ amount_minor: 29_001 }));

    expect(response.status).toBe(422);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body.code).toBe('link_not_creatable');
    expect(String(body.detail)).toContain('error.limit_order');
  });

  it('refuses to publish for an L0 seller', async () => {
    // The limit is raised so the level rule is what blocks, not the €0 limit.
    eligibility = { level: 'L0', perOrderLimitMinor: 30_000 };
    const response = await post('/v1/links', createBody());

    expect(response.status).toBe(422);
    expect(String(((await response.json()) as Record<string, unknown>).detail)).toContain(
      'error.seller_not_eligible',
    );
  });

  it('lists, reads and disables the seller own link', async () => {
    const created = (await (await post('/v1/links', createBody())).json()) as Record<
      string,
      unknown
    >;

    const list = (await (
      await fetch(`${baseUrl}/v1/links`, { headers: { authorization: 'Bearer t' } })
    ).json()) as { items: Array<Record<string, unknown>> };
    expect(list.items).toHaveLength(1);

    const read = await fetch(`${baseUrl}/v1/links/${String(created.id)}`, {
      headers: { authorization: 'Bearer t' },
    });
    expect(read.status).toBe(200);

    const disabled = await post(`/v1/links/${String(created.id)}/disable`, {}, 'key-disable');
    expect(disabled.status).toBe(200);
    expect(((await disabled.json()) as Record<string, unknown>).status).toBe('DISABLED');
  });

  it('hides another seller link behind not_found', async () => {
    const created = (await (await post('/v1/links', createBody())).json()) as Record<
      string,
      unknown
    >;

    currentUser = 'seller-2';
    const response = await fetch(`${baseUrl}/v1/links/${String(created.id)}`, {
      headers: { authorization: 'Bearer t' },
    });

    expect(response.status).toBe(404);
  });

  it('requires a session', async () => {
    const response = await fetch(`${baseUrl}/v1/links`);
    expect(response.status).toBe(401);
  });
});
