import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BACKUP_POLICY,
  backupObjectKey,
  manifestsToDelete,
  missingBackupDays,
  recordRestoreDrill,
  verifyBackupManifest,
  type BackupManifest,
} from '../../src/index.js';

const now = new Date('2026-12-05T12:00:00.000Z');

function manifest(overrides: Partial<BackupManifest> = {}): BackupManifest {
  return {
    key: 'postgres/2026/12/05/wassla.dump',
    createdAt: new Date('2026-12-05T02:00:00.000Z'),
    sizeBytes: 1024,
    sha256: 'a'.repeat(64),
    encrypted: true,
    private: true,
    ...overrides,
  };
}

describe('backup manifests', () => {
  it('builds a dated object key', () => {
    expect(backupObjectKey(now)).toBe('postgres/2026/12/05/wassla.dump');
  });

  it('accepts a fresh encrypted private backup', () => {
    expect(verifyBackupManifest(manifest(), now)).toEqual({ ok: true, issues: [] });
  });

  it('names every defect', () => {
    expect(
      verifyBackupManifest(
        manifest({
          createdAt: new Date('2026-12-03T00:00:00.000Z'),
          sizeBytes: 0,
          sha256: 'nope',
          encrypted: false,
          private: false,
        }),
        now,
      ),
    ).toEqual({
      ok: false,
      issues: ['stale_backup', 'empty_backup', 'unencrypted', 'not_private', 'invalid_checksum'],
    });
  });

  it('deletes only backups older than the retention window', () => {
    const old = manifest({ key: 'old', createdAt: new Date('2026-10-01T00:00:00.000Z') });
    const current = manifest({ key: 'current' });
    expect(manifestsToDelete([old, current], now)).toEqual(['old']);
  });

  it('reports missing daily coverage', () => {
    const missing = missingBackupDays([manifest()], now, {
      ...DEFAULT_BACKUP_POLICY,
      dailyRetentionDays: 3,
    });
    expect(missing).toEqual(['2026-12-04', '2026-12-03']);
  });
});

describe('restore drills', () => {
  it('passes inside the RTO with every check', () => {
    const drill = recordRestoreDrill({
      backupKey: 'postgres/2026/12/05/wassla.dump',
      startedAt: new Date('2026-12-05T03:00:00.000Z'),
      finishedAt: new Date('2026-12-05T05:00:00.000Z'),
      checks: ['schema', 'seed', 'reconciliation'],
    });
    expect(drill).toMatchObject({
      durationMinutes: 120,
      withinRto: true,
      passed: true,
    });
  });

  it('fails a drill that misses a check or the RTO', () => {
    const drill = recordRestoreDrill({
      backupKey: 'postgres/2026/12/05/wassla.dump',
      startedAt: new Date('2026-12-05T00:00:00.000Z'),
      finishedAt: new Date('2026-12-05T05:00:00.000Z'),
      checks: ['schema'],
    });
    expect(drill.withinRto).toBe(false);
    expect(drill.passed).toBe(false);
  });

  it('refuses an impossible timeline', () => {
    expect(() =>
      recordRestoreDrill({
        backupKey: 'x',
        startedAt: now,
        finishedAt: new Date(now.getTime() - 1_000),
        checks: [],
      }),
    ).toThrow(RangeError);
  });
});
