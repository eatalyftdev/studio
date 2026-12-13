import React, { forwardRef } from 'react';
import { StyleSheet, View, TouchableOpacity, ViewStyle, StyleProp, Text } from 'react-native';
import { Animated, Easing } from 'react-native';
import { useTheme } from '../ThemeContext';

interface RadioOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface RadioGroupProps {
  options: RadioOption[];
  value: string;
  onValueChange: (value: string) => void;
  disabled?: boolean;
  direction?: 'row' | 'column';
  style?: StyleProp<ViewStyle>;
  labelStyle?: any;
  itemStyle?: ViewStyle;
}

const RadioGroup = ({ options, value, onValueChange, disabled = false, direction = 'column', style, labelStyle, itemStyle }: RadioGroupProps) => {
  const theme = useTheme();

  return (
    <View style={[styles.container, { flexDirection: direction }, style]}>
      {options.map((option) => (
        <RadioItem
          key={option.value}
          value={option.value}
          label={option.label}
          checked={value === option.value}
          disabled={disabled || option.disabled}
          onPress={() => onValueChange(option.value)}
          labelStyle={labelStyle}
          itemStyle={itemStyle}
        />
      ))}
    </View>
  );
};

interface RadioItemProps {
  value: string;
  label: string;
  checked: boolean;
  disabled?: boolean;
  onPress: () => void;
  labelStyle?: any;
  itemStyle?: ViewStyle;
}

const RadioItem = ({ value, label, checked, disabled = false, onPress, labelStyle, itemStyle }: RadioItemProps) => {
  const theme = useTheme();

  const handlePress = () => {
    if (!disabled) {
      onPress();
    }
  };

  return (
    <TouchableOpacity
      disabled={disabled}
      onPress={handlePress}
      activeOpacity={0.85}
      style={[
        styles.radioItem,
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          paddingVertical: 8,
          paddingHorizontal: 4,
        },
        itemStyle,
      ]}
      onPress={handlePress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
    >
      <View
        style={[
          styles.radioOuter,
          {
            width: 22,
            height: 22,
            borderRadius: 11,
            borderWidth: 2,
            borderColor: '#80D5CB',
            backgroundColor: 'transparent',
            alignItems: 'center',
            justifyContent: 'center',
          },
        ]}
      >
        {(() => {
          if (checked) {
            return (
              <View
                style={[
                  styles.radioInner,
                  {
                    width: 12,
                    height: 12,
                    borderRadius: 6,
                    backgroundColor: '#80D5CB',
                  },
                ]}
              />
            );
          }
          return null;
        })()}
      </View>
      <Text
        style={[
          styles.radioLabel,
          {
            color: '#FFFFFF',
            fontSize: 14,
            fontWeight: '500',
            fontFamily: 'System',
          },
        ]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'column',
    gap: 4,
  },
  radioItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#80D5CB',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  radioInner: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#80D5CB',
  },
  radioLabel: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '500',
    fontFamily: 'System',
  },
});

export { RadioGroup };
export default RadioGroup;