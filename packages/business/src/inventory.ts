import { randomUUID } from 'node:crypto';

import type {
  AgingBucket,
  CreditItem,
  Currency,
  Customer,
  CustomerLedger,
  Product,
  StockMovement,
  StockReason,
} from './types.ts';

export class InventoryError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'InventoryError';
    this.code = code;
  }
}

function assertPositive(amount: number, label: string): void {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new InventoryError('amount', `${label} must be a positive integer`);
  }
}

export class InventoryService {
  private readonly products = new Map<string, Product>();
  private readonly movements = new Map<string, StockMovement>();
  private readonly customers = new Map<string, Customer>();
  private readonly creditItems = new Map<string, CreditItem>();
  private readonly now: () => Date;

  constructor(options: { now?: () => Date } = {}) {
    this.now = options.now ?? (() => new Date());
  }

  createProduct(input: {
    sellerId: string;
    name: string;
    unit: Product['unit'];
    priceMinor: number;
    currency: Currency;
    stock: number;
    lowStockThreshold: number;
    lastCostMinor?: number;
  }): Product {
    assertPositive(input.priceMinor, 'price');
    const product: Product = {
      id: randomUUID(),
      sellerId: input.sellerId,
      name: input.name,
      unit: input.unit,
      priceMinor: input.priceMinor,
      currency: input.currency,
      stock: input.stock,
      lowStockThreshold: input.lowStockThreshold,
    };
    if (input.lastCostMinor !== undefined) product.lastCostMinor = input.lastCostMinor;
    this.products.set(product.id, product);
    return structuredClone(product);
  }

  adjustStock(input: {
    sellerId: string;
    productId: string;
    quantity: number;
    reason: StockReason;
    note: string;
    at?: Date;
  }): StockMovement {
    if (!Number.isInteger(input.quantity) || input.quantity === 0) {
      throw new InventoryError('quantity', 'quantity must be a non-zero integer');
    }
    if (input.quantity < 0) {
      throw new InventoryError('direction', 'use a positive quantity with a decreasing reason');
    }
    return this.recordMovement({
      sellerId: input.sellerId,
      productId: input.productId,
      quantity: input.quantity,
      reason: input.reason,
      source: 'manual',
      at: input.at ?? this.now(),
      note: input.note,
    });
  }

  applyOrderSale(input: {
    sellerId: string;
    productId: string;
    quantity: number;
    orderId: string;
    at: Date;
  }): StockMovement {
    const existing = [...this.movements.values()].find(
      (movement) =>
        movement.sellerId === input.sellerId && movement.note === `order:${input.orderId}`,
    );
    if (existing) return structuredClone(existing);
    return this.recordMovement({
      sellerId: input.sellerId,
      productId: input.productId,
      quantity: input.quantity,
      reason: 'sale',
      source: 'order',
      at: input.at,
      note: `order:${input.orderId}`,
    });
  }

  listProducts(sellerId: string): readonly Product[] {
    return [...this.products.values()]
      .filter((product) => product.sellerId === sellerId)
      .map((product) => structuredClone(product));
  }

  listMovements(sellerId: string, productId?: string): readonly StockMovement[] {
    return [...this.movements.values()]
      .filter(
        (movement) =>
          movement.sellerId === sellerId &&
          (productId === undefined || movement.productId === productId),
      )
      .sort((left, right) => left.at.getTime() - right.at.getTime())
      .map((movement) => structuredClone(movement));
  }

  stockValue(sellerId: string): number {
    return this.listProducts(sellerId).reduce(
      (sum, product) => sum + (product.lastCostMinor ?? 0) * product.stock,
      0,
    );
  }

  createCustomer(input: { sellerId: string; name: string; phone?: string }): Customer {
    const customer: Customer = {
      id: randomUUID(),
      sellerId: input.sellerId,
      name: input.name,
    };
    if (input.phone) customer.phone = input.phone;
    this.customers.set(customer.id, customer);
    return structuredClone(customer);
  }

  addCreditSale(input: {
    sellerId: string;
    customerId: string;
    amountMinor: number;
    currency: Currency;
    issuedAt: Date;
    dueAt: Date;
  }): CreditItem {
    assertPositive(input.amountMinor, 'amount');
    this.requireCustomer(input.customerId, input.sellerId);
    if (input.dueAt.getTime() < input.issuedAt.getTime()) {
      throw new InventoryError('due_date', 'due date cannot precede issue date');
    }
    const item: CreditItem = {
      id: randomUUID(),
      sellerId: input.sellerId,
      customerId: input.customerId,
      amountMinor: input.amountMinor,
      currency: input.currency,
      issuedAt: new Date(input.issuedAt),
      dueAt: new Date(input.dueAt),
      paidMinor: 0,
    };
    this.creditItems.set(item.id, item);
    return structuredClone(item);
  }

