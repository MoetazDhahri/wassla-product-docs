import { AuditLog } from '@wassla/audit';
import type { ProfileDatabase, ProfileQueryable } from './database.js';

export const LANGUAGES = ['ar-TN', 'fr', 'en'] as const;
export const CURRENCIES = ['EUR', 'TND'] as const;
export const KYC_LEVELS = ['L0', 'L1', 'L2', 'L3'] as const;

export type Language = (typeof LANGUAGES)[number];
export type Currency = (typeof CURRENCIES)[number];
export type KycLevel = (typeof KYC_LEVELS)[number];

export interface NotificationPreferences {
  push: boolean;
  sms: boolean;
  email: boolean;
}

export interface SellerProfile {
  id: string;
  displayName: string;
  activityType: string | null;
  governorate: string | null;
  language: Language;
  currency: Currency;
  kycLevel: KycLevel;
  notificationPreferences: NotificationPreferences;
}

export interface SellerProfileUpdate {
  displayName?: string;
  activityType?: string | null;
  governorate?: string | null;
  language?: Language;
  currency?: Currency;
  notificationPreferences?: NotificationPreferences;
}

export type ProfileErrorCode = 'validation_failed' | 'not_found' | 'reverification_required';

export class ProfileError extends Error {
  constructor(
    readonly code: ProfileErrorCode,
    message: string,
    readonly status: 400 | 404 | 409,
  ) {
    super(message);
    this.name = 'ProfileError';
  }
}

interface UserRow {
  id: string;
  display_name: string;
  activity_type: string | null;
  governorate: string | null;
  language: Language;
  currency: Currency;
  kyc_level: KycLevel;
  kyc_verified_name: string | null;
  notification_preferences: NotificationPreferences;
}

export interface UpdateProfileOptions {
  traceId?: string | null;
}

/**
 * P2-012: seller profile read/update. A name change after KYC approval is
 * refused until the KYC flow records a new verified name (`P2-013`/`P2-019`).
 * Every successful update writes an audit entry.
 */
export class ProfileService {
  constructor(private readonly database: ProfileDatabase) {}

  async getProfile(sellerId: string): Promise<SellerProfile> {
    if (!sellerId) {
      throw new ProfileError('validation_failed', 'Seller id is required.', 400);
    }
    const result = await this.database.query(
      `SELECT id, display_name, activity_type, governorate, language, currency,
              kyc_level, kyc_verified_name, notification_preferences
       FROM auth.users
       WHERE id = $1`,
      [sellerId],
    );
    const row = result.rows[0] as UserRow | undefined;
    if (!row) {
      throw new ProfileError('not_found', 'Seller not found.', 404);
    }
    return mapProfile(row);
  }

  async updateProfile(
    sellerId: string,
    patch: SellerProfileUpdate,
    options: UpdateProfileOptions = {},
  ): Promise<SellerProfile> {
    if (!sellerId) {
      throw new ProfileError('validation_failed', 'Seller id is required.', 400);
    }
    const changes = validatePatch(patch);

    return this.database.transaction(async (tx) => {
      const current = await tx.query(
        `SELECT id, display_name, activity_type, governorate, language, currency,
                kyc_level, kyc_verified_name, notification_preferences
         FROM auth.users
         WHERE id = $1
         FOR UPDATE`,
        [sellerId],
      );
      const row = current.rows[0] as UserRow | undefined;
      if (!row) {
        throw new ProfileError('not_found', 'Seller not found.', 404);
      }

      if (
        changes.displayName !== undefined &&
        changes.displayName !== row.display_name &&
        row.kyc_level !== 'L0' &&
        row.kyc_verified_name !== changes.displayName
      ) {
        throw new ProfileError(
          'reverification_required',
          'Changing your name requires KYC re-verification.',
          409,
        );
      }

      const updated = await tx.query(buildUpdateSql(changes), buildUpdateValues(sellerId, changes));
      const updatedRow = updated.rows[0] as UserRow | undefined;
      if (!updatedRow) throw new Error('profile update returned no row');

      const changedFields = Object.keys(changes);
      const audit = new AuditLog(tx);
      await audit.record({
        actor: { type: 'seller', id: sellerId },
        action: 'seller.profile.updated',
        subject: { type: 'seller', id: sellerId },
        outcome: 'success',
        summary: `Updated: ${changedFields.join(', ')}`,
        traceId: options.traceId ?? null,
      });

      return mapProfile(updatedRow);
    });
  }
}

