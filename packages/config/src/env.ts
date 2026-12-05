import { z } from 'zod';

/**
 * Environments in which Wassla may run. Production is intentionally listed but
 * disabled: P2-005 requires a start-up check that refuses to boot it until the
 * production cut-over is approved.
 */
export const ENVIRONMENTS = ['local', 'sandbox', 'staging', 'test', 'production'] as const;

export type Environment = (typeof ENVIRONMENTS)[number];

export const PRODUCTION_ENABLED = false;

const placeholderPattern = /(replace[-_ ]?me|change[-_ ]?me|your[-_ ]|placeholder)/i;

const nonEmpty = z.string().trim().min(1, 'must not be empty');

const secret = (name: string, minimum = 16) =>
  nonEmpty
    .min(minimum, `${name} must be at least ${minimum} characters`)
    .refine(
      (value) => !placeholderPattern.test(value),
      `${name} still contains a placeholder value`,
    );

const booleanFromString = z
  .enum(['true', 'false'])
  .default('true')
  .transform((value) => value === 'true');

export const envSchema = z.object({
  ENVIRONMENT: z.enum(ENVIRONMENTS),
  API_PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
  API_BASE_URL: z.url().default('http://localhost:4000'),
  DATABASE_URL: nonEmpty.url().startsWith('postgres'),
  REDIS_URL: nonEmpty.url().startsWith('redis'),
  JWT_SIGNING_KEY: secret('JWT_SIGNING_KEY', 32),
  OTP_HASH_PEPPER: secret('OTP_HASH_PEPPER', 32),
  OTP_PROVIDER_API_KEY: secret('OTP_PROVIDER_API_KEY', 12),
  DOCUMENT_STORAGE_ENDPOINT: z.url(),
  DOCUMENT_STORAGE_BUCKET: nonEmpty,
  DOCUMENT_STORAGE_ACCESS_KEY: nonEmpty,
  DOCUMENT_STORAGE_SECRET_KEY: secret('DOCUMENT_STORAGE_SECRET_KEY', 16),
  DOCUMENT_STORAGE_REGION: nonEmpty.default('auto'),
  DOCUMENT_STORAGE_FORCE_PATH_STYLE: booleanFromString,
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  SIMULATION_MODE: booleanFromString,
  OTEL_EXPORTER_OTLP_ENDPOINT: z.url().optional(),
  SENTRY_DSN: z.url().optional(),
});

export type AppEnv = z.infer<typeof envSchema>;

export class EnvironmentConfigurationError extends Error {
  readonly issues: string[];

  constructor(issues: string[]) {
    super(`Invalid environment configuration:\n- ${issues.join('\n- ')}`);
    this.name = 'EnvironmentConfigurationError';
    this.issues = issues;
  }
}

/**
 * Refuses production mode while production is disabled. This is deliberately a
 * code change, not an environment flag: turning production on needs review.
 */
export function assertStartupAllowed(environment: Environment): void {
  if (environment === 'production' && !PRODUCTION_ENABLED) {
    throw new Error('Production is disabled in this release. Use local, sandbox, staging or test.');
  }
}

/**
 * Validates the full runtime environment. Pass a plain object in tests instead
 * of mutating process.env.
 */
export function loadEnv(
  source: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env,
): AppEnv {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    throw new EnvironmentConfigurationError(
      parsed.error.issues.map((issue) => {
        const path = issue.path.join('.') || 'environment';
        return `${path}: ${issue.message}`;
      }),
    );
  }

  assertStartupAllowed(parsed.data.ENVIRONMENT);
  return parsed.data;
}
