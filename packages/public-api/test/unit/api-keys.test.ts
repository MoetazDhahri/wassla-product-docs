import { describe, expect, it } from 'vitest';
import {
  ApiKeyError,
  ApiKeyService,
  InMemoryApiKeyRepository,
  hashApiKey,
} from '../../src/index.js';

const now = new Date('2026-12-05T18:00:00.000Z');

function service(): ApiKeyService {
  let sequence = 0;
  return new ApiKeyService(new InMemoryApiKeyRepository(), {
    clock: () => now,
    idFactory: () => `key-${(sequence += 1)}`,
    keyFactory: () => `wsk_${'a'.repeat(32)}${sequence}`,
  });
}

describe('ApiKeyService', () => {
  it('creates a scoped key and returns the raw secret once', async () => {
    const keys = service();
    const created = await keys.create({
      sellerId: 'seller-1',
      name: 'Shop',
      scopes: ['orders:read'],
    });

    expect(created.key.startsWith('wsk_')).toBe(true);
    expect(created.keyPrefix).toBe(created.key.slice(0, 12));
    expect(created.scopes).toEqual(['orders:read']);

    const list = await keys.list('seller-1');
    expect(list).toHaveLength(1);
    expect(JSON.stringify(list)).not.toContain(created.key);
    expect(JSON.stringify(list)).not.toContain(hashApiKey(created.key));
  });

  it('authenticates an active key and rejects it after revocation', async () => {
    const keys = service();
    const created = await keys.create({
      sellerId: 'seller-1',
      name: 'Shop',
      scopes: ['orders:read'],
    });

    await expect(keys.authenticate(created.key)).resolves.toEqual({
      id: created.id,
      sellerId: 'seller-1',
      scopes: ['orders:read'],
    });
    await keys.revoke('seller-1', created.id);
    await expect(keys.authenticate(created.key)).rejects.toMatchObject({
      code: 'invalid_key',
      status: 401,
    });
  });

  it('rotates a key so the old secret stops working', async () => {
    const keys = service();
    const first = await keys.create({
      sellerId: 'seller-1',
      name: 'Shop',
      scopes: ['orders:read'],
    });
    const second = await keys.rotate('seller-1', first.id);

    await expect(keys.authenticate(first.key)).rejects.toBeInstanceOf(ApiKeyError);
    await expect(keys.authenticate(second.key)).resolves.toMatchObject({
      sellerId: 'seller-1',
      scopes: ['orders:read'],
    });
  });

  it('does not let one seller manage another seller key', async () => {
    const keys = service();
    const created = await keys.create({
      sellerId: 'seller-1',
      name: 'Shop',
      scopes: ['orders:read'],
    });
    await expect(keys.revoke('seller-2', created.id)).rejects.toMatchObject({
      code: 'not_found',
    });
  });

  it('rejects empty or unknown scopes', async () => {
    const keys = service();
    await expect(
      keys.create({ sellerId: 'seller-1', name: 'Shop', scopes: [] }),
    ).rejects.toBeInstanceOf(ApiKeyError);
    await expect(
      keys.create({ sellerId: 'seller-1', name: 'Shop', scopes: ['admin'] }),
    ).rejects.toBeInstanceOf(ApiKeyError);
  });
});
