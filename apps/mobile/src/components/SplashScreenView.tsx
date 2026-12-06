import { useEffect, useRef } from 'react';
import { Animated, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { color, radius, space } from '@wassla/ui';

/** Branded launch screen used on web and while native fonts finish loading. */
export function SplashScreenView() {
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.92)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 420, useNativeDriver: false }),
      Animated.spring(scale, { toValue: 1, friction: 7, tension: 80, useNativeDriver: false }),
    ]).start();
  }, [opacity, scale]);

  return (
    <LinearGradient
      colors={[color.heroStart, color.heroEnd, color.heroDeep]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
    >
      <View
        pointerEvents="none"
        className="absolute -right-16 -top-20 h-72 w-72 rounded-full bg-white/10"
      />
      <View
        pointerEvents="none"
        className="absolute -bottom-24 -left-16 h-80 w-80 rounded-full bg-black/10"
      />
      <Animated.View
        style={{
          opacity,
          transform: [{ scale }],
          alignItems: 'center',
          gap: space.s5,
        }}
      >
        <View
          style={{
            width: 104,
            height: 104,
            borderRadius: 32,
            backgroundColor: color.onAction,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ color: color.heroEnd, fontSize: 62, fontWeight: '800', lineHeight: 70 }}>
            w
          </Text>
        </View>
        <View style={{ alignItems: 'center', gap: space.s2 }}>
          <Text
            style={{ color: color.onAction, fontSize: 38, fontWeight: '800', letterSpacing: -1 }}
          >
            wassla
          </Text>
          <Text
            style={{
              color: color.onAction,
              fontSize: 14,
              fontWeight: '600',
              letterSpacing: 0.6,
              opacity: 0.82,
              textTransform: 'uppercase',
            }}
          >
            Sell with confidence
          </Text>
        </View>
      </Animated.View>
      <View
        style={{
          position: 'absolute',
          bottom: 54,
          width: 42,
          height: 4,
          borderRadius: radius.full,
          backgroundColor: color.onAction,
          opacity: 0.5,
        }}
      />
    </LinearGradient>
  );
}
