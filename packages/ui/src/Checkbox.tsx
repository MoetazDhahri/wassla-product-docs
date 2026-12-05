import { Pressable, View } from 'react-native';
import { Text } from './Text.js';
import { color, radius, size, space } from './theme.js';

export interface CheckboxProps {
  /** Always visible: what the buyer is agreeing to. */
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  error?: string | undefined;
  testID?: string;
}

/** A single yes box, never pre-ticked by the caller. The state is a tick mark, not colour alone. */
export function Checkbox({ label, checked, onChange, error, testID }: CheckboxProps) {
  const hasError = error !== undefined && error !== '';
  return (
    <View style={{ gap: space.s1 }}>
      <Pressable
        testID={testID}
        accessibilityRole="checkbox"
        accessibilityLabel={label}
        accessibilityState={{ checked }}
        aria-checked={checked}
        aria-invalid={hasError}
        onPress={() => onChange(!checked)}
        style={{
          minHeight: size.targetMin,
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.s3,
        }}
      >
        <View
          style={{
            width: 28,
            height: 28,
            borderRadius: radius.sm,
            borderWidth: 2,
            borderColor: hasError
              ? color.danger
              : checked
                ? color.actionPrimary
                : color.borderControl,
            backgroundColor: checked ? color.actionPrimary : color.surfaceRaised,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {checked ? <Text style={{ color: color.onAction }}>✓</Text> : null}
        </View>
        <View style={{ flex: 1 }}>
          <Text>{label}</Text>
        </View>
      </Pressable>
      {hasError ? (
        <Text variant="caption" tone="danger" aria-live="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
