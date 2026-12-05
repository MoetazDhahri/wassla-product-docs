import { createDatabasePool } from './client.js';
import { DEMO_SEED, seedDemoData } from './seed.js';
import { migrationDatabaseUrl } from './urls.js';

async function main(): Promise<void> {
  const pool = createDatabasePool(migrationDatabaseUrl(), {
    applicationName: 'wassla-seed',
  });
  try {
    await seedDemoData(pool);
    console.log(`[seed] ${DEMO_SEED} applied`);
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
