import React, { forwardRef } from 'react';
import { StyleSheet, View, Text, TextInput, TextInputProps, TextStyle, ViewStyle } from 'react-native';
import { useTheme } from '../ThemeContext';

interface InputProps extends Omit<TextInputProps, 'style'> {
  label?: string;
  error?: string;
  helperText?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  style?: ViewStyle;
  labelStyle?: TextStyle;
  inputStyle?: TextStyle;
  containerStyle?: ViewStyle;
  errorStyle?: TextStyle;
  helperTextStyle?: TextStyle;
}

const Input = forwardRef<TextInput, InputProps>(
  (
    {
      label,
      error,
      helperText,
      leftIcon,
      rightIcon,
      style,
      labelStyle,
      inputStyle,
      containerStyle,
      errorStyle,
      helperTextStyle,
      ...rest
    },
    ref
  ) => {
    const theme = useTheme();
    const hasError = !!error;

    return (
      <View style={[styles.container, containerStyle]}>
        {label && (
          <Text style={[styles.label, labelStyle]}>{label}</Text>
        )}
        <View
          style={[
            styles.inputWrapper,
            {
              backgroundColor: theme.colors.surfaceContainer,
              borderColor: error ? theme.colors.error : theme.colors.outlineVariant,
              borderWidth: error ? 2 : 1.5,
            },
            containerStyle,
          ]}
        >
          {leftIcon && (
            <View style={styles.iconWrapper}>
              {leftIcon}
            </View>
          )}
          <TextInput
            ref={ref}
            {...rest}
            style={[
              styles.input,
              {
                color: theme.colors.onSurface,
                placeholderTextColor: theme.colors.onSurfaceVariant,
                backgroundColor: 'transparent',
              },
              inputStyle,
            ]}
            placeholderTextColor={theme.colors.onSurfaceVariant}
            selectionColor={theme.colors.primary}
            {...rest}
          />
          {rightIcon && (
            <View style={styles.iconWrapper}>
              {rightIcon}
            </View>
          )}
        </View>
        {error && (
          <Text
            style={[
              styles.errorText,
              {
                color: theme.colors.error,
              },
              errorStyle,
            ]}
          >
            {error}
          </Text>
        )}
        {!error && helperText && (
          <Text
            style={[
              styles.helperText,
              {
                color: theme.colors.onSurfaceVariant,
              },
              helperTextStyle,
            ]}
          >
            {helperText}
          </Text>
        )}
      </View>
    );
  }
);

Input.displayName = 'Input';

const styles = StyleSheet.create({
  container: {
    gap: 8,
    width: '100%',
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.4,
    marginBottom: 6,
    textTransform: 'uppercase',
    color: '#BDC9C6',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1C2020',
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 14,
    minHeight: 52,
  },
  iconWrapper: {
    paddingHorizontal: 4,
  },
  input: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 15,
    paddingVertical: 12,
    paddingHorizontal: 0,
  },
  errorText: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 4,
    marginLeft: 2,
  },
  helperText: {
    fontSize: 11,
    fontWeight: '400',
    marginTop: 4,
    marginLeft: 2,
  },
});

export default Input;