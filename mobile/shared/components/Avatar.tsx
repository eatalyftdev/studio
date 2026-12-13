import React, { forwardRef, useRef } from 'react';
import { StyleSheet, View, Text, Image, ViewStyle, StyleProp, ImageSourcePropType } from 'react-native';
import { useTheme } from '../ThemeContext';

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'xxl';

interface AvatarProps {
  source?: ImageSourcePropType;
  name?: string;
  size?: AvatarSize;
  shape?: 'circle' | 'square';
  status?: 'online' | 'offline' | 'busy' | 'away';
  style?: StyleProp<ViewStyle>;
  containerStyle?: ViewStyle;
  fallbackColor?: string;
  fallbackTextColor?: string;
}

const avatarSizeStyles = {
  xs: { width: 24, height: 24, fontSize: 10, statusSize: 8, statusOffset: -2, borderRadius: 12 },
  sm: { width: 32, height: 32, fontSize: 12, statusSize: 10, statusOffset: -2, borderRadius: 16 },
  md: { width: 40, height: 40, fontSize: 14, statusSize: 12, statusOffset: -3, borderRadius: 20 },
  lg: { width: 56, height: 56, fontSize: 18, statusSize: 14, statusOffset: -4, borderRadius: 28 },
  xl: { width: 72, height: 72, fontSize: 18, statusSize: 16, statusOffset: -4, borderRadius: 36 },
  xxl: { width: 96, height: 96, fontSize: 24, statusSize: 18, statusOffset: -5, borderRadius: 48 },
};

const Avatar = forwardRef<View, AvatarProps>(
  (
    {
      source,
      name,
      size = 'md',
      shape = 'circle',
      status,
      style,
      containerStyle,
      fallbackColor,
      fallbackTextColor,
    },
    ref
  ) => {
    const theme = useTheme();
    const sizes = avatarSizeStyles[size];

    const getInitials = (fullName: string) => {
      const parts = fullName.trim().split(/\s+/);
      if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    };

    const fallbackBg = fallbackColor || '#889391';
    const fallbackText = fallbackTextColor || '#FFFFFF';

    return (
      <View
        ref={ref}
        style={[
          styles.container,
          {
            width: sizes.width,
            height: sizes.height,
            borderRadius: sizes.borderRadius,
            backgroundColor: fallbackBg,
          },
          containerStyle,
        ]}
      >
        {source ? (
          <Image
            source={source}
            style={[
              styles.image,
              {
                width: sizes.width,
                height: sizes.height,
                borderRadius: sizes.borderRadius,
              },
            ]}
          />
        ) : (
          <Text
            style={[
              styles.fallbackText,
              {
                fontSize: sizes.fontSize,
                fontWeight: '700',
                color: fallbackText,
                fontFamily: 'System',
              },
            ]}
          >
            {name ? getInitials(name) : '?'}
          </Text>
        )}
        {status && (
          <View
            style={[
              styles.statusBadge,
              {
                width: sizes.statusSize,
                height: sizes.statusSize,
                bottom: sizes.statusOffset,
                right: sizes.statusOffset,
              },
            ]}
          >
            <View
              style={[
                styles.statusDot,
                {
                  width: sizes.statusSize - 2,
                  height: sizes.statusSize - 2,
                  backgroundColor:
                    status === 'online'
                      ? '#15803D'
                      : status === 'busy'
                      ? '#B45309'
                      : status === 'away'
                      ? '#B45309'
                      : '#889391',
                },
              ]}
            />
          </View>
        )}
      </View>
    );
  }
);

Avatar.displayName = 'Avatar';

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    overflow: 'hidden',
    flexShrink: 0,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  fallbackText: {
    textAlign: 'center',
  },
  statusBadge: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: '#101414',
    borderRadius: 9999,
  },
  statusDot: {
    borderRadius: 9999,
  },
});

export default Avatar;