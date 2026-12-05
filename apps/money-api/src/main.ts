import { openDatabase } from './db/database.js';
import { createAppServer } from './http/server.js';
import { CardService } from './cards/card-service.js';
import { LedgerRepository } from './ledger/ledger-repository.js';
import { LinkedAccountService } from './linked-accounts/linked-account-service.js';
import { QrPaymentService } from './qr/qr-payment-service.js';
import { ReconciliationService } from './ledger/reconciliation-service.js';
import { MetricsService } from './metrics/metrics-service.js';
import { OrderService } from './orders/order-service.js';
import { TimerService, TimerStore } from './orders/timers.js';
import { PassportService } from './passport/passport-service.js';
import { seedDemo } from './seed.js';
import { Clock, type ClockMode } from './platform/clock.js';
import { IdempotencyStore } from './platform/idempotency.js';
import { SandboxLimitService } from './platform/limits.js';
import { SandboxPartnerAdapter } from './platform/partner-adapter.js';
import { SandboxRiskAssessor } from './platform/risk.js';
import { StepUpService } from './platform/step-up.js';
import { WalletService } from './wallet/wallet-service.js';

const databasePath = process.env['DATABASE_PATH'] ?? 'wassla-money.db';
const port = Number(process.env['PORT'] ?? 4000);
const environment = process.env['ENVIRONMENT'] ?? 'local';
const clockMode: ClockMode =
  process.env['CLOCK_MODE'] === 'REAL' ? 'REAL' : 'ACCELERATED';

const db = openDatabase(databasePath);
const clock = new Clock(clockMode);
const ledger = new LedgerRepository(db);
const reconciliation = new ReconciliationService(db, ledger, clock);
const metrics = new MetricsService(db, ledger, reconciliation, clock);
const adapter = new SandboxPartnerAdapter();
const timerStore = new TimerStore(db);
const stepUp = new StepUpService(db, clock);
const limits = new SandboxLimitService(db, clock);
const risk = new SandboxRiskAssessor(db);
const orders = new OrderService(
  db,
  ledger,
  clock,
  adapter,
  timerStore,
  stepUp,
  limits,
  risk,
);
const timers = new TimerService(db, clock, timerStore, orders);
const wallet = new WalletService(db, ledger, clock, orders);
const cards = new CardService(db, ledger, clock, stepUp);
const passports = new PassportService(db, clock);
const linkedAccounts = new LinkedAccountService(db, clock);
const qrPayments = new QrPaymentService(db, ledger, clock);
const idempotency = new IdempotencyStore(db);

seedDemo(orders);

const server = createAppServer({
  orders,
  ledger,
  reconciliation,
  metrics,
  timers,
  wallet,
  cards,
  passports,
  linkedAccounts,
  qrPayments,
  adapter,
  stepUp,
  idempotency,
  clock,
  environment,
  simulation: environment !== 'production',
});

server.listen(port, () => {
  console.log(
    `Wassla money API on http://localhost:${port} (env=${environment}, clock=${clockMode}, simulation=true)`,
  );
  console.log(`Database: ${databasePath}`);
  console.log('Try: GET /v1/config, GET /v1/orders, POST /v1/sandbox/advance');
});

function shutdown(): void {
  console.log('Shutting down…');
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
