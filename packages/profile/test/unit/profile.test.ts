import { describe, expect, it } from 'vitest';
import type { ProfileDatabase, ProfileQueryable } from '../../src/database.js';
import { ProfileError, ProfileService } from '../../src/profile.js';

interface Row {
  id: string;
  display_name: string;
  activity_type: string | null;
  governorate: string | null;
  language: 'ar-TN' | 'fr' | 'en';
  currency: 'EUR' | 'TND';
  kyc_level: 'L0' | 'L1' | 'L2' | 'L3';
  kyc_verified_name: string | null;
  notification_preferences: { push: boolean; sms: boolean; email: boolean };
}

class ScriptedDatabase implements ProfileDatabase {
  readonly calls: Array<{ text: string; values: readonly unknown[] | undefined }> = [];
  private readonly responses: unknown[][] = [];

  push(...rows: unknown[][]): void {
    this.responses.push(...rows);
  }

  async query(text: string, values?: readonly unknown[]): Promise<{ rows: unknown[] }> {
    this.calls.push({ text, values });
    return { rows: this.responses.shift() ?? [] };
  }

  async transaction<T>(work: (tx: ProfileQueryable) => Promise<T>): Promise<T> {
    return work(this);
  }
}

const row: Row = {
  id: 'seller-1',
  display_name: 'Hamdi',
  activity_type: null,
  governorate: null,
  language: 'ar-TN',
  currency: 'EUR',
  kyc_level: 'L0',
  kyc_verified_name: null,
  notification_preferences: { push: true, sms: true, email: false },
};

describe('ProfileService', () => {
  it('reads and maps a seller profile', async () => {
    const database = new ScriptedDatabase();
    database.push([row]);
    const service = new ProfileService(database);

    await expect(service.getProfile('seller-1')).resolves.toEqual({
      id: 'seller-1',
      displayName: 'Hamdi',
      activityType: null,
      governorate: null,
      language: 'ar-TN',
      currency: 'EUR',
      kycLevel: 'L0',
      notificationPreferences: { push: true, sms: true, email: false },
    });
  });

  it('updates profile fields and writes an audit entry', async () => {
    const database = new ScriptedDatabase();
    database.push([row]); // select
    database.push([
      {
        ...row,
        language: 'fr',
        currency: 'TND',
        activity_type: 'clothing',
        governorate: 'Tunis',
      },
    ]); // update
    database.push([{ id: 'audit-1' }]); // audit insert
    const service = new ProfileService(database);

    const updated = await service.updateProfile(
      'seller-1',
      {
        language: 'fr',
        currency: 'TND',
        activityType: 'clothing',
        governorate: 'Tunis',
      },
      { traceId: 'trace-1' },
    );

    expect(updated.language).toBe('fr');
    expect(updated.currency).toBe('TND');
    expect(database.calls[1]?.text).toContain('UPDATE auth.users');
    expect(database.calls[2]?.values?.[2]).toBe('seller.profile.updated');
  });

  it('refuses a name change after KYC without a verified name', async () => {
    const database = new ScriptedDatabase();
    database.push([
      {
        ...row,
        kyc_level: 'L1',
        kyc_verified_name: 'Hamdi',
      },
    ]);
    const service = new ProfileService(database);

    await expect(
      service.updateProfile('seller-1', { displayName: 'Hamdi Two' }),
    ).rejects.toMatchObject({ code: 'reverification_required', status: 409 });
  });

  it('allows a name change while still at L0', async () => {
    const database = new ScriptedDatabase();
    database.push([row]);
    database.push([{ ...row, display_name: 'Hamdi Two' }]);
    database.push([{ id: 'audit-1' }]);
    const service = new ProfileService(database);

    await expect(
      service.updateProfile('seller-1', { displayName: 'Hamdi Two' }),
    ).resolves.toMatchObject({ displayName: 'Hamdi Two' });
  });

  it('validates language, currency and non-empty patches', async () => {
    const service = new ProfileService(new ScriptedDatabase());

    await expect(
      service.updateProfile('seller-1', { language: 'de' as never }),
    ).rejects.toBeInstanceOf(ProfileError);
    await expect(
      service.updateProfile('seller-1', { currency: 'USD' as never }),
    ).rejects.toBeInstanceOf(ProfileError);
    await expect(service.updateProfile('seller-1', {})).rejects.toMatchObject({
      code: 'validation_failed',
    });
  });
});
