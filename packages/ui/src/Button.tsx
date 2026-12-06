import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Text } from './Text.js';
import { color, radius, size } from './theme.js';

/** `danger` is for the confirm step of a destructive action, never the first tap. */
export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger';

export interface ButtonProps {
  /** Verb-first label, for example "Create link". Never "OK" or "Submit". */
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  /** Shows an inline spinner and blocks repeat taps while a request runs. */
  loading?: boolean;
  testID?: string;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  testID,
}: ButtonProps) {
  const [focused, setFocused] = useState(false);
  const blocked = disabled || loading;
  const danger = variant === 'danger';
  const primary = variant === 'primary' || danger;

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: blocked, busy: loading }}
      disabled={blocked}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => ({
        minHeight: primary ? size.buttonPrimary : size.buttonDefault,
        minWidth: size.targetMin,
        borderRadius: radius.full,
        paddingHorizontal: 22,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: focused ? 3 : variant === 'secondary' ? 1 : 0,
        borderColor: focused ? color.focusRing : color.borderControl,
        backgroundColor: disabled
          ? color.disabledSurface
          : danger
            ? pressed
              ? color.dangerForeground
              : color.danger
            : primary
              ? pressed
                ? color.actionPrimaryPressed
                : color.actionPrimary
              : pressed
                ? color.actionSubtle
                : 'transparent',
      })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {loading ? (
          <ActivityIndicator size="small" color={primary ? color.onAction : color.actionPrimary} />
        ) : null}
        <Text
          variant="label"
          tone={disabled ? 'muted' : primary ? 'onAction' : 'primary'}
          style={
            disabled
              ? { color: color.disabledText }
              : variant === 'quiet'
                ? { color: color.actionPrimary }
                : undefined
          }
        >
          {label}
        </Text>
      </View>
    </Pressable>
  );
}
