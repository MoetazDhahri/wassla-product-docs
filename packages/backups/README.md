# @wassla/backups

Backup retention and restore-drill policy. **Owner:** P2 Trust & Platform
(`P2-029`).

- Daily PostgreSQL backups are kept 30 days.
- The newest backup must be under 26 hours old.
- A backup is accepted only when it is non-empty, encrypted, private and has a
  SHA-256 checksum.
- A restore drill runs at least every 90 days and records its duration, checks
  and whether it stayed inside the 240-minute RTO.
- Required restore checks: `schema`, `seed`, `reconciliation`.

```ts
import {
  backupObjectKey,
  missingBackupDays,
  recordRestoreDrill,
} from "@wassla/backups";

const key = backupObjectKey(new Date()); // postgres/2026/12/05/wassla.dump
const missing = missingBackupDays(manifests, new Date());
const drill = recordRestoreDrill({
  backupKey: key,
  startedAt,
  finishedAt,
  checks: ["schema", "seed", "reconciliation"],
});
```

The actual backup and restore commands are in `infra/backup/README.md`.
