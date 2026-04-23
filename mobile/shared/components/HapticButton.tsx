import { useRef } from 'react';
import { Animated, Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';

type Variant = 'primary' | 'secondary' | 'subtle';

type Props = Omit<PressableProps, 'style'> & {
  haptic?: 'light' | 'medium' | 'heavy' | 'selection' | 'none';
  scale?: number;
  style?: StyleProp<ViewStyle>;
};

export function HapticButton({ haptic = 'light', scale = 0.96, style, onPressIn, onPressOut, onPress, children, ...rest }: Props) {
  const s = useRef(new Animated.Value(1)).current;

  const handleIn = (e: any) => {
    Animated.spring(s, { toValue: scale, useNativeDriver: true, speed: 40, bounciness: 0 }).start();
    onPressIn?.(e);
  };
  const handleOut = (e: any) => {
    Animated.spring(s, { toValue: 1, useNativeDriver: true, speed: 30, bounciness: 4 }).start();
    onPressOut?.(e);
  };
  const handlePress = (e: any) => {
    if (haptic !== 'none') {
      const map = {
        light: Haptics.ImpactFeedbackStyle.Light,
        medium: Haptics.ImpactFeedbackStyle.Medium,
        heavy: Haptics.ImpactFeedbackStyle.Heavy,
      } as const;
      if (haptic === 'selection') Haptics.selectionAsync();
      else Haptics.impactAsync(map[haptic]);
    }
    onPress?.(e);
  };

  return (
    <Animated.View style={[{ transform: [{ scale: s }] }, style]}>
      <Pressable {...rest} onPress={handlePress} onPressIn={handleIn} onPressOut={handleOut}>
        {children as any}
      </Pressable>
    </Animated.View>
  );
}
