import { Pressable, View } from 'react-native';
import { Text } from './Text.js';
import { color, radius, size, space } from './theme.js';

export interface ChipTabItem {
  key: string;
  label: string;
}

export interface ChipTabsProps {
  items: readonly ChipTabItem[];
  active: string;
  onSelect: (key: string) => void;
  /** Names the group for screen readers, for example "Filter orders". */
  accessibilityLabel: string;
  testID?: string;
}

/** A row of single-choice chips used for section switching and filters. */
export function ChipTabs({ items, active, onSelect, accessibilityLabel, testID }: ChipTabsProps) {
  return (
    <View
      testID={testID}
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s2 }}
    >
      {items.map((item) => {
        const selected = item.key === active;
        return (
          <Pressable
            key={item.key}
            testID={testID ? `${testID}-${item.key}` : undefined}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            aria-selected={selected}
            onPress={() => onSelect(item.key)}
            style={{
              minHeight: size.targetMin,
              minWidth: size.targetMin,
              paddingHorizontal: space.s4,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: radius.full,
              borderWidth: 1,
              borderColor: selected ? color.actionPrimary : color.borderControl,
              backgroundColor: selected ? color.actionPrimary : color.surfaceRaised,
            }}
          >
            <Text variant="label" tone={selected ? 'onAction' : 'primary'}>
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
