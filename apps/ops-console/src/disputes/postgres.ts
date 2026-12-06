import type { Pool, PoolClient } from 'pg';

export interface OpsDisputeQueryable {
  query(text: string, values?: readonly unknown[]): Promise<{ rows: unknown[] }>;
}

export interface OpsDisputeTransaction extends OpsDisputeQueryable {
  /** The provider client, passed to the P1 order action inside the same transaction. */
  readonly raw?: PoolClient;
}

export interface OpsDisputeDatabase extends OpsDisputeQueryable {
  transaction<T>(work: (tx: OpsDisputeTransaction) => Promise<T>): Promise<T>;
}

function valuesOf(values?: readonly unknown[]): unknown[] | undefined {
  return values ? [...values] : undefined;
}

export class PgOpsDisputeDatabase implements OpsDisputeDatabase {
  constructor(private readonly pool: Pool) {}

  query(text: string, values?: readonly unknown[]): Promise<{ rows: unknown[] }> {
    return this.pool.query(text, valuesOf(values));
  }

  async transaction<T>(work: (tx: OpsDisputeTransaction) => Promise<T>): Promise<T> {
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
