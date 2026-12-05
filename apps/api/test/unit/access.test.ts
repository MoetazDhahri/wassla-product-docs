import { describe, expect, it } from 'vitest';
import { API_ROUTE_ACCESS, type RouteAccess } from '../../src/http/access.js';
import { API_ROUTE_NAMES } from '../../src/http/server.js';
import { PERMISSIONS } from '@wassla/auth';

describe('API route access manifest', () => {
  it('has an access rule for every server route', () => {
    for (const name of API_ROUTE_NAMES) {
      expect(API_ROUTE_ACCESS[name]).toBeDefined();
    }
  });

  it('uses only the three supported access kinds', () => {
    for (const access of Object.values(API_ROUTE_ACCESS) as RouteAccess[]) {
      expect(['public', 'seller', 'staff']).toContain(access.kind);
    }
  });

  it('gives every staff route a named permission', () => {
    for (const access of Object.values(API_ROUTE_ACCESS) as RouteAccess[]) {
      if (access.kind !== 'staff') continue;
      expect(PERMISSIONS).toContain(access.permission);
    }
  });
});
