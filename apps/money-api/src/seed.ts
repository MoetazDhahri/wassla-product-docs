import type { OrderService } from './orders/order-service.js';

/**
 * Demo seed (P1-037). One command or one startup creates the Hamdi persona and
 * the €80 olive-oil order from the worked example. No real personal data.
 */
export function seedDemo(orders: OrderService): void {
  if (orders.listOrders().length > 0) return;
  const order = orders.createOrder({
    sellerId: 'seller-hamdi',
    itemTitle: 'Olive oil 5L — Hamdi, Kef',
    unitPriceMinor: 7000,
    quantity: 1,
    shippingMinor: 1000,
  });
  console.log(
    `Seeded order ${order.id} (${order.publicRef}): €${(order.totalMinor / 100).toFixed(2)} olive oil`,
  );
}
