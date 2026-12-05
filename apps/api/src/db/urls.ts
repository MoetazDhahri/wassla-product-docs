function requireValue(
  name: string,
  source: NodeJS.ProcessEnv | Record<string, string | undefined>,
): string {
  const value = source[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}

function requirePostgresUrl(
  name: string,
  source: NodeJS.ProcessEnv | Record<string, string | undefined>,
): string {
  const value = requireValue(name, source);
  const parsed = new URL(value);
  if (!parsed.protocol.startsWith('postgres')) {
    throw new Error(`${name} must be a PostgreSQL URL`);
  }
  return value;
}

/** Migrations and seeds run as the schema owner, never as the API role. */
export function migrationDatabaseUrl(
  source: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env,
): string {
  if (source.MIGRATION_DATABASE_URL) {
    return requirePostgresUrl('MIGRATION_DATABASE_URL', source);
  }
  return requirePostgresUrl('DATABASE_URL', source);
}

/** The API runtime must use the non-owner role with DML-only grants. */
export function appDatabaseUrl(
  source: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env,
): string {
  return requirePostgresUrl('DATABASE_URL', source);
}

export function redisUrl(
  source: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env,
): string {
  const value = requireValue('REDIS_URL', source);
  const parsed = new URL(value);
  if (!['redis:', 'rediss:'].includes(parsed.protocol)) {
    throw new Error('REDIS_URL must be a Redis URL');
  }
  return value;
}
