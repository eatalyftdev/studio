import React, { forwardRef } from 'react';
import { StyleSheet, View, TouchableOpacity, ViewStyle, StyleProp, TouchableOpacityProps } from 'react-native';
import { useTheme } from '../ThemeContext';

interface CardProps extends Omit<TouchableOpacityProps, 'style'> {
  variant?: 'elevated' | 'outlined' | 'filled' | 'glass';
  padding?: 'none' | 'sm' | 'md' | 'lg';
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
  onPress?: () => void;
}

const cardPaddingStyles = {
  none: 0,
  sm: 12,
  md: 16,
  lg: 24,
};

const Card = forwardRef<any, CardProps>(
  (
    {
      variant = 'elevated',
      padding = 'md',
      style,
      children,
      onPress,
      ...rest
    },
    ref
  ) => {
    const theme = useTheme();

    const variantStyles = {
      elevated: {
        backgroundColor: theme.colors.surfaceContainer,
        borderWidth: 0,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.15,
        shadowRadius: 8,
        elevation: 4,
      },
      outlined: {
        backgroundColor: theme.colors.surfaceContainer,
        borderWidth: 1.5,
        borderColor: theme.colors.outlineVariant,
        shadowColor: 'transparent',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0,
        shadowRadius: 0,
        elevation: 0,
      },
      filled: {
        backgroundColor: theme.colors.surfaceContainerHigh,
        borderWidth: 0,
        shadowColor: 'transparent',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0,
        shadowRadius: 0,
        elevation: 0,
      },
      glass: {
        backgroundColor: 'rgba(255,255,255,0.04)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.08)',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 8,
        elevation: 4,
      },
    };

    const variantStyle = variantStyles[variant];
    const paddingValue = cardPaddingStyles[padding];

    const handlePress = () => {
      if (onPress) onPress();
    };

    return (
      <TouchableOpacity
        ref={ref}
        activeOpacity={0.9}
        onPress={handlePress}
        style={[
          styles.card,
          {
            backgroundColor: variantStyle.backgroundColor,
            borderWidth: variantStyle.borderWidth,
            borderColor: (variantStyle as any).borderColor,
            borderRadius: 16,
            padding: paddingValue,
            shadowColor: variantStyle.shadowColor,
            shadowOffset: variantStyle.shadowOffset,
            shadowOpacity: variantStyle.shadowOpacity,
            shadowRadius: variantStyle.shadowRadius,
            elevation: variantStyle.elevation,
          },
          style,
        ]}
        {...rest}
      >
        {children}
      </TouchableOpacity>
    );
  }
);

Card.displayName = 'Card';

const styles = StyleSheet.create({
  card: {
    overflow: 'hidden',
  },
});

export default Card;