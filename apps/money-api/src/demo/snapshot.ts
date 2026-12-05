import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

export function snapshotDatabase(
  databasePath: string,
  outputDir = 'demo-snapshots',
  at = new Date(),
): string {
  if (databasePath === ':memory:') {
    throw new Error('cannot snapshot an in-memory database');
  }
  if (!existsSync(databasePath)) {
    throw new Error(`database ${databasePath} does not exist`);
  }
  mkdirSync(outputDir, { recursive: true });
  const stamp = at.toISOString().replaceAll(':', '-').replaceAll('.', '-');
  const destination = join(outputDir, `wassla-${stamp}.db`);
  copyFileSync(databasePath, destination);
  return destination;
}

export function restoreDatabase(
  databasePath: string,
  snapshotPath: string,
): void {
  if (databasePath === ':memory:') {
    throw new Error('cannot restore over an in-memory database');
  }
  if (!existsSync(snapshotPath)) {
    throw new Error(`snapshot ${snapshotPath} does not exist`);
  }
  copyFileSync(snapshotPath, databasePath);
}
