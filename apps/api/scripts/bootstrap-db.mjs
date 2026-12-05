import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Client } from 'pg';

const databaseUrl = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error('MIGRATION_DATABASE_URL or DATABASE_URL is required');
}

const sqlPath = fileURLToPath(
  new URL('../../../infra/postgres/init/01-app-role.sql', import.meta.url),
);
const sql = readFileSync(sqlPath, 'utf8');
const client = new Client({
  connectionString: databaseUrl,
  application_name: 'wassla-db-bootstrap',
});

try {
  await client.connect();
  await client.query(sql);
  console.log('[bootstrap] wassla_app role ready');
} finally {
  await client.end();
}
