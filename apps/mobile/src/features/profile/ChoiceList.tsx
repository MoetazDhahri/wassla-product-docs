import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, Text, color, radius, size, space } from '@wassla/ui';

export interface Choice {
  key: string;
  label: string;
}

/**
 * A single choice from a list, shown as rows with a radio mark (a glyph, not colour alone). With
 * `collapsed` the list stays closed behind a button that shows the current choice, for long lists
 * such as the 24 wilayas.
 */
export function ChoiceList({
  label,
  items,
  value,
  onSelect,
  testID,
  collapsed = false,
  currentLabel,
  openLabel,
  error,
}: {
  label: string;
  items: readonly Choice[];
  value: string;
  onSelect: (key: string) => void;
  testID: string;
  collapsed?: boolean;
  /** What the collapsed button shows when the value is not in `items`. */
  currentLabel?: string;
  /** The collapsed button text when nothing is chosen. */
  openLabel?: string;
  error?: string | undefined;
}) {
  const [open, setOpen] = useState(!collapsed);
  const chosen = items.find((item) => item.key === value);

  return (
    <View style={{ gap: space.s2 }}>
      <Text variant="label">{label}</Text>
      {collapsed ? (
        <Button
          label={chosen?.label ?? currentLabel ?? openLabel ?? label}
          variant="secondary"
          onPress={() => setOpen(!open)}
          testID={`${testID}-toggle`}
        />
      ) : null}
      {open ? (
        <View accessibilityRole="radiogroup" accessibilityLabel={label} testID={testID}>
          {items.map((item) => {
            const selected = item.key === value;
            return (
              <Pressable
                key={item.key}
                testID={`${testID}-${item.key}`}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                aria-checked={selected}
                onPress={() => {
                  onSelect(item.key);
                  if (collapsed) setOpen(false);
                }}
                style={{
                  minHeight: size.targetMin,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: space.s3,
                  paddingHorizontal: space.s3,
                  borderRadius: radius.md,
                  backgroundColor: selected ? color.actionSubtle : 'transparent',
                }}
              >
                <Text aria-hidden>{selected ? '◉' : '○'}</Text>
                <View style={{ flex: 1 }}>
                  <Text>{item.label}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {error ? (
        <Text variant="caption" tone="danger" aria-live="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
