import type { CardService } from './cards/card-service.js';
import type { OrderService } from './orders/order-service.js';
import type { WalletService } from './wallet/wallet-service.js';

const SELLER = 'seller-hamdi';
const DEMO_TOTAL_MINOR = 8000;
const PROOF = {
  carrier: 'Aramex',
  trackingNumber: 'TN-DEMO',
  parcelPhotoId: 'demo_parcel_photo',
  receiptPhotoId: 'demo_receipt_photo',
};

/**
 * Demo seed v1 (P1-037) plus the staged states for P1-060. One command
 * produces one order in every BR-ORD state, a funded wallet and an active card.
 * All amounts follow €70 goods + €10 shipping = €80.
 */
export function seedDemoState(services: {
  orders: OrderService;
  wallet: WalletService;
  cards: CardService;
}): {
  sellerId: string;
  orders: Array<{ id: string; state: string }>;
  cardId: string;
  availableMinor: number;
} {
  const { orders, wallet, cards } = services;
  wallet.setKycLevel(SELLER, 'L2');
  wallet.topUp(SELLER, {
    amountMinor: 20_000,
    ownName: true,
    reference: 'DEMO-TOPUP',
  });
  const card = cards.issueCard(SELLER, 'EUR');

  const created = createOrder(orders, 'Demo CREATED — olive oil');
  const awaiting = createOrder(orders, 'Demo AWAITING_PAYMENT — spices');
  orders.startPayment(awaiting.id);

  const expired = createOrder(orders, 'Demo EXPIRED — soap');
  orders.expireOrder(expired.id);

  const cancelled = createOrder(orders, 'Demo CANCELLED — dates');
  orders.cancel(cancelled.id, 'SELLER');

  const held = payAndHold(orders, 'Demo PAID_HELD — pottery');

  const shipped = payAndHold(orders, 'Demo SHIPPED — textiles');
  orders.ship(shipped.id, PROOF);

  const delivered = payAndHold(orders, 'Demo DELIVERED_PENDING — leather');
  orders.ship(delivered.id, PROOF);
  orders.signalDelivery(delivered.id, 'CARRIER');

  const confirmed = payAndHold(orders, 'Demo CONFIRMED — carpets');
  orders.ship(confirmed.id, PROOF);
  orders.signalDelivery(confirmed.id, 'CARRIER');
  orders.confirm(confirmed.id, 'BUYER', false);

  const released = payAndHold(orders, 'Demo RELEASED — ceramics');
  orders.ship(released.id, PROOF);
  orders.signalDelivery(released.id, 'CARRIER');
  orders.confirm(released.id, 'BUYER');

  const disputed = payAndHold(orders, 'Demo DISPUTED — glassware');
  orders.ship(disputed.id, PROOF);
  orders.signalDelivery(disputed.id, 'CARRIER');
  orders.openDispute(disputed.id, 'BROKEN');

  const refunded = payAndHold(orders, 'Demo REFUNDED — rugs');
  orders.refund(refunded.id, DEMO_TOTAL_MINOR);

  const partial = payAndHold(orders, 'Demo PARTIALLY_REFUNDED — lamps');
  orders.ship(partial.id, PROOF);
  orders.signalDelivery(partial.id, 'CARRIER');
  orders.openDispute(partial.id, 'NOT_AS_DESCRIBED');
  orders.decideDispute(partial.id, 'PARTIAL_REFUND', 2000);

  const allOrders = [
    created,
    awaiting,
    expired,
    cancelled,
    held,
    shipped,
    delivered,
    confirmed,
    released,
    disputed,
    refunded,
    partial,
  ];

  const availableMinor = orders
    .wallet(SELLER)
    .currencies.reduce(
      (total, currency) => total + Number(currency['available'] ?? 0),
      0,
    );

  return {
    sellerId: SELLER,
    orders: allOrders.map((order) => ({
      id: order.id,
      state: orders.getOrder(order.id).state,
    })),
    cardId: card.id,
    availableMinor,
  };
}

/** The simple startup seed: one €80 CREATED order. */
export function seedDemo(orders: OrderService): void {
  if (orders.listOrders().length > 0) return;
  const order = createOrder(orders, 'Olive oil 5L — Hamdi, Kef');
  console.log(
    `Seeded order ${order.id} (${order.publicRef}): €${(order.totalMinor / 100).toFixed(2)} olive oil`,
  );
}

function createOrder(orders: OrderService, title: string) {
  return orders.createOrder({
    sellerId: SELLER,
    itemTitle: title,
    unitPriceMinor: DEMO_TOTAL_MINOR - 1000,
    quantity: 1,
    shippingMinor: 1000,
  });
}

function payAndHold(orders: OrderService, title: string) {
  const order = createOrder(orders, title);
  const started = orders.startPayment(order.id);
  return orders.capture(order.id, {
    chargeRef: started.payment.chargeRef,
    signature: started.payment.signature,
    amountMinor: DEMO_TOTAL_MINOR,
    currency: 'EUR',
    timestamp: started.payment.timestamp,
  });
}
