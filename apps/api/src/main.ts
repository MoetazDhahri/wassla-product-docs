import { loadEnv } from '@wassla/config';

/**
 * API entrypoint placeholder for P2-001.
 *
 * The real HTTP server (NestJS, logging, OpenAPI validation, migrations and
 * queues) arrives with P2-006, P2-007 and P2-030. This entrypoint already
 * refuses to start with a missing secret or in production while production is
 * disabled (P2-005).
 */
const env = loadEnv();

console.log(
  `Wassla API stub ready. environment=${env.ENVIRONMENT} simulation=${String(env.SIMULATION_MODE)} port=${String(env.API_PORT)}`,
);
