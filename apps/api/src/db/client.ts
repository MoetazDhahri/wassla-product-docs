import { Pool, type PoolClient, type PoolConfig } from 'pg';

export interface DatabasePoolOptions {
  max?: number;
  applicationName?: string;
}

export function createDatabasePool(databaseUrl: string, options: DatabasePoolOptions = {}): Pool {
  if (!databaseUrl) throw new Error('A database URL is required');

  const config: PoolConfig = {
    connectionString: databaseUrl,
    max: options.max ?? 10,
    application_name: options.applicationName ?? 'wassla-api',
  };

  return new Pool(config);
}

export async function withTransaction<T>(
  pool: Pool,
  work: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
