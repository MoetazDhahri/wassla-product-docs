import { can, type Permission, type StaffRole } from '@wassla/auth';

export type OpsSectionId =
  | 'overview'
  | 'orders'
  | 'disputes'
  | 'chargebacks'
  | 'verification'
  | 'sellers'
  | 'wallet'
  | 'support'
  | 'manual_review'
  | 'audit'
  | 'roles'
  | 'sandbox';

export interface OpsNavItem {
  readonly id: OpsSectionId;
  readonly label: string;
  readonly path: string;
  /** `null` means every signed-in staff member sees it. */
  readonly permission: Permission | null;
  readonly screenIds: readonly string[];
}

/**
 * Navigation from DS08 B7 / IA section 10. The permission is the authoritative
 * check; the label and screen ids are for the OP-xx layout.
 */
export const OPS_NAV_ITEMS: readonly OpsNavItem[] = [
  {
    id: 'overview',
    label: 'Overview',
    path: '/ops/overview',
    permission: null,
    screenIds: ['OP-02'],
  },
  {
    id: 'orders',
    label: 'Orders',
    path: '/ops/orders',
    permission: 'orders:read',
    screenIds: ['OP-03', 'OP-04'],
  },
  {
    id: 'disputes',
    label: 'Disputes',
    path: '/ops/disputes',
    permission: 'disputes:read',
    screenIds: ['OP-05', 'OP-06'],
  },
  {
    id: 'chargebacks',
    label: 'Chargebacks',
    path: '/ops/chargebacks',
    permission: 'disputes:read',
    screenIds: [],
  },
  {
    id: 'verification',
    label: 'Verification',
    path: '/ops/verification',
    permission: 'kyc:read',
    screenIds: ['OP-07', 'OP-08'],
  },
  {
    id: 'sellers',
    label: 'Sellers',
    path: '/ops/sellers',
    permission: 'sellers:read',
    screenIds: ['OP-09'],
  },
  {
    id: 'wallet',
    label: 'Wallet and reconciliation',
    path: '/ops/wallet',
    permission: 'sellers:read',
    screenIds: [],
  },
  {
    id: 'support',
    label: 'Help inbox',
    path: '/ops/support',
    permission: 'sellers:read',
    screenIds: [],
  },
  {
    id: 'manual_review',
    label: 'Manual review',
    path: '/ops/manual-review',
    permission: 'risk:read',
    screenIds: ['OP-10'],
  },
  {
    id: 'audit',
    label: 'Audit log',
    path: '/ops/audit',
    permission: 'audit:read',
    screenIds: ['OP-11'],
  },
  {
    id: 'roles',
    label: 'Roles and users',
    path: '/ops/roles',
    permission: 'config:write',
    screenIds: ['OP-12'],
  },
  {
    id: 'sandbox',
    label: 'Sandbox controls',
    path: '/ops/sandbox',
    permission: 'sandbox:control',
    screenIds: [],
  },
];

export function navigationFor(role: StaffRole): OpsNavItem[] {
  return OPS_NAV_ITEMS.filter((item) => item.permission === null || can(role, item.permission));
}

export function canOpenSection(role: StaffRole, section: OpsSectionId): boolean {
  return navigationFor(role).some((item) => item.id === section);
}

export function findSection(section: OpsSectionId): OpsNavItem | undefined {
  return OPS_NAV_ITEMS.find((item) => item.id === section);
}
