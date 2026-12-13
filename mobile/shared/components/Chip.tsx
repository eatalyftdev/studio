import React, { forwardRef } from 'react';
import { StyleSheet, View, Text, TouchableOpacity, ViewStyle, StyleProp } from 'react-native';
import { useTheme } from '../ThemeContext';

export type ChipVariant = 'primary' | 'secondary' | 'outline' | 'filter';
export type ChipSize = 'sm' | 'md';

interface ChipProps {
  label: string;
  variant?: ChipVariant;
  size?: ChipSize;
  selected?: boolean;
  onPress?: () => void;
  onClose?: () => void;
  disabled?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  containerStyle?: ViewStyle;
}

const Chip = forwardRef<View, ChipProps>(
  (
    {
      label,
      variant = 'filter',
      size = 'md',
      selected = false,
      onPress,
      onClose,
      disabled = false,
      leftIcon,
      rightIcon,
      style,
      containerStyle,
    },
    ref
  ) => {
    const theme = useTheme();

    const chipVariantStyles = {
      primary: {
        backgroundColor: selected ? theme.colors.primaryContainer : theme.colors.surfaceContainerHigh,
        borderColor: theme.colors.primaryContainer,
        textColor: selected ? theme.colors.onPrimaryContainer : theme.colors.onSurface,
        borderWidth: selected ? 0 : 1.5,
      },
      secondary: {
        backgroundColor: selected ? theme.colors.secondaryContainer : theme.colors.surfaceContainerHigh,
        borderColor: theme.colors.secondaryContainer,
        textColor: selected ? theme.colors.onSecondaryContainer : theme.colors.onSurface,
        borderWidth: selected ? 0 : 1.5,
      },
      outline: {
        backgroundColor: 'transparent',
        borderColor: theme.colors.outline,
        textColor: theme.colors.onSurface,
        borderWidth: 1.5,
      },
      filter: {
        backgroundColor: selected ? theme.colors.primaryContainer : theme.colors.surfaceContainerHigh,
        borderColor: selected ? theme.colors.primaryContainer : theme.colors.outlineVariant,
        textColor: selected ? theme.colors.onPrimaryContainer : theme.colors.onSurfaceVariant,
        borderWidth: 1.5,
      },
    };

    const chipSizeStyles = {
      sm: {
        height: 28,
        paddingHorizontal: 10,
        fontSize: 11,
        borderRadius: 14,
        iconSize: 14,
        gap: 4,
      },
      md: {
        height: 36,
        paddingHorizontal: 14,
        fontSize: 13,
        borderRadius: 18,
        iconSize: 16,
        gap: 6,
      },
    };

    const variantStyle = chipVariantStyles[variant];
    const sizes = chipSizeStyles[size];

    const bgColor = selected
      ? variantStyle.backgroundColor
      : disabled
      ? 'rgba(255,255,255,0.04)'
      : variantStyle.backgroundColor;

    const borderColor = disabled
      ? 'rgba(255,255,255,0.08)'
      : variantStyle.borderColor;

    const textColor = disabled
      ? 'rgba(255,255,255,0.25)'
      : variantStyle.textColor;

    const handlePress = (e: any) => {
      if (!disabled && onPress) onPress();
    };

    return (
      <TouchableOpacity
        ref={ref}
        disabled={disabled}
        onPress={handlePress}
        activeOpacity={0.85}
        style={[
          styles.chip,
          {
            backgroundColor: bgColor,
            borderColor,
            borderWidth: 1.5,
            height: sizes.height,
            paddingHorizontal: sizes.paddingHorizontal,
            borderRadius: sizes.borderRadius,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: sizes.gap,
            opacity: disabled ? 0.5 : 1,
          },
          style,
        ]}
      >
        {leftIcon && <View style={styles.iconWrapper}>{leftIcon}</View>}
        <Text style={[
          styles.label,
          {
            color: textColor,
            fontSize: sizes.fontSize,
            fontWeight: selected || variant === 'primary' ? '600' : '500',
            fontFamily: 'System',
          },
        ]}>
          {label}
        </Text>
        {rightIcon && <View style={styles.iconWrapper}>{rightIcon}</View>}
        {onClose && (
          <TouchableOpacity
            onPress={(e) => { e.stopPropagation(); onClose?.(); }}
            style={styles.closeWrapper}
            hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
          >
            <Text style={styles.closeText}>✕</Text>
          </TouchableOpacity>
        )}
      </TouchableOpacity>
    );
  }
);

Chip.displayName = 'Chip';

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
  iconWrapper: {
    flex: 0,
  },
  closeWrapper: {
    padding: 2,
    marginLeft: 2,
  },
  closeText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  label: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
    fontFamily: 'System',
  },
});

export default Chip;