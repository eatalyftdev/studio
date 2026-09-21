/**
 * @eatalyft/ui Button — animated pressable (Reanimated).
 * Web MotionButton language ported: press scale 0.97, 44px min target,
 * width-locked loading spinner, success morph, error shake, disabled = no
 * motion, reduced-motion respected via prop (wired to system setting).
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityProps,
  ActivityIndicator,
  GestureResponderEvent,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { tokens } from './tokens';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'destructive' | 'success';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends AccessibilityProps {
  title: string;
  onPress: (e: GestureResponderEvent) => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  success?: boolean;
  errorKey?: string | number;
  disabled?: boolean;
  reduceMotion?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  testID?: string;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const HEIGHTS: Record<ButtonSize, number> = { sm: 40, md: 44, lg: 52 };

export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  success = false,
  errorKey,
  disabled = false,
  reduceMotion = false,
  style,
  textStyle,
  testID,
  ...a11y
}: ButtonProps): React.JSX.Element {
  const scale = useSharedValue(1);
  const shakeX = useSharedValue(0);
  const prevErrorKey = useRef(errorKey);
  const [measuredWidth, setMeasuredWidth] = useState<number | undefined>(undefined);

  useEffect(() => {
    if (errorKey !== undefined && errorKey !== prevErrorKey.current && !reduceMotion && !disabled) {
      prevErrorKey.current = errorKey;
      shakeX.value = withTiming(0, { duration: 0 });
      shakeX.value = withTiming(-5, { duration: 40 }, () => {
        shakeX.value = withTiming(5, { duration: 40 }, () => {
          shakeX.value = withTiming(0, { duration: 80 });
        });
      });
    }
  }, [errorKey, reduceMotion, disabled, shakeX]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }, { translateX: shakeX.value }],
  }));

  const h = HEIGHTS[size];
  const colors = {
    primary: { bg: tokens.brand.DEFAULT, fg: tokens.brand.fg },
    secondary: { bg: '#E4E4E7', fg: '#0A0A0A' },
    outline: { bg: 'transparent', fg: tokens.brand.DEFAULT },
    ghost: { bg: 'transparent', fg: tokens.text.light },
    destructive: { bg: tokens.error.light, fg: '#FFFFFF' },
    success: { bg: tokens.success.light, fg: '#FFFFFF' },
  }[variant];

  return (
    <AnimatedPressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      accessibilityLabel={title}
      disabled={disabled || loading}
      onPress={onPress}
      onPressIn={() => {
        if (!reduceMotion && !disabled && !loading) scale.value = withSpring(0.97, { damping: 20, stiffness: 500 });
      }}
      onPressOut={() => {
        scale.value = withSpring(1, { damping: 20, stiffness: 500 });
      }}
      style={[
        styles.base,
        { minHeight: Math.max(h, 44), backgroundColor: colors.bg, width: measuredWidth },
        variant === 'outline' && { borderWidth: 1, borderColor: tokens.brand.DEFAULT },
        disabled && { opacity: 0.5 },
        animatedStyle,
        style,
      ]}
      {...a11y}
    >
      {/* Sizer locks width so the spinner never makes the label jump. */}
      <View
        style={styles.sizer}
        onLayout={(e) => {
          if (measuredWidth === undefined) setMeasuredWidth(e.nativeEvent.layout.width);
        }}
      >
        <Text style={[styles.text, { color: colors.fg }, textStyle]}>{title}</Text>
      </View>
      <View style={styles.overlay}>
        {loading && <ActivityIndicator size="small" color={colors.fg} style={styles.spinner} />}
        <Text style={[styles.text, { color: colors.fg }, textStyle]}>{success ? '✓ ' : ''}{title}</Text>
      </View>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    overflow: 'hidden',
  },
  sizer: {
    opacity: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },
  overlay: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
  },
  text: {
    fontSize: 15,
    fontWeight: '600',
    fontFamily: 'Poppins',
  },
  spinner: {
    marginRight: 8,
  },
});

export { tokens };
