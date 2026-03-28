import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuthStore } from '../../../shared/store';
import { useRealtimeCollection } from '../../../shared/hooks';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { formatCurrency, formatDate } from '../../../shared/utils';
import { FoodOrder } from '../../../shared/types';
import { useState } from 'react';
import { startOfDay, startOfWeek, startOfMonth, isAfter, format } from 'date-fns';

const PERIODS = ['Today', 'Week', 'Month'];

export default function VendorAnalyticsScreen() {
  const { user } = useAuthStore();
  const [period, setPeriod] = useState('Week');

  const { data: orders } = useRealtimeCollection<FoodOrder>(
    'food_orders',
    [{ field: 'vendorId', op: '==', value: user?.uid || '' }],
    'createdAt',
    500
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

  const filtered = orders.filter((o) => {
    const d = o.createdAt?.toDate ? o.createdAt.toDate() : new Date(o.createdAt);
    return isAfter(d, getPeriodStart());
  });

  const delivered = filtered.filter((o) => o.status === 'delivered');
  const cancelled = filtered.filter((o) => o.status === 'cancelled');
  const totalRevenue = delivered.reduce((s, o) => s + o.totalAmount, 0);
  const netRevenue = Math.round(totalRevenue * 0.75);
  const avgOrderValue = delivered.length ? Math.round(totalRevenue / delivered.length) : 0;
  const completionRate = filtered.length ? Math.round((delivered.length / filtered.length) * 100) : 0;

  const topItems: Record<string, { count: number; revenue: number }> = {};
  delivered.forEach((o) => {
    o.items.forEach((item) => {
      if (!topItems[item.name]) topItems[item.name] = { count: 0, revenue: 0 };
      topItems[item.name].count += item.quantity;
      topItems[item.name].revenue += item.price * item.quantity;
    });
  });
  const topItemsList = Object.entries(topItems)
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 5);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Analytics</Text>
        <Text style={styles.subtitle}>Track your performance</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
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

        <LinearGradient colors={['#DC2626', '#991B1B']} style={styles.revenueCard}>
          <Text style={styles.revenueLabel}>Net Revenue ({period})</Text>
          <Text style={styles.revenueAmount}>{formatCurrency(netRevenue)}</Text>
          <View style={styles.revenueBreakdown}>
            <View style={styles.breakdownItem}>
              <Text style={styles.breakdownValue}>{formatCurrency(totalRevenue)}</Text>
              <Text style={styles.breakdownLabel}>Gross</Text>
            </View>
            <View style={styles.breakdownDivider} />
            <View style={styles.breakdownItem}>
              <Text style={styles.breakdownValue}>25%</Text>
              <Text style={styles.breakdownLabel}>Platform</Text>
            </View>
            <View style={styles.breakdownDivider} />
            <View style={styles.breakdownItem}>
              <Text style={styles.breakdownValue}>{delivered.length}</Text>
              <Text style={styles.breakdownLabel}>Delivered</Text>
            </View>
          </View>
        </LinearGradient>

        <View style={styles.metricsGrid}>
          {[
            { icon: '📦', label: 'Total Orders', value: String(filtered.length), color: Colors.primary },
            { icon: '✅', label: 'Delivered', value: String(delivered.length), color: Colors.success },
            { icon: '❌', label: 'Cancelled', value: String(cancelled.length), color: Colors.error },
            { icon: '💰', label: 'Avg Order', value: formatCurrency(avgOrderValue), color: Colors.gold },
            { icon: '📊', label: 'Completion', value: `${completionRate}%`, color: Colors.info },
            { icon: '⭐', label: 'Rating', value: '4.7', color: Colors.gold },
          ].map((m) => (
            <View key={m.label} style={styles.metricCard}>
              <Text style={styles.metricIcon}>{m.icon}</Text>
              <Text style={[styles.metricValue, { color: m.color }]}>{m.value}</Text>
              <Text style={styles.metricLabel}>{m.label}</Text>
            </View>
          ))}
        </View>

        {topItemsList.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>🔥 Top Selling Items</Text>
            {topItemsList.map(([name, data], i) => (
              <View key={name} style={styles.topItemRow}>
                <View style={styles.topItemRank}>
                  <Text style={styles.topItemRankText}>#{i + 1}</Text>
                </View>
                <View style={styles.topItemInfo}>
                  <Text style={styles.topItemName}>{name}</Text>
                  <Text style={styles.topItemStat}>{data.count} sold</Text>
                </View>
                <Text style={styles.topItemRevenue}>{formatCurrency(data.revenue)}</Text>
              </View>
            ))}
          </View>
        )}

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
    paddingHorizontal: 16, paddingVertical: 8, borderWidth: 1, borderColor: Colors.border,
  },
  periodChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  periodText: { ...Fonts.medium, fontSize: 13, color: Colors.textSecondary },
  periodTextActive: { color: Colors.white },
  revenueCard: {
    marginHorizontal: Spacing.lg, borderRadius: BorderRadius.xl, padding: Spacing.lg, gap: 8, marginBottom: Spacing.md,
  },
  revenueLabel: { ...Fonts.medium, fontSize: 13, color: 'rgba(255,255,255,0.8)' },
  revenueAmount: { ...Fonts.extrabold, fontSize: 38, color: Colors.white },
  revenueBreakdown: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  breakdownItem: { flex: 1, alignItems: 'center', gap: 2 },
  breakdownValue: { ...Fonts.bold, fontSize: 13, color: Colors.white },
  breakdownLabel: { ...Fonts.regular, fontSize: 10, color: 'rgba(255,255,255,0.7)' },
  breakdownDivider: { width: 1, height: 30, backgroundColor: 'rgba(255,255,255,0.2)' },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: Spacing.md, gap: 10, marginBottom: Spacing.md },
  metricCard: {
    width: '31%', backgroundColor: Colors.surface, borderRadius: BorderRadius.md,
    padding: Spacing.md, alignItems: 'center', gap: 4, borderWidth: 1, borderColor: Colors.border,
  },
  metricIcon: { fontSize: 20 },
  metricValue: { ...Fonts.extrabold, fontSize: 15 },
  metricLabel: { ...Fonts.regular, fontSize: 10, color: Colors.textMuted, textAlign: 'center' },
  section: { paddingHorizontal: Spacing.lg, marginBottom: Spacing.md },
  sectionTitle: { ...Fonts.bold, fontSize: 17, color: Colors.white, marginBottom: Spacing.sm },
  topItemRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: Colors.surface, borderRadius: BorderRadius.md,
    padding: Spacing.md, marginBottom: 8, borderWidth: 1, borderColor: Colors.border,
  },
  topItemRank: {
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: Colors.primary + '22', alignItems: 'center', justifyContent: 'center',
  },
  topItemRankText: { ...Fonts.bold, fontSize: 12, color: Colors.primary },
  topItemInfo: { flex: 1, gap: 2 },
  topItemName: { ...Fonts.semibold, fontSize: 13, color: Colors.white },
  topItemStat: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted },
  topItemRevenue: { ...Fonts.bold, fontSize: 13, color: Colors.success },
});
