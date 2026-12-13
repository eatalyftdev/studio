import React, { forwardRef } from 'react';
import { StyleSheet, TouchableOpacity, Text, View, ViewStyle, StyleProp, TouchableOpacityProps, ActivityIndicator } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Easing } from 'react-native';
import { useTheme } from '../ThemeContext';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends Omit<TouchableOpacityProps, 'style'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  loadingColor?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
  haptic?: 'light' | 'medium' | 'heavy' | 'selection' | 'none';
  children: React.ReactNode;
}

const buttonVariantStyles = (theme: ReturnType<typeof useTheme>) => ({
  primary: {
    backgroundColor: theme.colors.primaryContainer,
    borderColor: theme.colors.primaryContainer,
    textColor: theme.colors.onPrimaryContainer,
  },
  secondary: {
    backgroundColor: theme.colors.secondaryContainer,
    borderColor: theme.colors.secondaryContainer,
    textColor: theme.colors.onSecondaryContainer,
  },
  outline: {
    backgroundColor: 'transparent',
    borderColor: theme.colors.outline,
    textColor: theme.colors.onSurface,
  },
  ghost: {
    backgroundColor: 'transparent',
    borderColor: 'transparent',
    textColor: theme.colors.primary,
  },
  danger: {
    backgroundColor: theme.colors.errorContainer,
    borderColor: theme.colors.errorContainer,
    textColor: theme.colors.onErrorContainer,
  },
});

const buttonSizeStyles = {
  sm: {
    height: 36,
    paddingHorizontal: 12,
    fontSize: 12,
    borderRadius: 20,
    iconSize: 16,
  },
  md: {
    height: 48,
    paddingHorizontal: 24,
    fontSize: 14,
    borderRadius: 9999,
    iconSize: 20,
  },
  lg: {
    height: 56,
    paddingHorizontal: 32,
    fontSize: 16,
    borderRadius: 9999,
    iconSize: 24,
  },
};

const Button = forwardRef<View, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      loading = false,
      loadingColor,
      leftIcon,
      rightIcon,
      fullWidth = false,
      style,
      haptic = 'light',
      children,
      disabled,
      onPress,
      ...rest
    },
    ref
  ) => {
    const theme = useTheme();
    const variants = buttonVariantStyles(theme);
    const sizes = buttonSizeStyles[size];
    const selectedVariant = variants[variant];

    const handlePress = (e: any) => {
      if (loading || disabled) return;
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

    const bgColor = loading ? `${selectedVariant.backgroundColor}80` : selectedVariant.backgroundColor;
    const borderColor = selectedVariant.borderColor;

    return (
      <TouchableOpacity
        ref={ref}
        {...rest}
        disabled={disabled || loading}
        onPress={handlePress}
        activeOpacity={0.85}
        style={[
          styles.button,
          {
            backgroundColor: bgColor,
            borderColor,
            borderWidth: selectedVariant.borderColor !== 'transparent' ? 1.5 : 0,
            height: sizes.height,
            paddingHorizontal: sizes.paddingHorizontal,
            borderRadius: sizes.borderRadius,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            ...(fullWidth ? { width: '100%' } : {}),
          },
          style,
        ]}
      >
        {loading ? (
          <ActivityIndicator
            color={loadingColor || theme.colors.onPrimaryContainer}
            size="small"
          />
        ) : (
          <>
            {leftIcon && <View style={{ marginRight: 4 }}>{leftIcon}</View>}
            <Text
              style={{
                color: selectedVariant.textColor,
                fontSize: sizes.fontSize,
                fontWeight: '600',
                fontFamily: 'System',
                letterSpacing: 0.3,
              }}
            >
              {children}
            </Text>
            {rightIcon && <View style={{ marginLeft: 4 }}>{rightIcon}</View>}
          </>
        )}
      </TouchableOpacity>
    );
  }
);

Button.displayName = 'Button';

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default Button;