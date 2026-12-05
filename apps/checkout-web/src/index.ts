import { createWasslaClient } from '@wassla/api-client';
import { tokens } from '@wassla/design-tokens';

/**
 * Buyer checkout placeholder for P2-001. The Next.js page and payment hand-off
 * arrive with P3-007 and P3-013. The API client is created from the local mock
 * by default so the stub never points at production.
 */
export const APP_PACKAGE = '@wassla/checkout-web' as const;
export const APP_THEME_VERSION = tokens.meta.version;
export const mockApiClient = createWasslaClient({
  baseUrl: 'http://localhost:4010',
});
