import { useEffect, useRef } from 'react';
import { Animated, StyleProp, ViewStyle, View } from 'react-native';
import { Easing } from 'react-native';
import { EataTokens } from '@theme/tokens';

type Props = {
  width?: number | string;
  height?: number | string;
  radius?: number;
  style?: StyleProp<ViewStyle>;
};

export function Skeleton({ width = '100%', height = 16, radius = EataTokens.radius.sm, style }: Props) {
  const opacity = useRef(new Animated.Value(0.5)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.5, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    <Animated.View
      style={[
        { 
          width: width as any, 
          height: height as any, 
          borderRadius: radius, 
          backgroundColor: EataTokens.colors.dark.surfaceContainerHigh,
          opacity 
        },
        style,
      ]}
    />
  );
}

export function SkeletonRow({ count = 3 }: { count?: number }) {
  return (
    <View style={{ gap: EataTokens.spacing.gutterLg, paddingHorizontal: EataTokens.spacing.pageMargin, paddingVertical: EataTokens.spacing.gutterMd }}>
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={{ gap: EataTokens.spacing.gutterSm }}>
          <Skeleton width="60%" height={14} />
          <Skeleton width="100%" height={12} />
          <Skeleton width="40%" height={12} />
        </View>
      ))}
    </View>
  );
}