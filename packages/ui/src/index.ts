import { tokens } from '@wassla/design-tokens';

/**
 * UI package placeholder. Owner: P3 Experience.
 *
 * P3-002 adds the first components. The package is wired to the design tokens
 * now so a component cannot introduce a second source of colour or spacing.
 */
export const UI_PACKAGE = '@wassla/ui' as const;

export const designTokenVersion = tokens.meta.version;
