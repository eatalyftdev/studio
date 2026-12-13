import React, { forwardRef } from 'react';
import { StyleSheet, View, Text, TouchableOpacity, ViewStyle, StyleProp, ImageSourcePropType } from 'react-native';
import { useTheme } from '../ThemeContext';

export type ListItemVariant = 'default' | 'subtitle' | 'icon' | 'avatar' | 'two-line' | 'three-line';

interface ListItemProps {
  title: string;
  subtitle?: string;
  description?: string;
  leftIcon?: React.ReactNode;
  leftAvatar?: ImageSourcePropType;
  rightIcon?: React.ReactNode;
  rightText?: string;
  variant?: ListItemVariant;
  onPress?: () => void;
  disabled?: boolean;
  style?: ViewStyle;
  containerStyle?: ViewStyle;
  titleStyle?: any;
  subtitleStyle?: any;
  descriptionStyle?: any;
  inset?: boolean;
}

interface ListProps {
  children: React.ReactNode;
  style?: ViewStyle;
  divider?: boolean;
  dividerInset?: boolean;
}

const ListItem = forwardRef<View, ListItemProps>(
  (
    {
      title,
      subtitle,
      description,
      leftIcon,
      leftAvatar,
      rightIcon,
      rightText,
      variant = 'default',
      onPress,
      disabled = false,
      style,
      containerStyle,
      titleStyle,
      subtitleStyle,
      descriptionStyle,
      inset = false,
    },
    ref
  ) => {
    const theme = useTheme();

    const handlePress = () => {
      if (!disabled && onPress) onPress();
    };

    const getLayout = () => {
      switch (variant) {
        case 'subtitle':
          return styles.subtitleLayout;
        case 'icon':
          return styles.iconLayout;
        case 'avatar':
          return styles.avatarLayout;
        case 'two-line':
          return styles.twoLineLayout;
        case 'three-line':
          return styles.threeLineLayout;
        default:
          return styles.defaultLayout;
      }
    };

    const layout = getLayout();

    return (
      <TouchableOpacity
        ref={ref}
        disabled={disabled}
        onPress={handlePress}
        activeOpacity={0.85}
        style={[
          styles.container,
          containerStyle,
          {
            paddingLeft: inset ? 72 : 16,
            paddingRight: 16,
          },
        ]}
      >
        <View style={layout.main}>
          {(leftAvatar || leftIcon) && (
            <View style={styles.leftContainer}>
              {leftAvatar ? (
                <View style={styles.avatar}>
                  {/* Avatar would go here */}
                </View>
              ) : (
                <View style={styles.iconContainer}>{leftIcon}</View>
              )}
            </View>
          )}
          <View style={layout.content} style={styles.content}>
            <Text
              style={[
                styles.title,
                {
                  color: '#FFFFFF',
                },
                titleStyle,
              ]}
            >
              {title}
            </Text>
            {subtitle && (
              <Text
                style={[
                  styles.subtitle,
                  {
                    color: 'rgba(255,255,255,0.6)',
                  },
                  subtitleStyle,
                ]}
              >
                {subtitle}
              </Text>
            )}
            {description && (
              <Text
                style={[
                  styles.description,
                  {
                    color: 'rgba(255,255,255,0.5)',
                  },
                  descriptionStyle,
                ]}
              >
                {description}
              </Text>
            )}
          </View>
          {(rightIcon || rightText) && (
            <View style={styles.rightContainer}>
              {rightText && (
                <Text style={styles.rightText}>{rightText}</Text>
              )}
              {rightIcon}
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  }
);

ListItem.displayName = 'ListItem';

const List = ({ children, style, divider = true, dividerInset = true }: ListProps) => {
  const theme = useTheme();

  return (
    <View style={[styles.list, style]}>
      {React.Children.map(children, (child, index) => {
        if (!React.isValidElement(child)) return child;
        return React.cloneElement(child as React.ReactElement<any>, {
          divider: divider && index < React.Children.count(children) - 1,
          dividerInset,
        });
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  list: {
    backgroundColor: '#101414',
  },
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  leftContainer: {
    marginRight: 12,
    flexShrink: 0,
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#262B2A',
  },
  content: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  subtitle: {
    fontSize: 14,
    fontWeight: '400',
    color: 'rgba(255,255,255,0.6)',
  },
  description: {
    fontSize: 12,
    fontWeight: '400',
    color: 'rgba(255,255,255,0.5)',
  },
  rightContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginLeft: 12,
    flexShrink: 0,
  },
  rightText: {
    fontSize: 13,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.6)',
  },
  iconLayout: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarLayout: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  defaultLayout: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  subtitleLayout: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  twoLineLayout: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  threeLineLayout: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
});

export { List, ListItem };
export default { List, ListItem };