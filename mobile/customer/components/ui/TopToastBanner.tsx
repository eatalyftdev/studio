import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { EataTokens } from '../../theme/tokens';

export interface ToastNotice {
  id: string;
  title: string;
  body?: string;
  tone?: 'info' | 'success' | 'error';
}

export function TopToastBanner({
  notice,
  onDismiss,
}: {
  notice: ToastNotice | null;
  onDismiss: () => void;
}) {
  const translateY = useRef(new Animated.Value(-120)).current;

  useEffect(() => {
    if (!notice) {
      translateY.setValue(-120);
      return;
    }
    if (notice.tone === 'error') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    } else if (notice.tone === 'success') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }

    Animated.spring(translateY, {
      toValue: 0,
      friction: 7,
      tension: 70,
      useNativeDriver: true,
    }).start();

    const timer = setTimeout(() => {
      Animated.timing(translateY, {
        toValue: -120,
        duration: 220,
        useNativeDriver: true,
      }).start(() => onDismiss());
    }, 3800);

    return () => clearTimeout(timer);
  }, [notice, onDismiss, translateY]);

  if (!notice) return null;

  const borderColor =
    notice.tone === 'error'
      ? EataTokens.colors.error
      : notice.tone === 'success'
        ? EataTokens.colors.success
        : EataTokens.colors.primary;

  return (
    <Animated.View
      style={[
        styles.wrap,
        { borderColor, transform: [{ translateY }] },
      ]}
    >
      <View style={[styles.badge, { backgroundColor: borderColor }]}>
        <Text style={styles.badgeText}>EL</Text>
      </View>
      <View style={styles.copy}>
        <Text style={styles.title} numberOfLines={1}>{notice.title}</Text>
        {notice.body ? <Text style={styles.body} numberOfLines={2}>{notice.body}</Text> : null}
      </View>
      <TouchableOpacity onPress={onDismiss} hitSlop={10}>
        <Text style={styles.close}>✕</Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    top: 48,
    left: 16,
    right: 16,
    zIndex: 9999,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#141416',
    borderWidth: 1.5,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 11,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 14,
    elevation: 10,
  },
  badge: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
  },
  copy: {
    flex: 1,
    gap: 2,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  body: {
    color: '#A1A1AA',
    fontSize: 12,
  },
  close: {
    color: '#A1A1AA',
    fontSize: 14,
    fontWeight: '700',
    paddingHorizontal: 4,
  },
});