/**
 * Customer app — Currency selector (Phase 2).
 * Lists selectable currencies; manual pick persists locally + server-side.
 */
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList } from 'react-native';
import { useRouter } from 'expo-router';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { useLocaleStore } from '../../../shared/locale';
import { useCurrencyStore } from '../../../shared/fx';

export default function CurrencyScreen() {
  const router = useRouter();
  const { t } = useLocaleStore();
  const { currency, catalog, setCurrency } = useCurrencyStore();
  const options = catalog.length > 0
    ? catalog.filter((c) => c.isSelectable)
    : [{ code: 'XAF', name: 'CFA Franc', symbol: 'FCFA', icon: '🇨🇲', decimalPlaces: 0, isSelectable: true }];

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{t('currency_title')}</Text>
      <FlatList
        data={options}
        keyExtractor={(c) => c.code}
        renderItem={({ item }) => {
          const active = item.code === currency;
          return (
            <TouchableOpacity
              style={[styles.row, active && styles.rowActive]}
              onPress={() => {
                setCurrency(item.code).catch(() => {});
                router.back();
              }}
              accessibilityRole="button"
              accessibilityLabel={`Use ${item.code}`}
              accessibilityState={{ selected: active }}
            >
              <Text style={styles.icon}>{item.icon}</Text>
              <View style={styles.meta}>
                <Text style={styles.code}>{item.code} · {item.symbol}</Text>
                <Text style={styles.name}>{item.name}</Text>
              </View>
              {active && <Text style={styles.check}>✓</Text>}
            </TouchableOpacity>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background, padding: Spacing.lg },
  title: { ...Fonts.extrabold, fontSize: 22, color: Colors.white, marginTop: 48, marginBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.card, borderRadius: BorderRadius.lg, padding: 14, marginBottom: 10, minHeight: 64, borderWidth: 1, borderColor: Colors.border },
  rowActive: { borderColor: Colors.primary },
  icon: { fontSize: 26, marginRight: 12 },
  meta: { flex: 1 },
  code: { ...Fonts.bold, fontSize: 16, color: Colors.white },
  name: { fontSize: 13, color: Colors.muted, marginTop: 2 },
  check: { fontSize: 18, color: Colors.primary, fontWeight: 'bold' },
});
