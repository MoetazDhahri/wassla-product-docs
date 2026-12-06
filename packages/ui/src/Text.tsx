import { Text as NativeText, type TextProps as NativeTextProps } from 'react-native';
import { useLang } from './locale.js';
import { useTextSize } from './text-size.js';
import { color, fontFamilyFor, textMetrics, type TextVariant } from './theme.js';

export type TextTone = 'primary' | 'secondary' | 'muted' | 'danger' | 'onAction';

const toneColor: Record<TextTone, string> = {
  primary: color.textPrimary,
  secondary: color.textSecondary,
  muted: color.textMuted,
  danger: color.dangerForeground,
  onAction: color.onAction,
};

export interface TextProps extends NativeTextProps {
  variant?: TextVariant;
  tone?: TextTone;
}

/** Text in the Wassla type scale. Money figures use tabular numbers (Western digits). */
export function Text({ variant = 'body', tone = 'primary', style, ...rest }: TextProps) {
  const lang = useLang();
  const { scale } = useTextSize();
  const metrics = textMetrics(variant, lang);
  return (
    <NativeText
      {...rest}
      style={[
        {
          color: toneColor[tone],
          fontFamily: fontFamilyFor(lang, metrics.fontWeight),
          fontSize: metrics.fontSize * scale,
          lineHeight: metrics.lineHeight * scale,
          fontWeight: metrics.fontWeight,
          ...(metrics.tabular ? { fontVariant: ['tabular-nums' as const] } : {}),
        },
        style,
      ]}
    />
  );
}
