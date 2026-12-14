import React, { useEffect, useRef } from 'react';
import { Animated, StyleProp, ViewStyle, Easing } from 'react-native';
import { EataTokens } from '@theme/tokens';

interface SlideInBoxProps {
  children: React.ReactNode;
  delay?: number;
  distance?: number;
  direction?: 'up' | 'right' | 'left';
  style?: StyleProp<ViewStyle>;
}

export function SlideInBox({ children, delay = 0, distance = 22, direction = 'up', style }: SlideInBoxProps) {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const timer = setTimeout(() => {
      Animated.timing(progress, {
        toValue: 1,
        duration: EataTokens.motion.duration.surfaceEnter,
        easing: Easing.bezier(0.2, 0, 0, 1),
        useNativeDriver: true,
      }).start();
    }, delay);
    return () => clearTimeout(timer);
  }, [delay, progress]);

  const translate = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [direction === 'left' ? -distance : distance, 0],
  });

  const transform = direction === 'up' ? [{ translateY: translate }] : [{ translateX: translate }];

  return <Animated.View style={[{ opacity: progress, transform }, style]}>{children}</Animated.View>;
}

export function useFadeIn(delay = 0, duration = EataTokens.motion.duration.surfaceEnter) {
  const opacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const timer = setTimeout(() => {
      Animated.timing(opacity, {
        toValue: 1,
        duration,
        easing: Easing.bezier(0.2, 0, 0, 1),
        useNativeDriver: true,
      }).start();
    }, delay);
    return () => clearTimeout(timer);
  }, [delay, duration, opacity]);
  return opacity;
}

export function useSlideUp(delay = 0, distance = 20, duration = EataTokens.motion.duration.surfaceEnter) {
  const translateY = useRef(new Animated.Value(distance)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const timer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(translateY, { toValue: 0, duration, easing: Easing.bezier(0.2, 0, 0, 1), useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration, easing: Easing.bezier(0.2, 0, 0, 1), useNativeDriver: true }),
      ]).start();
    }, delay);
    return () => clearTimeout(timer);
  }, [delay, duration, distance, translateY, opacity]);
  return { translateY, opacity };
}

export function useScaleIn(delay = 0, duration = EataTokens.motion.duration.stateChange) {
  const scale = useRef(new Animated.Value(0.95)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const timer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(scale, { toValue: 1, duration, easing: Easing.bezier(0.2, 0, 0, 1), useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration, easing: Easing.bezier(0.2, 0, 0, 1), useNativeDriver: true }),
      ]).start();
    }, delay);
    return () => clearTimeout(timer);
  }, [delay, duration, scale, opacity]);
  return { scale, opacity };
}
