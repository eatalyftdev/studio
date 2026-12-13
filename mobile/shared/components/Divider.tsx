import React, { forwardRef } from 'react';
import { StyleSheet, View, ViewStyle, StyleProp } from 'react-native';
import { useTheme } from '../ThemeContext';

export type DividerOrientation = 'horizontal' | 'vertical';
export type DividerVariant = 'solid' | 'dashed' | 'dotted';

interface DividerProps {
  orientation?: DividerOrientation;
  variant?: DividerVariant;
  thickness?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
  insetStart?: number;
  insetEnd?: number;
}

const Divider = forwardRef<View, DividerProps>(
  (
    {
      orientation = 'horizontal',
      variant = 'solid',
      thickness = 1,
      color,
      style,
      insetStart = 0,
      insetEnd = 0,
    },
    ref
  ) => {
    const theme = useTheme();
    const dividerColor = color || 'rgba(255,255,255,0.12)';

    // For dashed/dotted variants, we'll use a solid border with opacity
    // as React Native View doesn't support borderStyle dashed/dotted
    const isSolid = variant === 'solid';
    const borderStyle = isSolid ? 'solid' : 'solid'; // RN View only supports solid

    if (orientation === 'horizontal') {
      return (
        <View
          ref={ref}
          style={[
            styles.horizontal,
            {
              borderBottomWidth: thickness,
              borderBottomColor: variant === 'solid' ? dividerColor : `${dividerColor}80`,
              marginLeft: insetStart,
              marginRight: insetEnd,
              opacity: isSolid ? 1 : 0.6,
            },
            style,
          ]}
        />
      );
    }

    return (
      <View
        ref={ref}
        style={[
          styles.vertical,
          {
            borderLeftWidth: thickness,
            borderLeftColor: variant === 'solid' ? dividerColor : `${dividerColor}80`,
            marginTop: insetStart,
            marginBottom: insetEnd,
            opacity: isSolid ? 1 : 0.6,
          },
          style,
        ]}
      />
    );
  }
);

Divider.displayName = 'Divider';

const styles = StyleSheet.create({
  horizontal: {
    width: '100%',
  },
  vertical: {
    height: '100%',
  },
});

export default Divider;