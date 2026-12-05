import assert from 'node:assert/strict';
import { test } from 'node:test';
import fc from 'fast-check';
import {
  Money,
  capturePosting,
  computeFee,
  computeNet,
  feeSweepPosting,
  payoutPaidPosting,
  payoutRequestPosting,
  refundHeldPosting,
  refundPaidPosting,
  releasePosting,
} from '@wassla/domain';
import { openDatabase } from '../db/database.js';
import { LedgerRepository } from './ledger-repository.js';

type Operation = 'capture' | 'release' | 'refund' | 'payout' | 'sweep';

/**
 * P1-033: for random sequences of holds, releases, refunds, payouts and fee
 * sweeps, every posting stays balanced, no account goes negative and LI-04
 * coverage holds. 1,000 random sequences per run.
 */
test('property: 1,000 random money sequences preserve every ledger invariant', () => {
  fc.assert(
    fc.property(
      fc.array(
        fc.constantFrom<Operation>(
          'capture',
          'release',
          'refund',
          'payout',
          'sweep',
        ),
        { minLength: 1, maxLength: 8 },
      ),
      (operations) => {
        const db = openDatabase(':memory:');
        const ledger = new LedgerRepository(db);
        const seller = 'seller-property';
        const now = new Date('2026-12-05T10:00:00.000Z');
        const held: Array<{ orderId: string; amount: number }> = [];
        let available = 0;
        let feeRevenue = 0;
        let swept = 0;
        let orderNo = 0;
        let payoutNo = 0;
        let sweepNo = 0;

        for (const operation of operations) {
          switch (operation) {
            case 'capture': {
              orderNo += 1;
              const amount = 1000 + ((orderNo * 7919) % 50_000);
              const orderId = `prop-order-${orderNo}`;
              ledger.post(
                capturePosting({
                  orderId,
                  sellerId: seller,
                  amount: Money.of(amount, 'EUR'),
                  effectiveAt: now,
                }),
                now,
              );
              held.push({ orderId, amount });
              break;
            }
            case 'release': {
              const row = held.find((entry) => entry.amount > 0);
              if (row === undefined) break;
              const gross = Money.of(row.amount, 'EUR');
              const fee = computeFee(gross);
              const net = computeNet(gross);
              ledger.post(
                releasePosting({
                  orderId: row.orderId,
                  sellerId: seller,
                  gross,
                  fee,
                  net,
                  effectiveAt: now,
                }),
                now,
              );
              row.amount = 0;
              available += net.minor;
              feeRevenue += fee.minor;
              break;
            }
            case 'refund': {
              const row = held.find((entry) => entry.amount > 0);
              if (row === undefined) break;
              const amount = Money.of(row.amount, 'EUR');
              ledger.post(
                refundHeldPosting({
                  orderId: row.orderId,
                  sellerId: seller,
                  amount,
                  effectiveAt: now,
                }),
                now,
              );
              ledger.post(
                refundPaidPosting({
                  orderId: row.orderId,
                  amount,
                  effectiveAt: now,
                }),
                now,
              );
              row.amount = 0;
              break;
            }
            case 'payout': {
              if (available < 500) break;
              payoutNo += 1;
              const amount = Math.min(
                available,
                500 + ((payoutNo * 104_729) % Math.max(1, available - 499)),
              );
              const payoutId = `prop-payout-${payoutNo}`;
              ledger.post(
                payoutRequestPosting({
                  payoutId,
                  sellerId: seller,
                  amount: Money.of(amount, 'EUR'),
                  effectiveAt: now,
                }),
                now,
              );
              ledger.post(
                payoutPaidPosting({
                  payoutId,
                  sellerId: seller,
                  amount: Money.of(amount, 'EUR'),
                  effectiveAt: now,
                }),
                now,
              );
              available -= amount;
              break;
            }
            case 'sweep': {
              if (feeRevenue <= swept) break;
              sweepNo += 1;
              ledger.post(
                feeSweepPosting({
                  sweepId: `prop-sweep-${sweepNo}`,
                  amount: Money.of(feeRevenue - swept, 'EUR'),
                  effectiveAt: now,
                }),
                now,
              );
              swept = feeRevenue;
              break;
            }
          }

          assert.equal(
            ledger.integrityCheck().ok,
            true,
            `integrity after ${operation}`,
          );
          const coverage = ledger.coverageCheck('EUR');
          assert.equal(
            coverage.ok,
            true,
            `coverage after ${operation}: ${coverage.differenceMinor}`,
          );
        }

        db.close();
      },
    ),
    { numRuns: 1_000 },
  );
});
