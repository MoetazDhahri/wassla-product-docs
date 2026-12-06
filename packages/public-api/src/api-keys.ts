import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { Pool } from 'pg';

export const API_KEY_SCOPES = ['orders:read', 'orders:write', 'webhooks:manage'] as const;
export type ApiKeyScope = (typeof API_KEY_SCOPES)[number];
export type ApiKeyStatus = 'ACTIVE' | 'REVOKED';

export type ApiKeyErrorCode = 'validation_failed' | 'invalid_key' | 'not_found';

export class ApiKeyError extends Error {
  constructor(
    readonly code: ApiKeyErrorCode,
    message: string,
    readonly status: 400 | 401 | 404,
  ) {
    super(message);
    this.name = 'ApiKeyError';
  }
}

export interface ApiKeyRecord {
  readonly id: string;
  readonly sellerId: string;
  readonly name: string;
  readonly keyHash: string;
  readonly keyPrefix: string;
  readonly scopes: readonly ApiKeyScope[];
  readonly status: ApiKeyStatus;
  readonly createdAt: Date;
  readonly lastUsedAt: Date | null;
  readonly revokedAt: Date | null;
}

export interface ApiKeySummary {
  readonly id: string;
  readonly name: string;
  readonly keyPrefix: string;
  readonly scopes: readonly ApiKeyScope[];
  readonly status: ApiKeyStatus;
  readonly createdAt: Date;
  readonly lastUsedAt: Date | null;
  readonly revokedAt: Date | null;
}

export interface ApiKeyCreated {
  readonly id: string;
  readonly key: string;
  readonly keyPrefix: string;
  readonly scopes: readonly ApiKeyScope[];
}

export interface AuthenticatedApiKey {
  readonly id: string;
  readonly sellerId: string;
  readonly scopes: readonly ApiKeyScope[];
}

export interface ApiKeyRepository {
  create(record: ApiKeyRecord): Promise<void>;
  findByHash(hash: string): Promise<ApiKeyRecord | undefined>;
  findById(id: string): Promise<ApiKeyRecord | undefined>;
  listBySeller(sellerId: string): Promise<readonly ApiKeyRecord[]>;
  revoke(id: string, sellerId: string, at: Date): Promise<boolean>;
  touch(id: string, at: Date): Promise<void>;
}

export interface ApiKeyServiceOptions {
  clock?: () => Date;
  idFactory?: () => string;
  keyFactory?: () => string;
}

/**
 * P2-040: scoped seller API keys. Only a SHA-256 hash is stored; the raw key is
 * returned once on creation and rotation.
 */
export class ApiKeyService {
  private readonly clock: () => Date;
  private readonly idFactory: () => string;
  private readonly keyFactory: () => string;

  constructor(
    private readonly repository: ApiKeyRepository,
    options: ApiKeyServiceOptions = {},
  ) {
    this.clock = options.clock ?? (() => new Date());
    this.idFactory = options.idFactory ?? randomUUID;
    this.keyFactory = options.keyFactory ?? generateApiKey;
  }

  async create(input: {
    sellerId: string;
    name: string;
    scopes: readonly string[];
  }): Promise<ApiKeyCreated> {
    return this.createInternal(input.sellerId, input.name, input.scopes);
  }

  async authenticate(rawKey: string): Promise<AuthenticatedApiKey> {
    if (rawKey.length < 32) {
      throw new ApiKeyError('invalid_key', 'The API key is not valid.', 401);
    }
    const record = await this.repository.findByHash(hashApiKey(rawKey));
    if (!record || record.status !== 'ACTIVE') {
      throw new ApiKeyError('invalid_key', 'The API key is not valid.', 401);
    }
    await this.repository.touch(record.id, this.clock());
    return { id: record.id, sellerId: record.sellerId, scopes: record.scopes };
  }

  async rotate(sellerId: string, id: string): Promise<ApiKeyCreated> {
    const current = await this.repository.findById(id);
    if (!current || current.sellerId !== sellerId) {
      throw new ApiKeyError('not_found', 'API key not found.', 404);
    }
    if (current.status !== 'ACTIVE') {
      throw new ApiKeyError('invalid_key', 'The API key is not active.', 401);
    }
    const revoked = await this.repository.revoke(id, sellerId, this.clock());
    if (!revoked) throw new ApiKeyError('not_found', 'API key not found.', 404);
    return this.createInternal(sellerId, current.name, current.scopes);
  }

  async revoke(sellerId: string, id: string): Promise<void> {
    const revoked = await this.repository.revoke(id, sellerId, this.clock());
    if (!revoked) throw new ApiKeyError('not_found', 'API key not found.', 404);
  }

  async list(sellerId: string): Promise<readonly ApiKeySummary[]> {
    const rows = await this.repository.listBySeller(sellerId);
    return rows.map(toSummary);
  }

