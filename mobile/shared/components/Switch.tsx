import React, { forwardRef } from 'react';
import { StyleSheet, View, TouchableOpacity, ViewStyle, StyleProp } from 'react-native';
import { Animated, Easing } from 'react-native';
import { useTheme } from '../ThemeContext';

interface SwitchProps {
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
  size?: 'sm' | 'md' | 'lg';
  style?: StyleProp<ViewStyle>;
  trackColor?: { true: string; false: string };
  thumbColor?: { true: string; false: string };
  onPress?: () => void;
}

const Switch = forwardRef<View, SwitchProps>(
  (
    {
      value,
      onValueChange,
      disabled = false,
      size = 'md',
      style,
      trackColor,
      thumbColor,
      onPress,
    },
    ref
  ) => {
    const theme = useTheme();

    const switchSizeStyles = {
      sm: { width: 36, height: 20, thumbSize: 16, padding: 2 },
      md: { width: 52, height: 28, thumbSize: 22, padding: 3 },
      lg: { width: 68, height: 36, thumbSize: 28, padding: 4 },
    };

    const sizes = switchSizeStyles[size];
    const translateX = React.useRef(new Animated.Value(value ? sizes.width - sizes.thumbSize - 4 : 4)).current;

    React.useEffect(() => {
      Animated.timing(translateX, {
        toValue: value ? sizes.width - sizes.thumbSize - 4 : 4,
        duration: 200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    }, [value, sizes.width, sizes.thumbSize, translateX]);

    const handlePress = () => {
      if (!disabled) {
        onValueChange(!value);
      }
    };

    const trackBg = value
      ? '#80D5CB'
      : 'rgba(255,255,255,0.12)';

    const thumbBg = '#FFFFFF';

    return (
      <TouchableOpacity
        ref={ref}
        disabled={disabled}
        onPress={handlePress}
        style={[
          styles.container,
          {
            width: sizes.width,
            height: sizes.height,
            borderRadius: sizes.height / 2,
            backgroundColor: trackBg,
            borderWidth: 0,
          },
          style,
        ]}
        activeOpacity={0.85}
        accessibilityRole="switch"
        accessibilityState={{ checked: value }}
        accessibilityLabel="Toggle switch"
      >
        <Animated.View
          style={[
            styles.thumb,
            {
              width: sizes.thumbSize,
              height: sizes.thumbSize,
              borderRadius: sizes.thumbSize / 2,
              backgroundColor: '#FFFFFF',
              transform: [{ translateX }],
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.2,
              shadowRadius: 4,
              elevation: 2,
            },
          ]}
        />
      </TouchableOpacity>
    );
  }
);

Switch.displayName = 'Switch';

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumb: {
    borderRadius: 9999,
  },
});

export default Switch;