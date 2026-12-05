import { loadEnv } from '@wassla/config';
import { createErrorTracker, createLogger, createTracing } from '@wassla/observability';
import { createApiServer } from './http/server.js';

const env = loadEnv();
const logger = createLogger({
  service: 'wassla-api',
  environment: env.ENVIRONMENT,
  level: env.LOG_LEVEL,
});
const tracing = createTracing({
  serviceName: 'wassla-api',
  environment: env.ENVIRONMENT,
  ...(env.OTEL_EXPORTER_OTLP_ENDPOINT ? { otlpEndpoint: env.OTEL_EXPORTER_OTLP_ENDPOINT } : {}),
});
const errorTracker = createErrorTracker({
  environment: env.ENVIRONMENT,
  ...(env.SENTRY_DSN ? { dsn: env.SENTRY_DSN } : {}),
});

const server = createApiServer({
  environment: env.ENVIRONMENT,
  simulation: env.SIMULATION_MODE,
  clockMode: env.SIMULATION_MODE ? 'ACCELERATED' : 'REAL',
  version: '0.1.0',
  logger,
  tracing,
  errorTracker,
});

server.listen(env.API_PORT, '0.0.0.0', () => {
  logger.info('api.started', {
    port: env.API_PORT,
    simulation: env.SIMULATION_MODE,
  });
});

async function shutdown(signal: string): Promise<void> {
  logger.info('api.stopping', { signal });
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await errorTracker.flush?.();
  await tracing.shutdown();
  logger.info('api.stopped');
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void shutdown(signal).finally(() => process.exit(0));
  });
}
