import { createWasslaClient } from '@wassla/api-client';
import { tokens } from '@wassla/design-tokens';

/**
 * Ops console placeholder for P2-001. Login, role navigation, the simulation
 * banner and OP-xx screens arrive with P2-016 and P2-017.
 */
export const APP_PACKAGE = '@wassla/ops-console' as const;
export const APP_THEME_VERSION = tokens.meta.version;
export const mockApiClient = createWasslaClient({
  baseUrl: 'http://localhost:4010',
});
