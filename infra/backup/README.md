# PostgreSQL backups

Daily logical backups, encrypted before they leave the runner and kept 30 days
in private object storage (`BR-SEC-07`, `BR-INF-05`).

## Create a backup

```bash
set -euo pipefail
stamp=$(date -u +%Y-%m-%d)
file="wassla-${stamp}.dump"
pg_dump --format=custom --no-owner --no-privileges \
  --dbname="$MIGRATION_DATABASE_URL" > "/tmp/${file}"
sha256sum "/tmp/${file}" > "/tmp/${file}.sha256"
openssl enc -aes-256-cbc -pbkdf2 -salt \
  -pass env:BACKUP_ENCRYPTION_KEY \
  -in "/tmp/${file}" -out "/tmp/${file}.enc"
aws s3 cp "/tmp/${file}.enc" \
  "s3://${BACKUP_BUCKET}/postgres/${stamp}/wassla.dump.enc" \
  --sse AES256
```

The bucket is private. Only the worker role can write; only the restore role
can read. The encryption key lives in the secret manager, never in the bucket.

## Restore drill

Run before pilot and then quarterly. Record the start and finish time, the
backup key and these checks: `schema`, `seed`, `reconciliation`.

```bash
createdb -h localhost -U postgres wassla_restore
aws s3 cp "s3://${BACKUP_BUCKET}/postgres/${stamp}/wassla.dump.enc" /tmp/restore.enc
openssl enc -d -aes-256-cbc -pbkdf2 -pass env:BACKUP_ENCRYPTION_KEY \
  -in /tmp/restore.enc -out /tmp/restore.dump
pg_restore --clean --if-exists --no-owner --no-privileges \
  --dbname=postgresql://localhost/wassla_restore /tmp/restore.dump
psql postgresql://localhost/wassla_restore -c 'select count(*) from auth.users;'
```

Then point a local API at the restored database, run the seed and the ledger
integrity/reconciliation checks, and store the drill result. The 30-day
retention and readiness rules are enforced by `@wassla/backups`.
