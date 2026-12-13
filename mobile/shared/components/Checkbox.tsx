import React, { forwardRef } from 'react';
import { StyleSheet, View, TouchableOpacity, ViewStyle, StyleProp, Text } from 'react-native';
import { Animated, Easing } from 'react-native';
import { useTheme } from '../ThemeContext';

interface CheckboxProps {
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
  size?: 'sm' | 'md' | 'lg';
  label?: string;
  labelPosition?: 'left' | 'right';
  style?: StyleProp<ViewStyle>;
  containerStyle?: ViewStyle;
  labelStyle?: any;
  onPress?: () => void;
}

const Checkbox = forwardRef<View, CheckboxProps>(
  (
    {
      value,
      onValueChange,
      disabled = false,
      size = 'md',
      label,
      labelPosition = 'right',
      style,
      containerStyle,
      labelStyle,
      onPress,
    },
    ref
  ) => {
    const theme = useTheme();

    const checkboxSizeStyles = {
      sm: { size: 18, borderWidth: 2, checkSize: 10 },
      md: { size: 22, borderWidth: 2, checkSize: 12 },
      lg: { size: 26, borderWidth: 2.5, checkSize: 14 },
    };

    const sizes = checkboxSizeStyles[size];
    const [scale, setScale] = React.useState(1);

    const handlePress = () => {
      if (!disabled) {
        // Scale animation
        Animated.sequence([
          Animated.timing(
            { current: { value: 1 } } as any,
            {
              toValue: 0.8,
              duration: 100,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }
          ),
          Animated.timing(
            { current: { value: 1 } } as any,
            {
              toValue: 1,
              duration: 100,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }
          ),
        ]).start();

        onValueChange?.(!value);
      }
    };

    const handlePress = () => {
      if (!disabled) {
        onValueChange?.(!value);
      }
    };

    const borderColor = value
      ? '#80D5CB'
      : 'rgba(255,255,255,0.3)';

    const backgroundColor = value
      ? '#80D5CB'
      : 'transparent';

    return (
      <TouchableOpacity
        ref={ref}
        disabled={disabled}
        onPress={handlePress}
        activeOpacity={0.85}
        style={[
          styles.container,
          {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
          },
          containerStyle,
        ]}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: value }}
        accessibilityLabel={label}
      >
        <View
          style={[
            styles.box,
            {
              width: 22,
              height: 22,
              borderRadius: 6,
              borderWidth: 2,
              borderColor: value ? '#80D5CB' : 'rgba(255,255,255,0.3)',
              backgroundColor: value ? '#80D5CB' : 'transparent',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            },
            style,
          ]}
        >
          {value && (
            <View
              style={[
                styles.checkmark,
                {
                  width: 12,
                  height: 12,
                  borderRadius: 6,
                  backgroundColor: '#003733',
                },
              ]}
            />
          )}
        </View>
        {label && (
          <Text
            style={[
              styles.label,
              {
                color: '#FFFFFF',
                fontSize: 14,
                fontWeight: '500',
                fontFamily: 'System',
              },
              labelStyle,
            ]}
          >
            {label}
          </Text>
        )}
      </TouchableOpacity>
    );
  }
);

Checkbox.displayName = 'Checkbox';

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  box: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  checkmark: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#003733',
  },
  label: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '500',
    fontFamily: 'System',
  },
});

export default Checkbox;