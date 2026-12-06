import { useEffect, useRef } from 'react';
import { Animated, type ViewStyle } from 'react-native';
import { color, radius } from './theme.js';

/** A soft pulsing placeholder used while a screen loads. */
export function Skeleton({
  width = '100%',
  height = 16,
  rounded = 'md',
  style,
}: {
  width?: number | string;
  height?: number;
  rounded?: keyof typeof radius;
  style?: ViewStyle;
}) {
  const opacity = useRef(new Animated.Value(0.42)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.85,
          duration: 900,
          useNativeDriver: false,
        }),
        Animated.timing(opacity, {
          toValue: 0.42,
          duration: 900,
          useNativeDriver: false,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        {
          width: width as ViewStyle['width'],
          height,
          borderRadius: radius[rounded],
          backgroundColor: color.surface,
          opacity,
        },
        style,
      ]}
    />
  );
}
