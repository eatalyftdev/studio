import { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuthStore } from '../../../shared/store';
import { useRealtimeCollection } from '../../../shared/hooks';
import { useRouter } from 'expo-router';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { formatCurrency, formatDate } from '../../../shared/utils';
import { HapticButton } from '../../../shared/components';
import { Ride } from '../../../shared/types';
import { startOfDay, startOfWeek, startOfMonth, isAfter } from 'date-fns';

const PERIODS = ['Today', 'Week', 'Month', 'All Time'];

export default function EarningsScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const [period, setPeriod] = useState('Week');
  const { data: rides } = useRealtimeCollection<Ride>(
    'rides',
    [{ field: 'driverId', op: '==', value: user?.uid || '' }, { field: 'status', op: '==', value: 'completed' }],
    'createdAt',
    200
  );

  const getPeriodStart = () => {
    const now = new Date();
    switch (period) {
      case 'Today': return startOfDay(now);
      case 'Week': return startOfWeek(now);
      case 'Month': return startOfMonth(now);
      default: return new Date(0);
    }
  };

  const filteredRides = rides.filter((r) => {
    const d = r.createdAt?.toDate ? r.createdAt.toDate() : new Date(r.createdAt);
    return isAfter(d, getPeriodStart());
  });

  const grossEarnings = filteredRides.reduce((s, r) => s + r.fare, 0);
  const netEarnings = Math.round(grossEarnings * 0.75);
  const platformFee = Math.round(grossEarnings * 0.25);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Earnings</Text>
        <Text style={styles.subtitle}>Your income breakdown</Text>
      </View>

      <View style={styles.periodRow}>
        {PERIODS.map((p) => (
          <TouchableOpacity
            key={p}
            style={[styles.periodChip, period === p && styles.periodChipActive]}
            onPress={() => setPeriod(p)}
          >
            <Text style={[styles.periodText, period === p && styles.periodTextActive]}>{p}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <LinearGradient colors={['#DC2626', '#991B1B']} style={styles.earningsCard}>
        <Text style={styles.earningsLabel}>Net Earnings ({period})</Text>
        <Text style={styles.earningsAmount}>{formatCurrency(netEarnings)}</Text>
        <View style={styles.earningsBreakdown}>
          <View style={styles.breakdownItem}>
            <Text style={styles.breakdownLabel}>Gross Fare</Text>
            <Text style={styles.breakdownValue}>{formatCurrency(grossEarnings)}</Text>
          </View>
          <View style={styles.breakdownDivider} />
          <View style={styles.breakdownItem}>
            <Text style={styles.breakdownLabel}>Platform (25%)</Text>
            <Text style={styles.breakdownValue}>- {formatCurrency(platformFee)}</Text>
          </View>
          <View style={styles.breakdownDivider} />
          <View style={styles.breakdownItem}>
            <Text style={styles.breakdownLabel}>Trips</Text>
            <Text style={styles.breakdownValue}>{filteredRides.length}</Text>
          </View>
        </View>
      </LinearGradient>

      <HapticButton
        haptic="medium"
        style={{ marginHorizontal: Spacing.lg, marginBottom: Spacing.md, backgroundColor: Colors.success, borderRadius: BorderRadius.xl, paddingVertical: 14, alignItems: 'center' } as any}
        onPress={() => router.push('/payout' as any)}
      >
        <Text style={{ ...Fonts.bold, color: Colors.white, fontSize: 15 }}>💸 Request payout</Text>
      </HapticButton>

      <View style={styles.metricsRow}>
        {[
          { label: 'Avg per Trip', value: filteredRides.length ? formatCurrency(Math.round(netEarnings / filteredRides.length)) : '—' },
          { label: 'Acceptance Rate', value: '92%' },
          { label: 'Completion Rate', value: '97%' },
        ].map((m) => (
          <View key={m.label} style={styles.metricCard}>
            <Text style={styles.metricValue}>{m.value}</Text>
            <Text style={styles.metricLabel}>{m.label}</Text>
          </View>
        ))}
      </View>

      <Text style={styles.sectionTitle}>Recent Completed Trips</Text>
      <ScrollView showsVerticalScrollIndicator={false} style={styles.scroll}>
        {filteredRides.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyIcon}>💰</Text>
            <Text style={styles.emptyText}>No earnings for this period</Text>
          </View>
        ) : filteredRides.slice(0, 20).map((r) => (
          <View key={r.id} style={styles.tripRow}>
            <View style={styles.tripIcon}>
              <Text style={{ fontSize: 18 }}>🚗</Text>
            </View>
            <View style={styles.tripInfo}>
              <Text style={styles.tripRoute} numberOfLines={1}>{r.pickupAddress} → {r.dropoffAddress}</Text>
              <Text style={styles.tripDate}>{formatDate(r.createdAt)}</Text>
            </View>
            <Text style={styles.tripEarning}>{formatCurrency(Math.round(r.fare * 0.75))}</Text>
          </View>
        ))}
        <View style={{ height: 100 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: { paddingTop: 56, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md, gap: 4 },
  title: { ...Fonts.extrabold, fontSize: 28, color: Colors.white },
  subtitle: { ...Fonts.regular, fontSize: 13, color: Colors.textSecondary },
  periodRow: { flexDirection: 'row', paddingHorizontal: Spacing.lg, gap: 8, marginBottom: Spacing.md },
  periodChip: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.full,
    paddingHorizontal: 14, paddingVertical: 7, borderWidth: 1, borderColor: Colors.border,
  },
  periodChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  periodText: { ...Fonts.medium, fontSize: 13, color: Colors.textSecondary },
  periodTextActive: { color: Colors.white },
  earningsCard: {
    marginHorizontal: Spacing.lg, borderRadius: BorderRadius.xl,
    padding: Spacing.lg, gap: 8, marginBottom: Spacing.md,
  },
  earningsLabel: { ...Fonts.medium, fontSize: 13, color: 'rgba(255,255,255,0.8)' },
  earningsAmount: { ...Fonts.extrabold, fontSize: 38, color: Colors.white },
  earningsBreakdown: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  breakdownItem: { flex: 1, alignItems: 'center', gap: 2 },
  breakdownLabel: { ...Fonts.regular, fontSize: 10, color: 'rgba(255,255,255,0.7)' },
  breakdownValue: { ...Fonts.bold, fontSize: 12, color: Colors.white },
  breakdownDivider: { width: 1, height: 30, backgroundColor: 'rgba(255,255,255,0.2)' },
  metricsRow: { flexDirection: 'row', paddingHorizontal: Spacing.lg, gap: 10, marginBottom: Spacing.md },
  metricCard: {
    flex: 1, backgroundColor: Colors.surface, borderRadius: BorderRadius.md,
    padding: Spacing.md, alignItems: 'center', gap: 4, borderWidth: 1, borderColor: Colors.border,
  },
  metricValue: { ...Fonts.extrabold, fontSize: 16, color: Colors.primary },
  metricLabel: { ...Fonts.regular, fontSize: 10, color: Colors.textMuted, textAlign: 'center' },
  sectionTitle: { ...Fonts.bold, fontSize: 16, color: Colors.white, paddingHorizontal: Spacing.lg, marginBottom: 8 },
  scroll: { flex: 1, paddingHorizontal: Spacing.lg },
  empty: { alignItems: 'center', paddingTop: 40, gap: 8 },
  emptyIcon: { fontSize: 40 },
  emptyText: { ...Fonts.medium, fontSize: 14, color: Colors.textSecondary },
  tripRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: Spacing.sm, borderBottomWidth: 1, borderBottomColor: Colors.border,
  },
  tripIcon: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: Colors.surface, alignItems: 'center', justifyContent: 'center',
  },
  tripInfo: { flex: 1, gap: 2 },
  tripRoute: { ...Fonts.medium, fontSize: 13, color: Colors.white },
  tripDate: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted },
  tripEarning: { ...Fonts.bold, fontSize: 14, color: Colors.success },
});
