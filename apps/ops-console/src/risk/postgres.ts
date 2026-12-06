import type { Pool, PoolClient } from 'pg';

export interface OpsRiskQueryable {
  query(text: string, values?: readonly unknown[]): Promise<{ rows: unknown[] }>;
}

export interface OpsRiskTransaction extends OpsRiskQueryable {
  readonly raw?: PoolClient;
}

export interface OpsRiskDatabase extends OpsRiskQueryable {
  transaction<T>(work: (tx: OpsRiskTransaction) => Promise<T>): Promise<T>;
}

function valuesOf(values?: readonly unknown[]): unknown[] | undefined {
  return values ? [...values] : undefined;
}

export class PgOpsRiskDatabase implements OpsRiskDatabase {
  constructor(private readonly pool: Pool) {}

  query(text: string, values?: readonly unknown[]): Promise<{ rows: unknown[] }> {
    return this.pool.query(text, valuesOf(values));
  }

  async transaction<T>(work: (tx: OpsRiskTransaction) => Promise<T>): Promise<T> {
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
