import { loadEnv } from '@wassla/config';
import { randomUUID } from 'node:crypto';
import { MemoryOtpSender, OtpService, PgAuthDatabase, SessionsService } from '@wassla/auth';
import { KYC_LEVEL_CONFIG, KycService, PgKycDatabase, checkLimits } from '@wassla/kyc';
import { LinkService } from '@wassla/links';
import { PgProfileDatabase, ProfileService } from '@wassla/profile';
import { createErrorTracker, createLogger, createTracing } from '@wassla/observability';
import { createDatabasePool } from './db/client.js';
import { createApiServer } from './http/server.js';
import { createAssistantFromEnv } from './assistant/assistant-service.js';
import { PgLinkRepository } from './links/link-repository.js';
import { CrowdfundingService } from './money/crowdfunding/crowdfunding-service.js';
import { LedgerRepository } from './money/ledger/ledger-repository.js';
import { OrderService } from './money/orders/order-service.js';
import { TimerService, TimerStore } from './money/orders/timers.js';
import { Clock } from './money/platform/clock.js';
import { SandboxPartnerAdapter } from './money/platform/partner-adapter.js';
import { SandboxRiskAssessor } from './money/platform/risk.js';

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

const pool = createDatabasePool(env.DATABASE_URL, {
  applicationName: 'wassla-api',
});
const clock = new Clock(env.SIMULATION_MODE ? 'ACCELERATED' : 'REAL');
const kyc = new KycService(new PgKycDatabase(pool));
const ledger = new LedgerRepository(pool);
const adapter = new SandboxPartnerAdapter();
const timerStore = new TimerStore(pool);
const orders = new OrderService(
  pool,
  ledger,
  clock,
  adapter,
  timerStore,
  new SandboxRiskAssessor(),
  {
    check: async ({ sellerId, amountMinor, currency }) => {
      const limits = await kyc.getLimits(sellerId);
      const verdict = checkLimits({
        level: limits.level,
        amountMinor,
        usedThisMonthMinor: limits.usedThisMonthMinor,
        currency,
      });
      return { allowed: verdict.allowed, reasonCode: verdict.reasonCode };
    },
  },
);
const timers = new TimerService(pool, clock, timerStore, orders);
const crowdfunding = new CrowdfundingService(pool, ledger, clock);
const authDatabase = new PgAuthDatabase(pool);
const sessions = new SessionsService(authDatabase, {
  jwtSecret: env.JWT_SIGNING_KEY,
});
const otp = new OtpService(authDatabase, {
  pepper: env.OTP_HASH_PEPPER,
  sender: new MemoryOtpSender(),
  // Local demo only: any seeded or new phone can sign in with 246810.
  ...(env.ENVIRONMENT === 'local' ? { codeGenerator: () => '246810' } : {}),
});

const profile = new ProfileService(new PgProfileDatabase(pool));
const links = new LinkService({
  repository: new PgLinkRepository(pool),
  now: () => new Date(),
  // Sandbox share host; a real deployment sets its own public domain.
  publicBaseUrl: 'https://wassla.example/p',
  idFactory: () => randomUUID(),
  pricingVersion: '2026-01',
});

const assistant = createAssistantFromEnv();
if (assistant === undefined) {
  logger.warn('assistant.disabled', { reason: 'GLM_API_KEY is not set' });
}

const server = createApiServer({
  environment: env.ENVIRONMENT,
  simulation: env.SIMULATION_MODE,
  clockMode: env.SIMULATION_MODE ? 'ACCELERATED' : 'REAL',
  version: '0.1.0',
  logger,
  tracing,
  errorTracker,
  auth: {
    sessions,
    otp,
    seller: async (userId) => {
      const result = await pool.query(
        `SELECT id, display_name, language, kyc_level
         FROM auth.users
         WHERE id = $1`,
        [userId],
      );
      const row = result.rows[0] as
        | {
            id: string;
            display_name: string;
            language: 'ar-TN' | 'fr' | 'en';
            kyc_level: 'L0' | 'L1' | 'L2' | 'L3';
          }
        | undefined;
      if (!row) throw new Error('The signed-in seller no longer exists.');
      return row;
    },
  },
  profile: { service: profile },
  limits: { service: kyc },
  money: { orders, crowdfunding, timers },
  ...(assistant ? { assistant: { service: assistant } } : {}),
  links: {
    service: links,
    // CP-1: the seller's level and per-order limit at the moment of the call.
    eligibility: async (sellerId) => {
      const [status, account] = await Promise.all([
        kyc.getStatus(sellerId),
        kyc.getSellerStatus(sellerId),
      ]);
      return {
        level: status.level,
        perOrderLimitMinor: KYC_LEVEL_CONFIG[status.level].perOrderMinor,
        suspended: account !== 'active',
      };
    },
  },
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
  await pool.end();
  await errorTracker.flush?.();
  await tracing.shutdown();
  logger.info('api.stopped');
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void shutdown(signal).finally(() => process.exit(0));
  });
}
