import { useRef } from 'react';
import { Animated, Pressable, PressableProps, StyleProp, ViewStyle, ActivityIndicator } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Easing } from 'react-native';
import { EataTokens } from '@theme/tokens';

type Props = Omit<PressableProps, 'style'> & {
  haptic?: 'light' | 'medium' | 'heavy' | 'selection' | 'none';
  scale?: number;
  style?: StyleProp<ViewStyle>;
  loading?: boolean;
  loadingColor?: string;
};

export function HapticButton({ 
  haptic = 'light', 
  scale = 0.96, 
  style, 
  onPressIn, 
  onPressOut, 
  onPress, 
  children, 
  loading = false, 
  loadingColor = EataTokens.colors.dark.onPrimary,
  ...rest 
}: Props) {
  const s = useRef(new Animated.Value(1)).current;

  const handleIn = (e: any) => {
    Animated.timing(s, {
      toValue: scale,
      duration: EataTokens.motion.duration.stateChange,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
    onPressIn?.(e);
  };
  const handleOut = (e: any) => {
    Animated.timing(s, {
      toValue: 1,
      duration: EataTokens.motion.duration.stateChange,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
    onPressOut?.(e);
  };
  const handlePress = (e: any) => {
    if (loading) return;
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
      <Pressable {...rest} onPress={handlePress} onPressIn={handleIn} onPressOut={handleOut} disabled={loading}>
        {loading ? (
          <ActivityIndicator color={loadingColor} size="small" />
        ) : (
          children
        )}
      </Pressable>
    </Animated.View>
  );
}