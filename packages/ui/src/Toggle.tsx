import { Pressable, View } from 'react-native';
import { Text } from './Text.js';
import { color, radius, size, space } from './theme.js';

export interface ToggleProps {
  /** Always visible: the setting's name. */
  label: string;
  value: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  testID?: string;
}

/** An on/off setting. The state is shown as a knob position, never as colour alone. */
export function Toggle({ label, value, onChange, disabled = false, testID }: ToggleProps) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
      aria-checked={value}
      disabled={disabled}
      onPress={() => onChange(!value)}
      style={{
        minHeight: size.targetMin,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: space.s3,
      }}
    >
      <Text>{label}</Text>
      <View
        style={{
          width: 52,
          height: 32,
          borderRadius: radius.full,
          justifyContent: 'center',
          paddingHorizontal: 3,
          alignItems: value ? 'flex-end' : 'flex-start',
          borderWidth: 1,
          borderColor: value ? color.actionPrimary : color.borderControl,
          backgroundColor: value ? color.actionPrimary : color.surface,
          opacity: disabled ? 0.5 : 1,
        }}
      >
        <View
          style={{
            width: 24,
            height: 24,
            borderRadius: radius.full,
            backgroundColor: value ? color.onAction : color.textMuted,
          }}
        />
      </View>
    </Pressable>
  );
}
