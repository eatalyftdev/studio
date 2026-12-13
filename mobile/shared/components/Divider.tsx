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

    const variantStyles = {
      solid: { borderStyle: 'solid' as const },
      dashed: { borderStyle: 'dashed' as const },
      dotted: { borderStyle: 'dotted' as const },
    };

    if (orientation === 'horizontal') {
      return (
        <View
          ref={ref}
          style={[
            styles.horizontal,
            {
              borderBottomWidth: thickness,
              borderBottomColor: dividerColor,
              borderBottomStyle: variantStyles[variant].borderStyle,
              marginLeft: insetStart,
              marginRight: insetEnd,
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
            borderLeftColor: dividerColor,
            borderLeftStyle: variantStyles[variant].borderStyle,
            marginTop: insetStart,
            marginBottom: insetEnd,
          },
          style,
        ]}
      />
    );
  }
);

Divider.displayName = 'Divider';

const variantStyles = {
  solid: { borderStyle: 'solid' as const },
  dashed: { borderStyle: 'dashed' as const },
  dotted: { borderStyle: 'dotted' as const },
};

const styles = StyleSheet.create({
  horizontal: {
    width: '100%',
  },
  vertical: {
    height: '100%',
  },
});

export default Divider;