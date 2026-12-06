import type { Permission } from '@wassla/auth';

export type RouteAccess =
  { kind: 'public' } | { kind: 'seller' } | { kind: 'staff'; permission: Permission };

/**
 * Every API route must have an entry here. The server's route name type is
 * derived from this object, so adding a route without an access rule fails
 * TypeScript and the access test before it can ship.
 */
export const API_ROUTE_ACCESS = {
  'meta.health': { kind: 'public' },
  'meta.environment': { kind: 'public' },
  'telemetry.error': { kind: 'public' },
  'auth.otp.request': { kind: 'public' },
  'auth.otp.verify': { kind: 'public' },
  'profile.get': { kind: 'seller' },
  'profile.update': { kind: 'seller' },
  'profile.limits': { kind: 'seller' },
  'orders.list': { kind: 'seller' },
  'orders.create': { kind: 'seller' },
  'orders.get': { kind: 'seller' },
  'orders.events': { kind: 'seller' },
  'orders.pay': { kind: 'seller' },
  'orders.capture': { kind: 'public' },
  'orders.ship': { kind: 'seller' },
  'orders.deliver': { kind: 'seller' },
  'orders.confirm': { kind: 'seller' },
  'orders.release': { kind: 'seller' },
  'orders.refund': { kind: 'seller' },
  'orders.cancel': { kind: 'seller' },
  'crowdfunding.list': { kind: 'seller' },
  'crowdfunding.create': { kind: 'seller' },
  'crowdfunding.get': { kind: 'seller' },
  'crowdfunding.contract': { kind: 'seller' },
  'crowdfunding.activate': { kind: 'seller' },
  'crowdfunding.pledge': { kind: 'seller' },
  'crowdfunding.close': { kind: 'seller' },
  'crowdfunding.cancel': { kind: 'seller' },
  'crowdfunding.delivery': { kind: 'seller' },
  'crowdfunding.release': { kind: 'seller' },
  'crowdfunding.refund': { kind: 'seller' },
  'links.create': { kind: 'seller' },
  'links.list': { kind: 'seller' },
  'links.get': { kind: 'seller' },
  'links.disable': { kind: 'seller' },
  'assistant.message': { kind: 'seller' },
} as const satisfies Record<string, RouteAccess>;

export type ApiRouteName = keyof typeof API_ROUTE_ACCESS;

export function accessFor(name: ApiRouteName): RouteAccess {
  return API_ROUTE_ACCESS[name];
}
