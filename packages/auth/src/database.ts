import type { Pool } from 'pg';

export interface AuthQueryable {
  query(text: string, values?: readonly unknown[]): Promise<{ rows: unknown[] }>;
}

export interface AuthDatabase extends AuthQueryable {
  transaction<T>(work: (tx: AuthQueryable) => Promise<T>): Promise<T>;
}

function pgValues(values?: readonly unknown[]): unknown[] | undefined {
  return values ? [...values] : undefined;
}

/** PostgreSQL adapter; one transaction per sign-up/verify operation. */
export class PgAuthDatabase implements AuthDatabase {
  constructor(private readonly pool: Pool) {}

  query(text: string, values?: readonly unknown[]): Promise<{ rows: unknown[] }> {
    return this.pool.query(text, pgValues(values));
  }

  async transaction<T>(work: (tx: AuthQueryable) => Promise<T>): Promise<T> {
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
