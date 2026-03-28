import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useAuthStore } from '../../../shared/store';
import { useRealtimeCollection } from '../../../shared/hooks';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { formatCurrency, formatDate, getStatusColor, getStatusLabel } from '../../../shared/utils';
import { Ride } from '../../../shared/types';

export default function TripsScreen() {
  const { user } = useAuthStore();
  const { data: trips, loading } = useRealtimeCollection<Ride>(
    'rides',
    [{ field: 'driverId', op: '==', value: user?.uid || '' }],
    'createdAt',
    50
  );

  if (loading) return (
    <View style={[styles.container, { alignItems: 'center', justifyContent: 'center' }]}>
      <ActivityIndicator color={Colors.primary} size="large" />
    </View>
  );

  const completed = trips.filter((t) => t.status === 'completed');
  const totalEarnings = completed.reduce((s, t) => s + (t.fare * 0.75), 0);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Trip History</Text>
        <Text style={styles.subtitle}>{trips.length} total trips</Text>
      </View>

      <View style={styles.summaryRow}>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryIcon}>✅</Text>
          <Text style={styles.summaryValue}>{completed.length}</Text>
          <Text style={styles.summaryLabel}>Completed</Text>
        </View>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryIcon}>💰</Text>
          <Text style={styles.summaryValue}>{formatCurrency(Math.round(totalEarnings))}</Text>
          <Text style={styles.summaryLabel}>Total Earned</Text>
        </View>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryIcon}>⭐</Text>
          <Text style={styles.summaryValue}>4.8</Text>
          <Text style={styles.summaryLabel}>Avg Rating</Text>
        </View>
      </View>

      <FlatList
        data={trips}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyIcon}>🚗</Text>
            <Text style={styles.emptyText}>No trips yet</Text>
            <Text style={styles.emptySubtext}>Go online to start receiving ride requests</Text>
          </View>
        }
        renderItem={({ item: trip }) => (
          <View style={styles.tripCard}>
            <View style={styles.tripTop}>
              <View style={[styles.statusBadge, { backgroundColor: getStatusColor(trip.status) + '22' }]}>
                <Text style={[styles.statusText, { color: getStatusColor(trip.status) }]}>
                  {getStatusLabel(trip.status)}
                </Text>
              </View>
              <Text style={styles.tripDate}>{formatDate(trip.createdAt)}</Text>
            </View>
            <View style={styles.tripLocations}>
              <Text style={styles.tripFrom} numberOfLines={1}>📍 {trip.pickupAddress}</Text>
              <Text style={styles.tripTo} numberOfLines={1}>🏁 {trip.dropoffAddress}</Text>
            </View>
            <View style={styles.tripBottom}>
              <Text style={styles.tripClass}>{trip.serviceClass}</Text>
              <Text style={styles.tripFare}>{formatCurrency(trip.fare)}</Text>
              <Text style={styles.tripEarning}>
                You earn: {formatCurrency(Math.round(trip.fare * 0.75))}
              </Text>
            </View>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: { paddingTop: 56, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md, gap: 4 },
  title: { ...Fonts.extrabold, fontSize: 28, color: Colors.white },
  subtitle: { ...Fonts.regular, fontSize: 13, color: Colors.textSecondary },
  summaryRow: { flexDirection: 'row', paddingHorizontal: Spacing.lg, gap: 10, marginBottom: Spacing.md },
  summaryCard: {
    flex: 1, backgroundColor: Colors.surface, borderRadius: BorderRadius.md,
    padding: Spacing.md, alignItems: 'center', gap: 4, borderWidth: 1, borderColor: Colors.border,
  },
  summaryIcon: { fontSize: 20 },
  summaryValue: { ...Fonts.extrabold, fontSize: 14, color: Colors.primary },
  summaryLabel: { ...Fonts.regular, fontSize: 10, color: Colors.textMuted, textAlign: 'center' },
  list: { paddingHorizontal: Spacing.lg, gap: 10, paddingBottom: 100 },
  tripCard: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    padding: Spacing.md, borderWidth: 1, borderColor: Colors.border, gap: 10,
  },
  tripTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  statusBadge: { borderRadius: BorderRadius.full, paddingHorizontal: 10, paddingVertical: 3 },
  statusText: { ...Fonts.semibold, fontSize: 11 },
  tripDate: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted },
  tripLocations: { gap: 4 },
  tripFrom: { ...Fonts.medium, fontSize: 13, color: Colors.textSecondary },
  tripTo: { ...Fonts.medium, fontSize: 13, color: Colors.textSecondary },
  tripBottom: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tripClass: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted, flex: 1 },
  tripFare: { ...Fonts.bold, fontSize: 13, color: Colors.white },
  tripEarning: { ...Fonts.semibold, fontSize: 12, color: Colors.success },
  empty: { alignItems: 'center', paddingTop: 80, gap: 10 },
  emptyIcon: { fontSize: 48 },
  emptyText: { ...Fonts.semibold, fontSize: 16, color: Colors.textSecondary },
  emptySubtext: { ...Fonts.regular, fontSize: 13, color: Colors.textMuted, textAlign: 'center' },
});
