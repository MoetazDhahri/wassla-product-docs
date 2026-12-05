import type { CardService } from './cards/card-service.js';
import type { OrderService } from './orders/order-service.js';
import type { WalletService } from './wallet/wallet-service.js';

const SELLER = 'seller-hamdi';
const PROOF = {
  carrier: 'Aramex',
  trackingNumber: 'TN-DEMO',
  parcelPhotoId: 'demo_parcel_photo',
  receiptPhotoId: 'demo_receipt_photo',
};

/**
 * Demo seed v1 (P1-037) plus the staged state used by P1-060. One command
 * produces a released order, a held order, a delivered order whose 5-day
 * confirmation window is running, a funded wallet and an active card.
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

  const held = createAndCapture(
    orders,
    'Demo held order — olive oil',
    8000,
  );
  const staged = createAndCapture(
    orders,
    'Demo staged release — pottery',
    8000,
  );
  const released = createAndCapture(
    orders,
    'Demo released order — textiles',
    8000,
  );

  orders.ship(staged.id, PROOF);
  orders.signalDelivery(staged.id, 'CARRIER');

  orders.ship(released.id, PROOF);
  orders.signalDelivery(released.id, 'CARRIER');
  orders.confirm(released.id, 'BUYER');

  const availableMinor = orders
    .wallet(SELLER)
    .currencies.reduce(
      (total, currency) => total + Number(currency['available'] ?? 0),
      0,
    );

  return {
    sellerId: SELLER,
    orders: [
      { id: released.id, state: orders.getOrder(released.id).state },
      { id: held.id, state: orders.getOrder(held.id).state },
      { id: staged.id, state: orders.getOrder(staged.id).state },
    ],
    cardId: card.id,
    availableMinor,
  };
}

/** The simple startup seed: one €80 CREATED order. */
export function seedDemo(orders: OrderService): void {
  if (orders.listOrders().length > 0) return;
  const order = orders.createOrder({
    sellerId: SELLER,
    itemTitle: 'Olive oil 5L — Hamdi, Kef',
    unitPriceMinor: 7000,
    quantity: 1,
    shippingMinor: 1000,
  });
  console.log(
    `Seeded order ${order.id} (${order.publicRef}): €${(order.totalMinor / 100).toFixed(2)} olive oil`,
  );
}

function createAndCapture(
  orders: OrderService,
  title: string,
  totalMinor: number,
) {
  const order = orders.createOrder({
    sellerId: SELLER,
    itemTitle: title,
    unitPriceMinor: totalMinor - 1000,
    quantity: 1,
    shippingMinor: 1000,
  });
  const started = orders.startPayment(order.id);
  return orders.capture(order.id, {
    chargeRef: started.payment.chargeRef,
    signature: started.payment.signature,
    amountMinor: totalMinor,
    currency: 'EUR',
  });
}
