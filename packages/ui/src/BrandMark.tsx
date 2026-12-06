import { View } from 'react-native';
import { Text } from './Text.js';
import { color, radius, space } from './theme.js';

/**
 * The Wassla mark: two rounded squares that overlap, like a link being made.
 * The word is the same in every language.
 */
export function BrandMark({ compact = false }: { compact?: boolean }) {
  const mark = compact ? 28 : 40;
  const tile = compact ? 18 : 26;
  return (
    <View
      accessibilityRole="header"
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.s3 }}
    >
      <View style={{ width: mark, height: mark }}>
        <View
          style={{
            position: 'absolute',
            top: 0,
            start: 0,
            width: tile,
            height: tile,
            borderRadius: radius.md,
            backgroundColor: color.actionPrimary,
          }}
        />
        <View
          style={{
            position: 'absolute',
            bottom: 0,
            end: 0,
            width: tile,
            height: tile,
            borderRadius: radius.md,
            backgroundColor: color.actionSubtle,
            borderWidth: 2,
            borderColor: color.actionPrimary,
          }}
        />
      </View>
      <Text variant={compact ? 'heading' : 'title'}>Wassla</Text>
    </View>
  );
}
