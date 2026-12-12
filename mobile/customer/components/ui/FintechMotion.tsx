import React, { useEffect, useRef } from 'react';
import { Animated, StyleProp, ViewStyle } from 'react-native';

interface SlideInBoxProps {
  children: React.ReactNode;
  delay?: number;
  distance?: number;
  direction?: 'up' | 'right' | 'left';
  style?: StyleProp<ViewStyle>;
}

export function SlideInBox({
  children,
  delay = 0,
  distance = 22,
  direction = 'up',
  style,
}: SlideInBoxProps) {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const timer = setTimeout(() => {
      Animated.spring(progress, {
        toValue: 1,
        friction: 7,
        tension: 65,
        useNativeDriver: false,
      }).start();
    }, delay);
    return () => clearTimeout(timer);
  }, [delay, progress]);

  const translate = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [direction === 'left' ? -distance : distance, 0],
  });

  const transform =
    direction === 'up' ? [{ translateY: translate }] : [{ translateX: translate }];

  return (
    <Animated.View style={[{ opacity: progress, transform }, style]}>
      {children}
    </Animated.View>
  );
}