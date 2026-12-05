import { restoreDatabase, snapshotDatabase } from '../demo/snapshot.js';

const databasePath = process.env['DATABASE_PATH'] ?? 'wassla-money.db';
const command = process.argv[2] ?? 'snapshot';
const argument = process.argv[3];

if (command === 'snapshot') {
  const file = snapshotDatabase(
    databasePath,
    process.env['SNAPSHOT_DIR'] ?? 'demo-snapshots',
  );
  console.log(`Snapshot written to ${file}`);
} else if (command === 'restore') {
  if (argument === undefined) {
    console.error('Usage: demo-snapshot restore <snapshot-file>');
    process.exit(1);
  }
  restoreDatabase(databasePath, argument);
  console.log(`Restored ${argument} over ${databasePath}`);
} else {
  console.error('Usage: demo-snapshot [snapshot|restore <file>]');
  process.exit(1);
}
