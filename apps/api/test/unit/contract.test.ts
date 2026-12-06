import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { parse } from 'yaml';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { SessionsService } from '@wassla/auth';
import type { KycService } from '@wassla/kyc';
import type { ProfileService, SellerProfile } from '@wassla/profile';
import {
  MemoryErrorTracker,
  createLogger,
  createTracing,
  type Tracing,
} from '@wassla/observability';
import { createApiServer } from '../../src/http/server.js';

const document = parse(
  readFileSync(new URL('../../../../openapi/wassla-v1.yaml', import.meta.url), 'utf8'),
) as Record<string, unknown>;

const seller: SellerProfile = {
  id: 'seller-1',
  displayName: 'Hamdi',
  activityType: 'clothing',
  governorate: 'Tunis',
  language: 'ar-TN',
  currency: 'EUR',
  kycLevel: 'L1',
  notificationPreferences: { push: true, sms: true, email: false },
};

describe('OpenAPI contract', () => {
  let server: Server;
  let baseUrl: string;
  let tracing: Tracing;

  beforeAll(async () => {
    tracing = createTracing({ serviceName: 'wassla-api-contract', environment: 'test' });
    server = createApiServer({
      environment: 'test',
      simulation: true,
      clockMode: 'ACCELERATED',
      version: '0.1.0',
      logger: createLogger({
        service: 'wassla-api-contract',
        environment: 'test',
        level: 'error',
      }),
      tracing,
      errorTracker: new MemoryErrorTracker(),
      auth: {
        sessions: {
          verifyAccessToken: async () => ({ userId: 'seller-1' }),
        } as unknown as SessionsService,
      },
      profile: {
        service: {
          getProfile: async () => seller,
          updateProfile: async (_id: string, patch: Record<string, unknown>) =>
            ({ ...seller, ...patch }) as unknown as SellerProfile,
        } as unknown as ProfileService,
      },
      limits: {
        service: {
          getLimits: async () => ({
            level: 'L1',
            perOrderMinor: 30_000,
            monthlyMinor: 100_000,
            usedThisMonthMinor: 8_000,
            remainingThisMonthMinor: 92_000,
            currency: 'EUR',
            resetsAt: new Date('2026-12-31T23:00:00Z'),
          }),
        } as unknown as Pick<KycService, 'getLimits'>,
      },
    });

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await tracing.shutdown();
  });

  it('matches the documented health, environment, profile and limits schemas', async () => {
    const cases = [
      { method: 'get', path: '/v1/meta/health', expected: 200, auth: false },
      { method: 'get', path: '/v1/meta/environment', expected: 200, auth: false },
      { method: 'get', path: '/v1/me', expected: 200, auth: true },
      { method: 'get', path: '/v1/limits', expected: 200, auth: true },
    ] as const;

    for (const entry of cases) {
      const response = await fetch(`${baseUrl}${entry.path}`, {
        headers: entry.auth ? { authorization: 'Bearer token' } : {},
      });
      expect(response.status, entry.path).toBe(entry.expected);
      const body = await response.json();
      validateAgainst(
        pathSchema(document, entry.path, entry.method, entry.expected),
        body,
        document,
      );
    }
  });

  it('matches the documented profile update response', async () => {
    const response = await fetch(`${baseUrl}/v1/me`, {
      method: 'PATCH',
      headers: { authorization: 'Bearer token', 'content-type': 'application/json' },
      body: JSON.stringify({ language: 'fr' }),
    });
    expect(response.status).toBe(200);
    validateAgainst(pathSchema(document, '/v1/me', 'patch', 200), await response.json(), document);
  });

  it('matches the documented unauthorized problem shape', async () => {
    const response = await fetch(`${baseUrl}/v1/me`);
    expect(response.status).toBe(401);
    validateAgainst(pathSchema(document, '/v1/me', 'get', 401), await response.json(), document);
  });

  it('fails validation when a response field is missing or typed wrong', () => {
    const schema = pathSchema(document, '/v1/me', 'get', 200);
    expect(() => validateAgainst(schema, { id: 'seller-1' }, document)).toThrow();
    expect(() => validateAgainst(schema, { ...seller, display_name: 42 }, document)).toThrow();
  });
});

