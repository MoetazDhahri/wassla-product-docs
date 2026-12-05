export interface SellerNotification {
  readonly sellerId: string;
  readonly templateKey: 'kyc.approved.seller' | 'kyc.rejected.seller';
  readonly params: Readonly<Record<string, string>>;
}

/** Delivery is owned by the notifications module (P4-010); this is the boundary. */
export interface SellerNotifier {
  notify(notification: SellerNotification): Promise<void>;
}

export class MemorySellerNotifier implements SellerNotifier {
  readonly notifications: SellerNotification[] = [];

  async notify(notification: SellerNotification): Promise<void> {
    this.notifications.push(notification);
  }
}
