import { useState } from 'react';
import { TextInput, View, type KeyboardTypeOptions, type TextInputProps } from 'react-native';
import { Text } from './Text.js';
import { useLang } from './locale.js';
import { color, fontFamily, radius, size, space } from './theme.js';

export interface TextFieldProps {
  /** Always visible. Placeholders are only for format hints (labels rule). */
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  /** Validation runs on blur, not on every keystroke (forms rule). */
  onBlur?: () => void;
  hint?: string;
  error?: string | undefined;
  /** A unit shown beside the input, for example the euro sign. */
  suffix?: string;
  placeholder?: string;
  keyboardType?: KeyboardTypeOptions;
  /** Lets the OS fill a phone number or an SMS code (`tel`, `sms-otp`). */
  autoComplete?: TextInputProps['autoComplete'];
  multiline?: boolean;
  maxLength?: number;
  testID?: string;
}

export function TextField({
  label,
  value,
  onChangeText,
  onBlur,
  hint,
  error,
  suffix,
  placeholder,
  keyboardType,
  autoComplete,
  multiline = false,
  maxLength,
  testID,
}: TextFieldProps) {
  const lang = useLang();
  const [focused, setFocused] = useState(false);
  const hasError = error !== undefined && error !== '';

  return (
    <View style={{ gap: space.s1 }}>
      <Text variant="label">{label}</Text>
      <View
        style={{
          flexDirection: 'row',
          alignItems: multiline ? 'flex-start' : 'center',
          minHeight: multiline ? 96 : size.input,
          borderRadius: radius.md,
          borderWidth: focused ? 3 : 1,
          borderColor: hasError ? color.danger : focused ? color.focusRing : color.borderControl,
          backgroundColor: color.surfaceRaised,
          paddingHorizontal: space.s3,
        }}
      >
        <TextInput
          testID={testID}
          accessibilityLabel={label}
          aria-invalid={hasError}
          value={value}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            onBlur?.();
          }}
          {...(placeholder !== undefined ? { placeholder } : {})}
          placeholderTextColor={color.textPlaceholder}
          {...(keyboardType !== undefined ? { keyboardType } : {})}
          {...(autoComplete !== undefined ? { autoComplete } : {})}
          multiline={multiline}
          {...(maxLength !== undefined ? { maxLength } : {})}
          style={{
            flex: 1,
            color: color.textPrimary,
            fontFamily: fontFamily(lang),
            fontSize: 16,
            paddingVertical: space.s3,
            minHeight: multiline ? 96 : size.input - 8,
            textAlignVertical: multiline ? 'top' : 'center',
            // The wrapper draws the 3 px focus ring; hide the browser's own outline on web.
            ...({ outlineStyle: 'none' } as object),
          }}
        />
        {suffix ? <Text tone="secondary">{suffix}</Text> : null}
      </View>
      {hasError ? (
        <Text variant="caption" tone="danger" aria-live="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" tone="muted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}
