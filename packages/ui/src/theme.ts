import { tokens } from '@wassla/design-tokens';

/**
 * Light-theme values resolved from `@wassla/design-tokens`.
 * Raw hex values and one-off spacing are not allowed in components: every style
 * reads from this module (`P3-002`).
 */

function palette(name: string): string {
  const value = tokens.color.palette[name];
  if (value === undefined) {
    throw new Error(`Unknown palette token: ${name}`);
  }
  return value;
}

function semantic(name: string): string {
  const reference = tokens.color.semantic[name];
  if (reference === undefined) {
    throw new Error(`Unknown semantic color token: ${name}`);
  }
  // Semantic tokens point at palette names, except literal values such as the scrim.
  return tokens.color.palette[reference] ?? reference;
}

export const color = {
  canvas: semantic('canvas'),
  surface: semantic('surface'),
  surfaceRaised: semantic('surface-raised'),
  surfaceSunken: semantic('surface-sunken'),
  textPrimary: semantic('text-primary'),
  textSecondary: semantic('text-secondary'),
  textMuted: semantic('text-muted'),
  textPlaceholder: semantic('text-placeholder'),
  actionPrimary: semantic('action-primary'),
  actionPrimaryPressed: semantic('action-primary-pressed'),
  actionSubtle: semantic('action-subtle'),
  borderSubtle: semantic('border-subtle'),
  borderControl: semantic('border-control'),
  focusRing: semantic('focus-ring'),
  danger: semantic('danger'),
  dangerBackground: palette('red-bg'),
  dangerForeground: palette('red-fg'),
  simulation: semantic('simulation'),
  disabledText: semantic('disabled-text'),
  disabledSurface: semantic('disabled-surface'),
  onAction: palette('sand-0'),
  heroStart: palette('coral-400'),
  heroEnd: palette('coral-600'),
  heroDeep: palette('coral-700'),
} as const;

/** Status chip colours: a tint, a text colour that passes contrast on it, and a hairline. */
export const chipColor = {
  success: {
    background: palette('green-bg'),
    foreground: palette('green-fg'),
    line: palette('green-line'),
  },
  warning: {
    background: palette('amber-bg'),
    foreground: palette('amber-fg'),
    line: palette('amber-line'),
  },
  danger: {
    background: palette('red-bg'),
    foreground: palette('red-fg'),
    line: palette('red-line'),
  },
  neutral: {
    background: palette('sand-100'),
    foreground: semantic('text-secondary'),
    line: palette('sand-300'),
  },
} as const;

export type ChipTone = keyof typeof chipColor;

export const space = {
  s1: tokens.space['space-1'] ?? 4,
  s2: tokens.space['space-2'] ?? 8,
  s3: tokens.space['space-3'] ?? 12,
  s4: tokens.space['space-4'] ?? 16,
  s5: tokens.space['space-5'] ?? 24,
  s6: tokens.space['space-6'] ?? 32,
} as const;

export const radius = {
  sm: tokens.radius['radius-sm'] ?? 4,
  md: tokens.radius['radius-md'] ?? 8,
  lg: tokens.radius['radius-lg'] ?? 12,
  xl: tokens.radius['radius-xl'] ?? 16,
  full: tokens.radius['radius-full'] ?? 9999,
} as const;

/** Raised card. Borders carry the edge; `floatShadow` is only for floating controls. */
export const panel = {
  gap: space.s3,
  padding: space.s4,
  borderRadius: radius.xl,
  borderWidth: 1,
  borderColor: color.borderSubtle,
  backgroundColor: color.surfaceRaised,
} as const;

export const floatShadow = {
  shadowColor: color.textPrimary,
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.12,
  shadowRadius: 16,
  elevation: 2,
} as const;

export const size = {
  targetMin: tokens.size['target-min'] ?? 48,
  buttonDefault: tokens.size['button-height-default'] ?? 48,
  buttonPrimary: tokens.size['button-height-primary'] ?? 56,
  input: tokens.size['input-height'] ?? 56,
  contentMaxMobile: tokens.size['content-max-mobile'] ?? 480,
} as const;

export type TextVariant =
  'money-display' | 'title-l' | 'title' | 'heading' | 'body-l' | 'body' | 'label' | 'caption';

export type Lang = 'ar-TN' | 'fr' | 'en';

export function isRtl(lang: Lang): boolean {
  return lang === 'ar-TN';
}

export function fontFamily(lang: Lang): string {
  return lang === 'ar-TN'
    ? tokens.typography.fontFamily.arabic
    : tokens.typography.fontFamily.latin;
}

export function fontFamilyFor(lang: Lang, weight: '400' | '600' | '700'): string {
  if (lang === 'ar-TN') {
    return weight === '400' ? 'IBMPlexSansArabic_400Regular' : 'IBMPlexSansArabic_600SemiBold';
  }
  if (weight === '700') return 'Manrope_700Bold';
  if (weight === '600') return 'Manrope_600SemiBold';
  return 'Manrope_400Regular';
}

export function textMetrics(variant: TextVariant, lang: Lang) {
  const style = tokens.typography.scale[variant];
  if (style === undefined) {
    throw new Error(`Unknown text variant: ${variant}`);
  }
  return {
    fontSize: style.size,
    lineHeight: lang === 'ar-TN' ? style.lineHeightArabic : style.lineHeightLatin,
    fontWeight: String(style.weight) as '400' | '600' | '700',
    tabular: style.tabular,
  };
}
