import { View } from 'react-native';
import { Text } from './Text.js';
import { chipColor, radius, space, type ChipTone } from './theme.js';

export interface StatusChipProps {
  /** The status in words. Colour alone never carries the meaning. */
  label: string;
  tone: ChipTone;
  /** A short symbol shown before the words; hidden from screen readers. */
  glyph: string;
  testID?: string;
}

/** A status shown as an icon and words on a tint, never as a bare colour. */
export function StatusChip({ label, tone, glyph, testID }: StatusChipProps) {
  const palette = chipColor[tone];
  return (
    <View
      testID={testID}
      accessibilityRole="text"
      accessibilityLabel={label}
      style={{
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.s1,
        paddingHorizontal: space.s2,
        paddingVertical: space.s1,
        borderRadius: radius.full,
        borderWidth: 1,
        borderColor: palette.line,
        backgroundColor: palette.background,
      }}
    >
      <Text
        variant="caption"
        aria-hidden
        importantForAccessibility="no"
        style={{ color: palette.foreground }}
      >
        {glyph}
      </Text>
      <Text variant="caption" style={{ color: palette.foreground, fontWeight: '600' }}>
        {label}
      </Text>
    </View>
  );
}