interface ValidatedPatch {
  displayName?: string;
  activityType?: string | null;
  governorate?: string | null;
  language?: Language;
  currency?: Currency;
  notificationPreferences?: NotificationPreferences;
}

function validatePatch(patch: SellerProfileUpdate): ValidatedPatch {
  const result: ValidatedPatch = {};
  let count = 0;

  if (patch.displayName !== undefined) {
    const value = patch.displayName.trim();
    if (value.length < 1 || value.length > 80) {
      throw new ProfileError('validation_failed', 'Display name must be 1 to 80 characters.', 400);
    }
    result.displayName = value;
    count += 1;
  }

  if (patch.activityType !== undefined) {
    result.activityType = optionalText(patch.activityType, 'Activity type');
    count += 1;
  }

  if (patch.governorate !== undefined) {
    result.governorate = optionalText(patch.governorate, 'Governorate');
    count += 1;
  }

  if (patch.language !== undefined) {
    if (!LANGUAGES.includes(patch.language)) {
      throw new ProfileError('validation_failed', 'Language must be ar-TN, fr or en.', 400);
    }
    result.language = patch.language;
    count += 1;
  }

  if (patch.currency !== undefined) {
    if (!CURRENCIES.includes(patch.currency)) {
      throw new ProfileError('validation_failed', 'Currency must be EUR or TND.', 400);
    }
    result.currency = patch.currency;
    count += 1;
  }

  if (patch.notificationPreferences !== undefined) {
    result.notificationPreferences = validatePreferences(patch.notificationPreferences);
    count += 1;
  }

  if (count === 0) {
    throw new ProfileError('validation_failed', 'At least one profile field is required.', 400);
  }

  return result;
}

function optionalText(value: string | null, label: string): string | null {
  if (value === null) return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  if (trimmed.length > 80) {
    throw new ProfileError('validation_failed', `${label} must be at most 80 characters.`, 400);
  }
  return trimmed;
}

function validatePreferences(value: NotificationPreferences): NotificationPreferences {
  if (
    !value ||
    typeof value.push !== 'boolean' ||
    typeof value.sms !== 'boolean' ||
    typeof value.email !== 'boolean'
  ) {
    throw new ProfileError(
      'validation_failed',
      'Notification preferences need push, sms and email booleans.',
      400,
    );
  }
  return { push: value.push, sms: value.sms, email: value.email };
}

function buildUpdateSql(patch: ValidatedPatch): string {
  const columns: string[] = [];
  let index = 1;

  if (patch.displayName !== undefined) {
    index += 1;
    columns.push(`display_name = $${index}`);
  }
  if (patch.activityType !== undefined) {
    index += 1;
    columns.push(`activity_type = $${index}`);
  }
  if (patch.governorate !== undefined) {
    index += 1;
    columns.push(`governorate = $${index}`);
  }
  if (patch.language !== undefined) {
    index += 1;
    columns.push(`language = $${index}`);
  }
  if (patch.currency !== undefined) {
    index += 1;
    columns.push(`currency = $${index}`);
  }
  if (patch.notificationPreferences !== undefined) {
    index += 1;
    columns.push(`notification_preferences = $${index}::jsonb`);
  }

  return `UPDATE auth.users
          SET ${columns.join(', ')}, updated_at = now()
          WHERE id = $1
          RETURNING id, display_name, activity_type, governorate, language,
                    currency, kyc_level, kyc_verified_name, notification_preferences`;
}

function buildUpdateValues(sellerId: string, patch: ValidatedPatch): unknown[] {
  const values: unknown[] = [sellerId];
  if (patch.displayName !== undefined) values.push(patch.displayName);
  if (patch.activityType !== undefined) values.push(patch.activityType);
  if (patch.governorate !== undefined) values.push(patch.governorate);
  if (patch.language !== undefined) values.push(patch.language);
  if (patch.currency !== undefined) values.push(patch.currency);
  if (patch.notificationPreferences !== undefined) {
    values.push(JSON.stringify(patch.notificationPreferences));
  }
  return values;
}

function mapProfile(row: UserRow): SellerProfile {
  return {
    id: row.id,
    displayName: row.display_name,
    activityType: row.activity_type,
    governorate: row.governorate,
    language: row.language,
    currency: row.currency,
    kycLevel: row.kyc_level,
    notificationPreferences: row.notification_preferences,
  };
}

export type { ProfileQueryable };
