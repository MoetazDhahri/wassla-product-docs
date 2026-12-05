import { runMigrations } from './migrations.js';
import { migrationDatabaseUrl } from './urls.js';

async function main(): Promise<void> {
  const report = await runMigrations({ databaseUrl: migrationDatabaseUrl() });
  for (const { module, applied } of report) {
    console.log(`[migrate] ${module}: ${applied} migration(s) applied`);
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
