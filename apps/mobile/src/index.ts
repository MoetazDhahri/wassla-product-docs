import { tokens } from '@wassla/design-tokens';
import { UI_PACKAGE } from '@wassla/ui';

/**
 * Expo application placeholder for P2-001. The router, shell and screens arrive
 * with P3-003. Keeping the entrypoint buildable proves the app can consume the
 * shared packages without importing another app.
 */
export const APP_PACKAGE = '@wassla/mobile' as const;
export const APP_UI_PACKAGE = UI_PACKAGE;
export const APP_THEME_VERSION = tokens.meta.version;
