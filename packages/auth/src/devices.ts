import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { AuditLog } from '@wassla/audit';
import type { AuthDatabase } from './database.js';

export type DeviceStatus = 'ACTIVE' | 'REVOKED';
export type DeviceActorType = 'seller' | 'staff';

export type DeviceErrorCode = 'validation_failed' | 'device_not_found' | 'device_revoked';

export class DeviceError extends Error {
  constructor(
    readonly code: DeviceErrorCode,
    message: string,
    readonly status: 400 | 404 | 409,
  ) {
    super(message);
    this.name = 'DeviceError';
  }
}

export interface DeviceServiceOptions {
  clock?: () => Date;
  idFactory?: () => string;
  keyFactory?: () => string;
}

export interface BindDeviceInput {
  userId: string;
  name?: string | null;
  platform?: string | null;
  traceId?: string | null;
}

export interface BindDeviceResult {
  deviceId: string;
  deviceKey: string;
  boundAt: Date;
}

export interface VerifiedDevice {
  userId: string;
  deviceId: string;
  name: string | null;
  lastSeenAt: Date;
}

export interface DeviceSummary {
  id: string;
  name: string | null;
  platform: string | null;
  status: DeviceStatus;
  boundAt: Date;
  lastSeenAt: Date | null;
  revokedAt: Date | null;
}

export interface RevokeDeviceInput {
  userId: string;
  deviceId: string;
  revokedBy: string;
  actorType: DeviceActorType;
  traceId?: string | null;
}

interface DeviceRow {
  id: string;
  user_id: string;
  name: string | null;
  platform: string | null;
  status: DeviceStatus;
  bound_at: Date;
  last_seen_at: Date | null;
  revoked_at: Date | null;
}

/**
 * P2-041: device keys are generated once, stored only as SHA-256 hashes and can
 * be revoked. A revoked or unknown key falls back to OTP sign-in.
 */
export class DeviceBindingService {
  private readonly clock: () => Date;
  private readonly idFactory: () => string;
  private readonly keyFactory: () => string;

  constructor(
    private readonly database: AuthDatabase,
    options: DeviceServiceOptions = {},
  ) {
    this.clock = options.clock ?? (() => new Date());
    this.idFactory = options.idFactory ?? randomUUID;
    this.keyFactory = options.keyFactory ?? (() => randomBytes(32).toString('base64url'));
  }

  async bind(input: BindDeviceInput): Promise<BindDeviceResult> {
    if (!input.userId) {
      throw new DeviceError('validation_failed', 'A user is required.', 400);
    }
    const now = this.clock();
    const deviceKey = this.keyFactory();
    if (deviceKey.length < 32) {
      throw new DeviceError('validation_failed', 'The device key is too short.', 400);
    }

    const { rows } = await this.database.query(
      `INSERT INTO auth.devices
         (id, user_id, device_key_hash, name, platform, bound_at, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $6)
       RETURNING id, bound_at`,
      [
        this.idFactory(),
        input.userId,
        hashDeviceKey(deviceKey),
        input.name ?? null,
        input.platform ?? null,
        now.toISOString(),
      ],
    );
    const row = rows[0] as { id: string; bound_at: Date } | undefined;
    if (!row) throw new Error('device insert returned no row');

    await this.audit('auth.device.bound', 'seller', input.userId, row.id, input.traceId);
    return { deviceId: row.id, deviceKey, boundAt: new Date(row.bound_at) };
  }

  async verify(deviceKey: string): Promise<VerifiedDevice> {
    if (!deviceKey || deviceKey.length < 32) {
      throw new DeviceError('device_not_found', 'This device is not recognised.', 404);
    }
    const now = this.clock();
    const { rows } = await this.database.query(
      `UPDATE auth.devices
       SET last_seen_at = $2
       WHERE device_key_hash = $1 AND status = 'ACTIVE'
       RETURNING id, user_id, name, last_seen_at`,
      [hashDeviceKey(deviceKey), now.toISOString()],
    );
    const row = rows[0] as
      { id: string; user_id: string; name: string | null; last_seen_at: Date } | undefined;
    if (!row) {
      throw new DeviceError('device_not_found', 'This device is not recognised.', 404);
    }
    return {
      userId: row.user_id,
      deviceId: row.id,
      name: row.name,
      lastSeenAt: new Date(row.last_seen_at),
    };
  }

  async list(userId: string): Promise<readonly DeviceSummary[]> {
    const { rows } = await this.database.query(
      `SELECT id, user_id, name, platform, status, bound_at, last_seen_at, revoked_at
       FROM auth.devices
       WHERE user_id = $1
       ORDER BY bound_at DESC`,
      [userId],
    );
    return (rows as DeviceRow[]).map(mapDevice);
  }

  async revoke(input: RevokeDeviceInput): Promise<void> {
    if (input.actorType !== 'seller' && input.actorType !== 'staff') {
      throw new DeviceError('validation_failed', 'Unknown actor type.', 400);
    }
    const now = this.clock().toISOString();
    const { rows } = await this.database.query(
      `UPDATE auth.devices
       SET status = 'REVOKED', revoked_at = $2, revoked_by = $3
       WHERE id = $1
         AND status = 'ACTIVE'
         AND ($4 = 'staff' OR user_id = $5)
       RETURNING id, user_id`,
      [input.deviceId, now, input.revokedBy, input.actorType, input.userId],
    );
    const row = rows[0] as { id: string; user_id: string } | undefined;
    if (!row) {
      throw new DeviceError('device_not_found', 'Device not found.', 404);
    }
    await this.audit(
      'auth.device.revoked',
      input.actorType,
      input.revokedBy,
      row.id,
      input.traceId,
    );
  }

  private async audit(
    action: string,
    actorType: DeviceActorType,
    actorId: string,
    deviceId: string,
    traceId: string | null | undefined,
  ): Promise<void> {
    try {
      await new AuditLog(this.database).record({
        actor: { type: actorType, id: actorId },
        action,
        subject: { type: 'device', id: deviceId },
        outcome: 'success',
        summary: action,
        traceId: traceId ?? null,
      });
    } catch {
      // A monitoring side effect must not change the auth decision.
    }
  }
}

function mapDevice(row: DeviceRow): DeviceSummary {
  return {
    id: row.id,
    name: row.name,
    platform: row.platform,
    status: row.status,
    boundAt: new Date(row.bound_at),
    lastSeenAt: row.last_seen_at ? new Date(row.last_seen_at) : null,
    revokedAt: row.revoked_at ? new Date(row.revoked_at) : null,
  };
}

function hashDeviceKey(deviceKey: string): string {
  return createHash('sha256').update(deviceKey).digest('hex');
}
