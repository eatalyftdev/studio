/**
 * @eatalyft/ui cards, sheets, skeleton, empty-state — token-driven.
 */
import React from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { tokens } from './tokens';

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }): React.JSX.Element {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Sheet({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }): React.JSX.Element {
  return <View style={[styles.sheet, style]}>{children}</View>;
}

export function Skeleton({ width = '100%', height = 16, style }: { width?: number | string; height?: number; style?: StyleProp<ViewStyle> }): React.JSX.Element {
  return <View accessibilityRole="progressbar" style={[{ width, height }, styles.skeleton, style]} />;
}

export function EmptyState({ title, hint }: { title: string; hint?: string }): React.JSX.Element {
  return (
    <View style={styles.empty} accessibilityRole="summary">
      <Text style={styles.emptyTitle}>{title}</Text>
      {!!hint && <Text style={styles.emptyHint}>{hint}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: tokens.elevated.light,
    borderRadius: tokens.radius.card,
    borderWidth: 1,
    borderColor: tokens.border.light,
    padding: 16,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  sheet: {
    backgroundColor: tokens.elevated.light,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
  },
  skeleton: {
    backgroundColor: tokens.border.light,
    borderRadius: 8,
    opacity: 0.7,
  },
  empty: {
    alignItems: 'center',
    paddingVertical: 48,
    paddingHorizontal: 24,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    fontFamily: 'Poppins',
    color: tokens.text.light,
  },
  emptyHint: {
    marginTop: 6,
    fontSize: 13,
    color: tokens.muted.light,
    textAlign: 'center',
    fontFamily: 'Poppins',
  },
});
