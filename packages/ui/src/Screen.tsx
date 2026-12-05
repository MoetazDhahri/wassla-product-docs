import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { color, size, space } from './theme.js';

/** A scrolling screen on the canvas colour, centred and capped for wide browsers. */
export function Screen({ children }: { children: ReactNode }) {
  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: color.canvas }}
      {...(Platform.OS === 'ios' ? { behavior: 'padding' as const } : {})}
    >
      <ScrollView
        contentContainerStyle={{ padding: space.s4, alignItems: 'center' }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ width: '100%', maxWidth: size.contentMaxMobile, gap: space.s4 }}>
          {children}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