function pathSchema(
  root: Record<string, unknown>,
  path: string,
  method: string,
  status: number,
): Record<string, unknown> {
  const paths = root['paths'] as Record<string, Record<string, unknown>>;
  const operation = paths[path]?.[method] as Record<string, unknown> | undefined;
  if (!operation) throw new Error(`OpenAPI has no ${method.toUpperCase()} ${path}`);
  const responses = operation['responses'] as Record<string, unknown>;
  const response = responses[String(status)] as Record<string, unknown> | undefined;
  if (!response) throw new Error(`OpenAPI has no ${status} response for ${method} ${path}`);
  const resolvedResponse = (
    response['$ref'] ? resolveRef(root, String(response['$ref'])) : response
  ) as Record<string, unknown>;
  const content = resolvedResponse['content'] as Record<string, Record<string, unknown>>;
  const schema = content?.['application/json']?.['schema'];
  if (!schema) throw new Error(`OpenAPI has no JSON schema for ${method} ${path} ${status}`);
  return schema as Record<string, unknown>;
}

function validateAgainst(
  schema: Record<string, unknown>,
  value: unknown,
  root: Record<string, unknown>,
  path = '$',
): void {
  const resolved = schema['$ref']
    ? (resolveRef(root, String(schema['$ref'])) as Record<string, unknown>)
    : schema;

  if (Array.isArray(resolved['type']) && resolved['type'].includes('null') && value === null)
    return;
  if (resolved['enum'] && !(resolved['enum'] as unknown[]).includes(value)) {
    throw new Error(`${path} is not in the enum`);
  }

  const type = resolved['type'];
  if (type === 'object') {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error(`${path} must be an object`);
    }
    const record = value as Record<string, unknown>;
    for (const field of (resolved['required'] as string[] | undefined) ?? []) {
      if (!(field in record)) throw new Error(`${path}.${field} is required`);
    }
    const properties = (resolved['properties'] as Record<string, Record<string, unknown>>) ?? {};
    for (const [field, child] of Object.entries(properties)) {
      if (field in record) validateAgainst(child, record[field], root, `${path}.${field}`);
    }
    const additional = resolved['additionalProperties'];
    if (additional === false) {
      for (const field of Object.keys(record)) {
        if (!(field in properties)) throw new Error(`${path}.${field} is not allowed`);
      }
    } else if (additional && typeof additional === 'object') {
      for (const [field, child] of Object.entries(record)) {
        if (!(field in properties)) {
          validateAgainst(additional as Record<string, unknown>, child, root, `${path}.${field}`);
        }
      }
    }
    return;
  }

  if (type === 'array') {
    if (!Array.isArray(value)) throw new Error(`${path} must be an array`);
    const items = resolved['items'] as Record<string, unknown> | undefined;
    if (items)
      value.forEach((item, index) => validateAgainst(items, item, root, `${path}[${index}]`));
    return;
  }
  if (type === 'string' && typeof value !== 'string') throw new Error(`${path} must be a string`);
  if (type === 'integer' && !Number.isSafeInteger(value)) {
    throw new Error(`${path} must be an integer`);
  }
  if (type === 'number' && typeof value !== 'number') throw new Error(`${path} must be a number`);
  if (type === 'boolean' && typeof value !== 'boolean') throw new Error(`${path} must be boolean`);
  if (
    typeof resolved['minimum'] === 'number' &&
    (value as number) < (resolved['minimum'] as number)
  ) {
    throw new Error(`${path} is below the minimum`);
  }
}

function resolveRef(root: Record<string, unknown>, ref: string): unknown {
  if (!ref.startsWith('#/')) throw new Error(`Unsupported ref ${ref}`);
  let current: unknown = root;
  for (const part of ref.slice(2).split('/')) {
    if (current === null || typeof current !== 'object') throw new Error(`Bad ref ${ref}`);
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}
