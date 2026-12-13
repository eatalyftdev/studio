import React, { forwardRef } from 'react';
import { StyleSheet, View, Text, ViewStyle, StyleProp } from 'react-native';
import { useTheme } from '../ThemeContext';

export type BadgeVariant = 'primary' | 'secondary' | 'success' | 'warning' | 'error' | 'neutral';
export type BadgeSize = 'sm' | 'md' | 'lg';

interface BadgeProps {
  children: React.ReactNode;
  variant?: BadgeVariant;
  size?: BadgeSize;
  dot?: boolean;
  style?: StyleProp<ViewStyle>;
  containerStyle?: ViewStyle;
}

const Badge = forwardRef<View, BadgeProps>(
  (
    {
      children,
      variant = 'neutral',
      size = 'md',
      dot = false,
      style,
      containerStyle,
    },
    ref
  ) => {
    const theme = useTheme();

    const variantStyles = {
      primary: {
        backgroundColor: theme.colors.primaryContainer,
        textColor: theme.colors.onPrimaryContainer,
      },
      secondary: {
        backgroundColor: theme.colors.secondaryContainer,
        textColor: theme.colors.onSecondaryContainer,
      },
      success: {
        backgroundColor: theme.colors.successContainer,
        textColor: theme.colors.onSuccessContainer,
      },
      warning: {
        backgroundColor: theme.colors.warningContainer,
        textColor: theme.colors.onWarningContainer,
      },
      error: {
        backgroundColor: theme.colors.errorContainer,
        textColor: theme.colors.onErrorContainer,
      },
      neutral: {
        backgroundColor: theme.colors.surfaceContainerHigh,
        textColor: theme.colors.onSurface,
      },
    };

    const badgeSizeStyles = {
      sm: {
        height: 18,
        paddingHorizontal: 8,
        fontSize: 10,
        borderRadius: 9,
        dotSize: 5,
        gap: 4,
      },
      md: {
        height: 22,
        paddingHorizontal: 10,
        fontSize: 11,
        borderRadius: 11,
        dotSize: 6,
        gap: 6,
      },
      lg: {
        height: 26,
        paddingHorizontal: 12,
        fontSize: 12,
        borderRadius: 13,
        dotSize: 7,
        gap: 8,
      },
    };

    const variantStyle = variantStyles[variant];
    const sizes = badgeSizeStyles[size];

    return (
      <View
        ref={ref}
        style={[
          styles.badge,
          {
            backgroundColor: variantStyle.backgroundColor,
            borderRadius: sizes.borderRadius,
            height: sizes.height,
            paddingHorizontal: sizes.paddingHorizontal || 10,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: sizes.gap || 4,
          },
          style,
        ]}
      >
        {dot && (
          <View
            style={{
              width: 6,
              height: 6,
              borderRadius: 3,
              backgroundColor: variant === 'neutral' ? '#FFFFFF' : 'currentColor',
            }}
          />
        )}
        <Text
          style={{
            color: variantStyle.textColor,
            fontSize: sizes.fontSize,
            fontWeight: '700',
            fontFamily: 'System',
            letterSpacing: 0.2,
            textTransform: 'uppercase',
          }}
        >
          {children}
        </Text>
      </View>
    );
  }
);

Badge.displayName = 'Badge';

const styles = StyleSheet.create({});

export default Badge;