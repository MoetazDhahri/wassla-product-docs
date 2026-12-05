import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runner, type RunnerOption } from 'node-pg-migrate';

/**
 * Each P2 module owns a schema area and its own forward-only SQL migration
 * folder. The order here is the deployment order; auth comes before kyc because
 * kyc tables reference auth.users.
 */
export const MIGRATION_MODULES = [
  'platform',
  'auth',
  'kyc',
  'risk',
  'money',
  'links',
  'disputes',
  'documents',
  'audit',
  'ops',
  'billing',
] as const;

export type MigrationModule = (typeof MIGRATION_MODULES)[number];

export interface MigrationReport {
  module: MigrationModule | 'grants';
  applied: number;
}

export interface RunMigrationsOptions {
  databaseUrl: string;
  /** Defaults to apps/api/db next to src or dist. */
  databaseRoot?: string;
}

const logger = {
  info: (message: string) => console.log(`[migrate] ${message}`),
  warn: (message: string) => console.warn(`[migrate] ${message}`),
  error: (message: string) => console.error(`[migrate] ${message}`),
};

function databaseRootFromModule(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), '../../db');
}

async function runFolder(
  options: RunMigrationsOptions,
  directory: string,
  migrationsTable: string,
): Promise<number> {
  const runnerOptions: RunnerOption = {
    databaseUrl: options.databaseUrl,
    dir: directory,
    migrationsTable,
    direction: 'up',
    count: Infinity,
    singleTransaction: true,
    checkOrder: true,
    verbose: false,
    logger,
  };

  const applied = await runner(runnerOptions);
  return applied.length;
}

/**
 * Runs every module folder, then the runtime-role grants. Safe to run again:
 * node-pg-migrate records applied files in one table per module.
 */
export async function runMigrations(options: RunMigrationsOptions): Promise<MigrationReport[]> {
  const databaseRoot = options.databaseRoot ?? databaseRootFromModule();
  const report: MigrationReport[] = [];

  for (const module of MIGRATION_MODULES) {
    const applied = await runFolder(
      options,
      join(databaseRoot, 'migrations', module),
      `migrations_${module}`,
    );
    report.push({ module, applied });
  }

  const grantsApplied = await runFolder(options, join(databaseRoot, 'grants'), 'migrations_grants');
  report.push({ module: 'grants', applied: grantsApplied });

  return report;
}
