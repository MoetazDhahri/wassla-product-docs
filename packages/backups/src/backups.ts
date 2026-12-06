export interface BackupPolicy {
  readonly dailyRetentionDays: number;
  readonly maxBackupAgeHours: number;
  readonly restoreDrillEveryDays: number;
  readonly rtoMinutes: number;
}

/** BR-SEC-07 and BR-INF-05. */
export const DEFAULT_BACKUP_POLICY: BackupPolicy = {
  dailyRetentionDays: 30,
  maxBackupAgeHours: 26,
  restoreDrillEveryDays: 90,
  rtoMinutes: 240,
};

export interface BackupManifest {
  readonly key: string;
  readonly createdAt: Date;
  readonly sizeBytes: number;
  readonly sha256: string;
  readonly encrypted: boolean;
  readonly private: boolean;
}

export type BackupIssue =
  'stale_backup' | 'empty_backup' | 'unencrypted' | 'not_private' | 'invalid_checksum';

export interface BackupVerification {
  readonly ok: boolean;
  readonly issues: readonly BackupIssue[];
}

export interface RestoreDrillInput {
  readonly backupKey: string;
  readonly startedAt: Date;
  readonly finishedAt: Date;
  readonly checks: readonly string[];
}

export interface RestoreDrillRecord {
  readonly backupKey: string;
  readonly startedAt: Date;
  readonly finishedAt: Date;
  readonly durationMinutes: number;
  readonly checks: readonly string[];
  readonly withinRto: boolean;
  readonly passed: boolean;
}

const REQUIRED_RESTORE_CHECKS = ['schema', 'seed', 'reconciliation'] as const;
const SHA256_PATTERN = /^[0-9a-f]{64}$/i;

export function backupObjectKey(date: Date): string {
  const year = String(date.getUTCFullYear());
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `postgres/${year}/${month}/${day}/wassla.dump`;
}

export function verifyBackupManifest(
  manifest: BackupManifest,
  now: Date,
  policy: BackupPolicy = DEFAULT_BACKUP_POLICY,
): BackupVerification {
  const issues: BackupIssue[] = [];
  const ageHours = (now.getTime() - new Date(manifest.createdAt).getTime()) / 3_600_000;
  if (ageHours > policy.maxBackupAgeHours) issues.push('stale_backup');
  if (manifest.sizeBytes <= 0) issues.push('empty_backup');
  if (!manifest.encrypted) issues.push('unencrypted');
  if (!manifest.private) issues.push('not_private');
  if (!SHA256_PATTERN.test(manifest.sha256)) issues.push('invalid_checksum');
  return { ok: issues.length === 0, issues };
}

export function retentionCutoff(now: Date, policy: BackupPolicy = DEFAULT_BACKUP_POLICY): Date {
  return new Date(now.getTime() - policy.dailyRetentionDays * 86_400_000);
}

export function manifestsToDelete(
  manifests: readonly BackupManifest[],
  now: Date,
  policy: BackupPolicy = DEFAULT_BACKUP_POLICY,
): readonly string[] {
  const cutoff = retentionCutoff(now, policy);
  return manifests
    .filter((manifest) => new Date(manifest.createdAt) < cutoff)
    .map((manifest) => manifest.key);
}

/**
 * Returns the UTC dates in the retention window with no daily backup. An empty
 * list means every day is covered.
 */
export function missingBackupDays(
  manifests: readonly BackupManifest[],
  now: Date,
  policy: BackupPolicy = DEFAULT_BACKUP_POLICY,
): readonly string[] {
  const present = new Set(manifests.map((manifest) => dayKey(new Date(manifest.createdAt))));
  const missing: string[] = [];
  for (let offset = 0; offset < policy.dailyRetentionDays; offset += 1) {
    const day = dayKey(new Date(now.getTime() - offset * 86_400_000));
    if (!present.has(day)) missing.push(day);
  }
  return missing;
}

export function recordRestoreDrill(
  input: RestoreDrillInput,
  policy: BackupPolicy = DEFAULT_BACKUP_POLICY,
): RestoreDrillRecord {
  const durationMinutes =
    (new Date(input.finishedAt).getTime() - new Date(input.startedAt).getTime()) / 60_000;
  if (durationMinutes < 0) {
    throw new RangeError('the restore drill cannot finish before it starts');
  }
  return {
    backupKey: input.backupKey,
    startedAt: new Date(input.startedAt),
    finishedAt: new Date(input.finishedAt),
    durationMinutes: Math.round(durationMinutes * 10) / 10,
    checks: [...input.checks],
    withinRto: durationMinutes <= policy.rtoMinutes,
    passed: REQUIRED_RESTORE_CHECKS.every((check) => input.checks.includes(check)),
  };
}

function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}
