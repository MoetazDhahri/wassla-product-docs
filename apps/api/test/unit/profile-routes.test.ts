import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { SessionsService } from '@wassla/auth';
import {
  ProfileError,
  type ProfileService,
  type SellerProfile,
  type SellerProfileUpdate,
} from '@wassla/profile';
import {
  MemoryErrorTracker,
  createLogger,
  createTracing,
  type Tracing,
} from '@wassla/observability';
import { createApiServer } from '../../src/http/server.js';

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

describe('profile routes', () => {
  let server: Server;
  let baseUrl: string;
  let tracing: Tracing;
  let updates: Array<{ sellerId: string; patch: SellerProfileUpdate }>;
  let profileError: ProfileError | undefined;

  beforeEach(async () => {
    updates = [];
    profileError = undefined;

    const service = {
      getProfile: async () => seller,
      updateProfile: async (sellerId: string, patch: SellerProfileUpdate) => {
        if (profileError) throw profileError;
        updates.push({ sellerId, patch });
        return { ...seller, ...patch } as SellerProfile;
      },
    } as unknown as ProfileService;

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
      profile: { service },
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

  function request(method: 'GET' | 'PATCH', body?: unknown): Promise<Response> {
    return fetch(`${baseUrl}/v1/me`, {
      method,
      headers: {
        authorization: 'Bearer token',
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  }

  it('returns the signed-in seller profile in contract shape', async () => {
    const response = await request('GET');
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      id: 'seller-1',
      display_name: 'Hamdi',
      activity_type: 'clothing',
      governorate: 'Tunis',
      language: 'ar-TN',
      currency: 'EUR',
      kyc_level: 'L1',
      notification_preferences: { push: true, sms: true, email: false },
    });
  });

  it('maps the PATCH body to the profile service', async () => {
    const response = await request('PATCH', {
      display_name: 'Hamdi Ben Ali',
      activity_type: null,
      language: 'fr',
      notification_preferences: { push: true, sms: false, email: true },
    });

    expect(response.status).toBe(200);
    expect(updates).toEqual([
      {
        sellerId: 'seller-1',
        patch: {
          displayName: 'Hamdi Ben Ali',
          activityType: null,
          language: 'fr',
          notificationPreferences: { push: true, sms: false, email: true },
        },
      },
    ]);
  });

  it('rejects an empty patch and an unknown field', async () => {
    expect((await request('PATCH', {})).status).toBe(400);
    expect((await request('PATCH', { display_name: 'Hamdi', is_admin: true })).status).toBe(400);
    expect(
      (
        await request('PATCH', {
          notification_preferences: { push: true, sms: true, email: false, fax: true },
        })
      ).status,
    ).toBe(400);
    expect(updates).toEqual([]);
  });

  it('maps a KYC name guard refusal to a conflict', async () => {
    profileError = new ProfileError(
      'reverification_required',
      'Changing your name requires KYC re-verification.',
      409,
    );

    const response = await request('PATCH', { display_name: 'Someone else' });
    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toMatchObject({
      code: 'reverification_required',
      status: 409,
    });
  });

  it('requires a seller session', async () => {
    const response = await fetch(`${baseUrl}/v1/me`);
    expect(response.status).toBe(401);
  });
});
