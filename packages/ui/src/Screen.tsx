import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { color, size, space } from './theme.js';

/** A scrolling screen, centred and capped for wide browsers. */
export function Screen({
  children,
  background = color.canvas,
}: {
  children: ReactNode;
  background?: string;
}) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(10)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 240, useNativeDriver: false }),
      Animated.timing(translateY, { toValue: 0, duration: 280, useNativeDriver: false }),
    ]).start();
  }, [opacity, translateY]);

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: background }}
      {...(Platform.OS === 'ios' ? { behavior: 'padding' as const } : {})}
    >
      <Animated.View style={{ flex: 1, opacity, transform: [{ translateY }] }}>
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: space.s5,
            paddingTop: space.s3,
            paddingBottom: space.s6,
            alignItems: 'center',
          }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={{ width: '100%', maxWidth: size.contentMaxMobile, gap: space.s5 }}>
            {children}
          </View>
        </ScrollView>
      </Animated.View>
    </KeyboardAvoidingView>
  );
}
