import type { Pool } from 'pg';

export interface StorageQueryable {
  query(text: string, values?: readonly unknown[]): Promise<{ rows: unknown[] }>;
}

export interface StorageDatabase extends StorageQueryable {
  transaction<T>(work: (tx: StorageQueryable) => Promise<T>): Promise<T>;
}

function pgValues(values?: readonly unknown[]): unknown[] | undefined {
  return values ? [...values] : undefined;
}

export class PgStorageDatabase implements StorageDatabase {
  constructor(private readonly pool: Pool) {}

  query(text: string, values?: readonly unknown[]): Promise<{ rows: unknown[] }> {
    return this.pool.query(text, pgValues(values));
  }

  async transaction<T>(work: (tx: StorageQueryable) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await work({
        query: (text, values) => client.query(text, pgValues(values)),
      });
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}
