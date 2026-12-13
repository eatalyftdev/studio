import React, { useEffect, useRef } from 'react';
import {
  Animated,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Easing } from 'react-native';
import { EataTokens } from '../../theme/tokens';

export function triggerErrorFeedback() {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
}

export function triggerTapFeedback() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

interface ErrorBannerProps {
  message: string | null;
  onDismiss?: () => void;
}

export function ErrorBanner({ message, onDismiss }: ErrorBannerProps) {
  const shakeX = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!message) {
      opacity.setValue(0);
      return;
    }
    triggerErrorFeedback();
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: EataTokens.motion.duration.stateChange, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.sequence([
        Animated.timing(shakeX, { toValue: -9, duration: 55, useNativeDriver: true }),
        Animated.timing(shakeX, { toValue: 9, duration: 55, useNativeDriver: true }),
        Animated.timing(shakeX, { toValue: -6, duration: 55, useNativeDriver: true }),
        Animated.timing(shakeX, { toValue: 6, duration: 55, useNativeDriver: true }),
        Animated.timing(shakeX, { toValue: 0, duration: 55, useNativeDriver: true }),
      ]),
    ]).start();
  }, [message, opacity, shakeX]);

  if (!message) return null;

  return (
    <Animated.View
      style={[
        styles.banner,
        { opacity, transform: [{ translateX: shakeX }] },
      ]}
    >
      <View style={styles.dot} />
      <Text style={styles.bannerText}>{message}</Text>
      {onDismiss && (
        <TouchableOpacity onPress={onDismiss} hitSlop={10} style={styles.dismissBtn}>
          <Text style={styles.dismissText}>✕</Text>
        </TouchableOpacity>
      )}
    </Animated.View>
  );
}

interface FintechInputProps extends TextInputProps {
  label?: string;
  hasError?: boolean;
  errorMessage?: string | null;
  rightElement?: React.ReactNode;
  placeholder?: string;
}

export function FintechInput({
  label,
  hasError,
  errorMessage,
  rightElement,
  style,
  ...rest
}: FintechInputProps) {
  const shakeX = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!hasError) return;
    triggerErrorFeedback();
    Animated.sequence([
      Animated.timing(shakeX, { toValue: -8, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeX, { toValue: 8, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeX, { toValue: -5, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeX, { toValue: 0, duration: 50, useNativeDriver: true }),
    ]).start();
  }, [hasError, shakeX]);

  return (
    <Animated.View style={[styles.fieldWrap, { transform: [{ translateX: shakeX }] }]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={[styles.inputShell, hasError && styles.inputShellError]}>
        <TextInput
          placeholderTextColor={EataTokens.colors.dark.onSurfaceVariant}
          style={[styles.input, style]}
          {...rest}
        />
        {rightElement}
      </View>
      {hasError && errorMessage && <Text style={styles.errorText}>{errorMessage}</Text>}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: EataTokens.colors.light.errorContainer,
    borderWidth: 1.5,
    borderColor: EataTokens.colors.light.error,
    borderRadius: EataTokens.radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 14,
    gap: 10,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: EataTokens.colors.light.error,
  },
  bannerText: {
    flex: 1,
    color: EataTokens.colors.light.onErrorContainer,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
    fontFamily: EataTokens.typography.fontFamily.body,
  },
  dismissBtn: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  dismissText: {
    color: EataTokens.colors.light.onErrorContainer,
    fontSize: 14,
    fontWeight: '700',
    fontFamily: EataTokens.typography.fontFamily.label,
  },
  fieldWrap: {
    marginBottom: 14,
  },
  label: {
    color: EataTokens.colors.dark.onSurfaceVariant,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.4,
    marginBottom: 6,
    textTransform: 'uppercase',
    fontFamily: EataTokens.typography.fontFamily.label,
  },
  inputShell: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: EataTokens.colors.dark.surfaceContainer,
    borderWidth: 1.5,
    borderColor: EataTokens.colors.dark.outlineVariant,
    borderRadius: EataTokens.radius.md,
    paddingHorizontal: 14,
    minHeight: 52,
  },
  inputShellError: {
    borderColor: EataTokens.colors.light.error,
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
  },
  input: {
    flex: 1,
    color: EataTokens.colors.dark.onSurface,
    fontSize: 15,
    paddingVertical: 12,
    fontFamily: EataTokens.typography.fontFamily.body,
  },
  errorText: {
    color: EataTokens.colors.light.error,
    fontSize: 11,
    fontWeight: '500',
    marginTop: 4,
    marginLeft: 2,
    fontFamily: EataTokens.typography.fontFamily.body,
  },
});