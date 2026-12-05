import { existsSync, rmSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { CardService } from '../cards/card-service.js';
import { openDatabase } from '../db/database.js';
import { LedgerRepository } from '../ledger/ledger-repository.js';
import { OrderService } from '../orders/order-service.js';
import { TimerStore } from '../orders/timers.js';
import { Clock } from '../platform/clock.js';
import { SandboxPartnerAdapter } from '../platform/partner-adapter.js';
import { StepUpService } from '../platform/step-up.js';
import { seedDemoState } from '../seed.js';
import { WalletService } from '../wallet/wallet-service.js';

/**
 * P1-060: reset the sandbox database and stage the demo state. The ledger is
 * insert-only, so a reset means deleting the local SQLite file, never UPDATE or
 * DELETE on ledger rows.
 */
export function resetDemo(databasePath: string): void {
  if (databasePath !== ':memory:') {
    for (const suffix of ['', '-wal', '-shm']) {
      const file = `${databasePath}${suffix}`;
      if (existsSync(file)) rmSync(file, { force: true });
    }
  }

  const db = openDatabase(databasePath);
  const clock = new Clock('ACCELERATED');
  const ledger = new LedgerRepository(db);
  const orders = new OrderService(
    db,
    ledger,
    clock,
    new SandboxPartnerAdapter(),
    new TimerStore(db),
  );
  const wallet = new WalletService(db, ledger, clock, orders);
  const stepUp = new StepUpService(db, clock);
  const cards = new CardService(db, ledger, clock, stepUp);
  const result = seedDemoState({ orders, wallet, cards });
  db.close();

  console.log('Demo reset complete.');
  console.log(
    `Seller: ${result.sellerId} · card: ${result.cardId} · available: ${result.availableMinor} cents`,
  );
  console.log(
    `Orders: ${result.orders.map((order) => `${order.state} (${order.id})`).join(', ')}`,
  );
  console.log(
    'Staged order: advance 5 accelerated minutes (POST /v1/sandbox/advance {"minutes":5}) to auto-release it.',
  );
}

const invoked =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (invoked) {
  resetDemo(process.env['DATABASE_PATH'] ?? 'wassla-money.db');
}
