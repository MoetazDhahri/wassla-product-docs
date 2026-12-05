import type { Pool, PoolClient } from 'pg';

export interface OpsSellerQueryable {
  query(text: string, values?: readonly unknown[]): Promise<{ rows: unknown[] }>;
}

export interface OpsSellerTransaction extends OpsSellerQueryable {
  readonly raw?: PoolClient;
}

export interface OpsSellerDatabase extends OpsSellerQueryable {
  transaction<T>(work: (tx: OpsSellerTransaction) => Promise<T>): Promise<T>;
}

function valuesOf(values?: readonly unknown[]): unknown[] | undefined {
  return values ? [...values] : undefined;
}

export class PgOpsSellerDatabase implements OpsSellerDatabase {
  constructor(private readonly pool: Pool) {}

  query(text: string, values?: readonly unknown[]): Promise<{ rows: unknown[] }> {
    return this.pool.query(text, valuesOf(values));
  }

  async transaction<T>(work: (tx: OpsSellerTransaction) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await work({
        query: (text, values) => client.query(text, valuesOf(values)),
        raw: client,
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