  recordPayment(input: {
    sellerId: string;
    creditItemId: string;
    amountMinor: number;
  }): CreditItem {
    assertPositive(input.amountMinor, 'amount');
    const item = this.creditItems.get(input.creditItemId);
    if (!item || item.sellerId !== input.sellerId) {
      throw new InventoryError('not_found', 'credit item not found');
    }
    item.paidMinor = Math.min(item.amountMinor, item.paidMinor + input.amountMinor);
    return structuredClone(item);
  }

  customerLedger(sellerId: string, customerId: string, at = this.now()): CustomerLedger {
    const customer = this.requireCustomer(customerId, sellerId);
    const items = [...this.creditItems.values()]
      .filter((item) => item.sellerId === sellerId && item.customerId === customerId)
      .sort((left, right) => left.dueAt.getTime() - right.dueAt.getTime());
    const aging: AgingBucket = { current: 0, days1to30: 0, days31to60: 0, over60: 0 };
    let balanceMinor = 0;
    let overdueMinor = 0;
    for (const item of items) {
      const outstanding = item.amountMinor - item.paidMinor;
      if (outstanding <= 0) continue;
      balanceMinor += outstanding;
      const days = Math.floor((at.getTime() - item.dueAt.getTime()) / 86_400_000);
      if (days <= 0) aging.current += outstanding;
      else if (days <= 30) aging.days1to30 += outstanding;
      else if (days <= 60) aging.days31to60 += outstanding;
      else aging.over60 += outstanding;
      if (days > 0) overdueMinor += outstanding;
    }
    return {
      customer: structuredClone(customer),
      balanceMinor,
      overdueMinor,
      aging,
      items: items.map((item) => structuredClone(item)),
    };
  }

  customersWithOverdue(sellerId: string, at = this.now()): readonly CustomerLedger[] {
    return [...this.customers.values()]
      .filter((customer) => customer.sellerId === sellerId)
      .map((customer) => this.customerLedger(sellerId, customer.id, at))
      .filter((ledger) => ledger.overdueMinor > 0);
  }

  stockPlan(
    sellerId: string,
    weeks = 4,
  ): readonly {
    productId: string;
    product: string;
    averageWeeklySales: number;
    stock: number;
    suggestedOrder: number;
  }[] {
    const since = new Date(this.now().getTime() - weeks * 7 * 86_400_000);
    return this.listProducts(sellerId)
      .map((product) => {
        const sold = [...this.movements.values()]
          .filter(
            (movement) =>
              movement.sellerId === sellerId &&
              movement.productId === product.id &&
              movement.reason === 'sale' &&
              movement.at.getTime() >= since.getTime(),
          )
          .reduce((sum, movement) => sum + Math.abs(movement.quantity), 0);
        const averageWeeklySales = sold / weeks;
        const suggestedOrder = Math.max(0, Math.ceil(averageWeeklySales * 2 - product.stock));
        return {
          productId: product.id,
          product: product.name,
          averageWeeklySales: Math.round(averageWeeklySales * 100) / 100,
          stock: product.stock,
          suggestedOrder,
        };
      })
      .sort((left, right) => right.suggestedOrder - left.suggestedOrder);
  }

  private recordMovement(input: {
    sellerId: string;
    productId: string;
    quantity: number;
    reason: StockReason;
    source: 'manual' | 'order' | 'system';
    at: Date;
    note?: string;
  }): StockMovement {
    const product = this.products.get(input.productId);
    if (!product || product.sellerId !== input.sellerId) {
      throw new InventoryError('not_found', 'product not found');
    }
    const decreasing = ['sale', 'loss', 'production'].includes(input.reason);
    const signed = decreasing ? -input.quantity : input.quantity;
    const nextStock = product.stock + signed;
    const warning =
      nextStock < 0 ? 'Stock is below zero; check your stock and add a correction.' : undefined;
    product.stock = nextStock;
    const movement: StockMovement = {
      id: randomUUID(),
      sellerId: input.sellerId,
      productId: input.productId,
      quantity: signed,
      reason: input.reason,
      source: input.source,
      at: new Date(input.at),
    };
    if (input.note) movement.note = input.note;
    if (warning) movement.warning = warning;
    this.movements.set(movement.id, movement);
    return structuredClone(movement);
  }

  private requireCustomer(customerId: string, sellerId: string): Customer {
    const customer = this.customers.get(customerId);
    if (!customer || customer.sellerId !== sellerId) {
      throw new InventoryError('not_found', 'customer not found');
    }
    return customer;
  }
}
