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
} as const satisfies Record<string, RouteAccess>;

export type ApiRouteName = keyof typeof API_ROUTE_ACCESS;

export function accessFor(name: ApiRouteName): RouteAccess {
  return API_ROUTE_ACCESS[name];
}
