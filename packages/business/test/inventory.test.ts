import test from 'node:test';
import assert from 'node:assert/strict';

import { InventoryService } from '../src/inventory.ts';

const now = new Date('2026-03-15T12:00:00Z');

test('released orders reduce stock and duplicate order IDs do not double-count', () => {
  const inventory = new InventoryService({ now: () => now });
  const product = inventory.createProduct({
    sellerId: 's1',
    name: 'Olive oil',
    unit: 'litre',
    priceMinor: 7000,
    currency: 'EUR',
    stock: 10,
    lowStockThreshold: 4,
  });
  const first = inventory.applyOrderSale({
    sellerId: 's1',
    productId: product.id,
    quantity: 2,
    orderId: 'o1',
    at: now,
  });
  const second = inventory.applyOrderSale({
    sellerId: 's1',
    productId: product.id,
    quantity: 2,
    orderId: 'o1',
    at: now,
  });
  assert.equal(first.id, second.id);
  assert.equal(inventory.listProducts('s1')[0]?.stock, 8);
  assert.equal(inventory.stockValue('s1'), 0);
});

test('stock below zero creates a warning movement', () => {
  const inventory = new InventoryService({ now: () => now });
  const product = inventory.createProduct({
    sellerId: 's1',
    name: 'Soap',
    unit: 'piece',
    priceMinor: 500,
    currency: 'TND',
    stock: 1,
    lowStockThreshold: 2,
  });
  const movement = inventory.applyOrderSale({
    sellerId: 's1',
    productId: product.id,
    quantity: 3,
    orderId: 'o2',
    at: now,
  });
  assert.match(movement.warning ?? '', /below zero/);
});

test('customer ledger reports balance, overdue and aging', () => {
  const inventory = new InventoryService({ now: () => now });
  const customer = inventory.createCustomer({ sellerId: 's1', name: 'Ali' });
  const old = inventory.addCreditSale({
    sellerId: 's1',
    customerId: customer.id,
    amountMinor: 50_000,
    currency: 'TND',
    issuedAt: new Date('2026-01-01T10:00:00Z'),
    dueAt: new Date('2026-01-31T10:00:00Z'),
  });
  inventory.addCreditSale({
    sellerId: 's1',
    customerId: customer.id,
    amountMinor: 20_000,
    currency: 'TND',
    issuedAt: new Date('2026-03-01T10:00:00Z'),
    dueAt: new Date('2026-03-30T10:00:00Z'),
  });
  inventory.recordPayment({
    sellerId: 's1',
    creditItemId: old.id,
    amountMinor: 10_000,
  });
  const ledger = inventory.customerLedger('s1', customer.id, now);
  assert.equal(ledger.balanceMinor, 60_000);
  assert.equal(ledger.overdueMinor, 40_000);
  assert.equal(ledger.aging.current, 20_000);
  assert.equal(ledger.aging.days31to60, 40_000);
  assert.equal(inventory.customersWithOverdue('s1', now).length, 1);
});

test('stock planning uses recent sales', () => {
  const inventory = new InventoryService({ now: () => now });
  const product = inventory.createProduct({
    sellerId: 's1',
    name: 'Dates',
    unit: 'kg',
    priceMinor: 3000,
    currency: 'TND',
    stock: 2,
    lowStockThreshold: 3,
  });
  inventory.applyOrderSale({
    sellerId: 's1',
    productId: product.id,
    quantity: 4,
    orderId: 'o3',
    at: new Date('2026-03-10T10:00:00Z'),
  });
  const plan = inventory.stockPlan('s1', 4);
  assert.equal(plan[0]?.averageWeeklySales, 1);
  assert.equal(plan[0]?.suggestedOrder, 4);
});