  private async createInternal(
    sellerId: string,
    name: string,
    scopes: readonly string[],
  ): Promise<ApiKeyCreated> {
    if (!sellerId) throw new ApiKeyError('validation_failed', 'A seller is required.', 400);
    if (!name.trim()) throw new ApiKeyError('validation_failed', 'A key name is required.', 400);
    const unique = [...new Set(scopes)];
    if (unique.length === 0 || unique.some((scope) => !isScope(scope))) {
      throw new ApiKeyError('validation_failed', 'The API key scopes are invalid.', 400);
    }
    const key = this.keyFactory();
    if (key.length < 32) {
      throw new ApiKeyError('validation_failed', 'The API key is too short.', 400);
    }
    const now = this.clock();
    const record: ApiKeyRecord = {
      id: this.idFactory(),
      sellerId,
      name: name.trim(),
      keyHash: hashApiKey(key),
      keyPrefix: key.slice(0, 12),
      scopes: unique as ApiKeyScope[],
      status: 'ACTIVE',
      createdAt: now,
      lastUsedAt: null,
      revokedAt: null,
    };
    await this.repository.create(record);
    return {
      id: record.id,
      key,
      keyPrefix: record.keyPrefix,
      scopes: record.scopes,
    };
  }
}

export class InMemoryApiKeyRepository implements ApiKeyRepository {
  private readonly records = new Map<string, ApiKeyRecord>();

  async create(record: ApiKeyRecord): Promise<void> {
    this.records.set(record.id, record);
  }

  async findByHash(hash: string): Promise<ApiKeyRecord | undefined> {
    return [...this.records.values()].find((record) => record.keyHash === hash);
  }

  async findById(id: string): Promise<ApiKeyRecord | undefined> {
    return this.records.get(id);
  }

  async listBySeller(sellerId: string): Promise<readonly ApiKeyRecord[]> {
    return [...this.records.values()]
      .filter((record) => record.sellerId === sellerId)
      .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime());
  }

  async revoke(id: string, sellerId: string, at: Date): Promise<boolean> {
    const record = this.records.get(id);
    if (!record || record.sellerId !== sellerId || record.status !== 'ACTIVE') return false;
    this.records.set(id, { ...record, status: 'REVOKED', revokedAt: at });
    return true;
  }

  async touch(id: string, at: Date): Promise<void> {
    const record = this.records.get(id);
    if (record) this.records.set(id, { ...record, lastUsedAt: at });
  }
}

export class PgApiKeyRepository implements ApiKeyRepository {
  constructor(private readonly pool: Pool) {}

  async create(record: ApiKeyRecord): Promise<void> {
    await this.pool.query(
      `INSERT INTO platform.api_keys
         (id, seller_id, name, key_hash, key_prefix, scopes, status,
          created_at, last_used_at, revoked_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        record.id,
        record.sellerId,
        record.name,
        record.keyHash,
        record.keyPrefix,
        record.scopes,
        record.status,
        record.createdAt.toISOString(),
        record.lastUsedAt?.toISOString() ?? null,
        record.revokedAt?.toISOString() ?? null,
      ],
    );
  }

  async findByHash(hash: string): Promise<ApiKeyRecord | undefined> {
    const { rows } = await this.pool.query(`SELECT * FROM platform.api_keys WHERE key_hash = $1`, [
      hash,
    ]);
    return rows[0] ? mapRow(rows[0] as Record<string, unknown>) : undefined;
  }

  async findById(id: string): Promise<ApiKeyRecord | undefined> {
    const { rows } = await this.pool.query(`SELECT * FROM platform.api_keys WHERE id = $1`, [id]);
    return rows[0] ? mapRow(rows[0] as Record<string, unknown>) : undefined;
  }

  async listBySeller(sellerId: string): Promise<readonly ApiKeyRecord[]> {
    const { rows } = await this.pool.query(
      `SELECT * FROM platform.api_keys
       WHERE seller_id = $1
       ORDER BY created_at DESC`,
      [sellerId],
    );
    return (rows as Record<string, unknown>[]).map(mapRow);
  }

  async revoke(id: string, sellerId: string, at: Date): Promise<boolean> {
    const result = await this.pool.query(
      `UPDATE platform.api_keys
       SET status = 'REVOKED', revoked_at = $3
       WHERE id = $1 AND seller_id = $2 AND status = 'ACTIVE'`,
      [id, sellerId, at.toISOString()],
    );
    return result.rowCount === 1;
  }

  async touch(id: string, at: Date): Promise<void> {
    await this.pool.query(`UPDATE platform.api_keys SET last_used_at = $2 WHERE id = $1`, [
      id,
      at.toISOString(),
    ]);
  }
}

export function generateApiKey(): string {
  return `wsk_${randomBytes(32).toString('base64url')}`;
}

export function hashApiKey(rawKey: string): string {
  return createHash('sha256').update(rawKey).digest('hex');
}

function isScope(value: string): value is ApiKeyScope {
  return (API_KEY_SCOPES as readonly string[]).includes(value);
}

function toSummary(record: ApiKeyRecord): ApiKeySummary {
  return {
    id: record.id,
    name: record.name,
    keyPrefix: record.keyPrefix,
    scopes: record.scopes,
    status: record.status,
    createdAt: record.createdAt,
    lastUsedAt: record.lastUsedAt,
    revokedAt: record.revokedAt,
  };
}

function mapRow(row: Record<string, unknown>): ApiKeyRecord {
  return {
    id: String(row['id']),
    sellerId: String(row['seller_id']),
    name: String(row['name']),
    keyHash: String(row['key_hash']),
    keyPrefix: String(row['key_prefix']),
    scopes: row['scopes'] as ApiKeyScope[],
    status: row['status'] as ApiKeyStatus,
    createdAt: new Date(row['created_at'] as string),
    lastUsedAt: row['last_used_at'] ? new Date(row['last_used_at'] as string) : null,
    revokedAt: row['revoked_at'] ? new Date(row['revoked_at'] as string) : null,
  };
}
