import React, { forwardRef } from 'react';
import { StyleSheet, View, Text, ViewStyle, StyleProp, ActivityIndicator } from 'react-native';
import { Animated, Easing } from 'react-native';
import { useTheme } from '../ThemeContext';

export type ProgressVariant = 'bar' | 'circular' | 'dots' | 'spinner';
export type ProgressSize = 'sm' | 'md' | 'lg';

interface ProgressProps {
  progress?: number; // 0-1 for determinate, undefined for indeterminate
  variant?: ProgressVariant;
  size?: ProgressSize;
  color?: string;
  trackColor?: string;
  style?: StyleProp<ViewStyle>;
  animated?: boolean;
  showLabel?: boolean;
  label?: string;
}

const Progress = forwardRef<View, ProgressProps>(
  (
    {
      progress,
      variant = 'bar',
      size = 'md',
      color,
      trackColor,
      style,
      animated = true,
      showLabel = false,
      label,
    },
    ref
  ) => {
    const theme = useTheme();

    const progressSizeStyles = {
      sm: { height: 4, borderRadius: 2, strokeWidth: 3, spinnerSize: 20 },
      md: { height: 6, borderRadius: 3, strokeWidth: 4, spinnerSize: 28 },
      lg: { height: 8, borderRadius: 4, strokeWidth: 5, spinnerSize: 40 },
    };

    const sizes = progressSizeStyles[size];
    const progressColor = color || '#80D5CB';
    const trackBg = trackColor || 'rgba(255,255,255,0.12)';

    const progressValue = React.useRef(new Animated.Value(progress ?? 0)).current;

    React.useEffect(() => {
      if (progress !== undefined && animated) {
        Animated.timing(progressValue, {
          toValue: progress,
          duration: 300,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start();
      } else if (progress !== undefined) {
        progressValue.setValue(progress);
      }
    }, [progress, animated, progressValue]);

    if (variant === 'bar') {
      return (
        <View ref={ref} style={[styles.barContainer, { gap: 8 }, style]}>
          <Animated.View
            style={[
              styles.barTrack,
              {
                height: sizes.height,
                borderRadius: sizes.borderRadius,
                backgroundColor: trackBg,
              },
            ]}
          >
            <Animated.View
              style={[
                styles.barFill,
                {
                  height: '100%',
                  borderRadius: sizes.borderRadius,
                  backgroundColor: progressColor,
                  transform: [{ scaleX: progressValue }],
                },
              ]}
            />
          </Animated.View>
          {showLabel && label && (
            <Text style={styles.label}>{label}</Text>
          )}
        </View>
      );
    }

    if (variant === 'circular') {
      const circleSize = size === 'sm' ? 32 : size === 'md' ? 48 : 64;
      const strokeWidth = 4;
      const radius = (circleSize - 4) / 2;
      const circumference = 2 * Math.PI * radius;

      return (
        <View ref={ref} style={[styles.circularContainer, { width: circleSize, height: circleSize }, style]}>
          <View style={styles.circularTrack}>
            <Animated.View
              style={[
                styles.circularProgress,
                {
                  width: circleSize,
                  height: circleSize,
                  borderRadius: circleSize / 2,
                  borderWidth: 4,
                  borderColor: progressColor,
                  borderStyle: 'solid',
                },
              ]}
            />
          </View>
          {showLabel && label && <Text style={styles.circularLabel}>{label}</Text>}
        </View>
      );
    }

    if (variant === 'dots') {
      const dotSize = size === 'sm' ? 6 : size === 'md' ? 8 : 12;
      const dotRadius = size === 'sm' ? 3 : size === 'md' ? 4 : 6;

      return (
        <View ref={ref} style={[styles.dotsContainer, { gap: 6 }, style]}>
          {Array.from({ length: 3 }).map((_, i) => (
            <View
              key={i}
              style={[
                styles.dot,
                {
                  width: dotSize,
                  height: dotSize,
                  backgroundColor: progressColor,
                  borderRadius: dotRadius,
                },
              ]}
            />
          ))}
        </View>
      );
    }

    // spinner variant
    return (
      <View ref={ref} style={[styles.spinnerContainer, style]}>
        <ActivityIndicator
          size={size === 'sm' ? 'small' : 'large'}
          color={progressColor}
        />
      </View>
    );
  }
);

Progress.displayName = 'Progress';

const styles = StyleSheet.create({
  barContainer: {
    gap: 6,
  },
  barTrack: {
    borderRadius: 9999,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 9999,
  },
  label: {
    fontSize: 12,
    fontWeight: '500',
    color: '#BDC9C6',
    fontFamily: 'System',
  },
  circularContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  circularTrack: {
    position: 'relative',
  },
  circularProgress: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  circularLabel: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: [{ translateX: -50 }, { translateY: -50 }],
    fontSize: 12,
    fontWeight: '600',
    color: '#FFFFFF',
    fontFamily: 'System',
  },
  dotsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    borderRadius: 9999,
  },
  spinnerContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
});

export default Progress;