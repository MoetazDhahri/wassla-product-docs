import { tokens } from '@wassla/design-tokens';

export const UI_PACKAGE = '@wassla/ui' as const;

export const designTokenVersion = tokens.meta.version;

export { LocaleProvider, useLang } from './locale.js';
export { TextSizeProvider, useTextSize } from './text-size.js';
export type { TextSize } from './text-size.js';
export { Text } from './Text.js';
export type { TextProps, TextTone } from './Text.js';
export { Button } from './Button.js';
export type { ButtonProps, ButtonVariant } from './Button.js';
export { TextField } from './TextField.js';
export type { TextFieldProps } from './TextField.js';
export { Screen } from './Screen.js';
export { Skeleton } from './Skeleton.js';
export { BrandMark } from './BrandMark.js';
export { Checkbox } from './Checkbox.js';
export type { CheckboxProps } from './Checkbox.js';
export { Toggle } from './Toggle.js';
export type { ToggleProps } from './Toggle.js';
export { ChipTabs } from './ChipTabs.js';
export type { ChipTabItem, ChipTabsProps } from './ChipTabs.js';
export { StatusChip } from './StatusChip.js';
export type { StatusChipProps } from './StatusChip.js';
export {
  color,
  chipColor,
  space,
  radius,
  size,
  panel,
  floatShadow,
  isRtl,
  fontFamily,
  fontFamilyFor,
  textMetrics,
} from './theme.js';
export type { ChipTone, Lang, TextVariant } from './theme.js';
