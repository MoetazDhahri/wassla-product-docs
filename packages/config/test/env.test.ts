import { describe, expect, it } from 'vitest';
import { EnvironmentConfigurationError, assertStartupAllowed, loadEnv } from '../src/index.js';

const baseEnv = {
  ENVIRONMENT: 'local',
  DATABASE_URL: 'postgres://wassla:wassla@localhost:5432/wassla',
  REDIS_URL: 'redis://localhost:6379',
  JWT_SIGNING_KEY: 'test-only-signing-key-0123456789abcdef',
  OTP_HASH_PEPPER: 'test-only-otp-pepper-0123456789abcdef',
  OTP_PROVIDER_API_KEY: 'test-only-otp-provider-key',
  DOCUMENT_STORAGE_ENDPOINT: 'http://localhost:9000',
  DOCUMENT_STORAGE_BUCKET: 'wassla-documents',
  DOCUMENT_STORAGE_ACCESS_KEY: 'local-development-only-storage-key',
  DOCUMENT_STORAGE_SECRET_KEY: 'local-development-only-storage-secret',
} satisfies NodeJS.ProcessEnv;

describe('loadEnv', () => {
  it('loads a complete local environment with defaults', () => {
    const env = loadEnv(baseEnv);

    expect(env.ENVIRONMENT).toBe('local');
    expect(env.API_PORT).toBe(4000);
    expect(env.API_BASE_URL).toBe('http://localhost:4000');
    expect(env.LOG_LEVEL).toBe('info');
    expect(env.SIMULATION_MODE).toBe(true);
  });

  it('coerces the port and simulation flag', () => {
    const env = loadEnv({
      ...baseEnv,
      API_PORT: '5050',
      SIMULATION_MODE: 'false',
    });

    expect(env.API_PORT).toBe(5050);
    expect(env.SIMULATION_MODE).toBe(false);
  });

  it('reports every missing required value with its field name', () => {
    expect(() => loadEnv({ ENVIRONMENT: 'local' })).toThrow(EnvironmentConfigurationError);

    try {
      loadEnv({ ENVIRONMENT: 'local' });
    } catch (error) {
      expect(error).toBeInstanceOf(EnvironmentConfigurationError);
      const issues = (error as EnvironmentConfigurationError).issues.join('\n');
      expect(issues).toContain('DATABASE_URL');
      expect(issues).toContain('JWT_SIGNING_KEY');
      expect(issues).toContain('DOCUMENT_STORAGE_BUCKET');
    }
  });

  it('rejects placeholder secrets', () => {
    expect(() =>
      loadEnv({
        ...baseEnv,
        JWT_SIGNING_KEY: 'replace-me-with-at-least-32-characters',
      }),
    ).toThrow(/placeholder/i);
  });

  it('refuses to start in production while production is disabled', () => {
    expect(() => assertStartupAllowed('production')).toThrow(/production is disabled/i);
    expect(() => loadEnv({ ...baseEnv, ENVIRONMENT: 'production' })).toThrow(
      /production is disabled/i,
    );
  });
});
