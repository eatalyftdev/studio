import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList, ActivityIndicator, SafeAreaView, RefreshControl, TextInput } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { EataTokens } from '@theme/tokens';
import { HapticButton } from '../../shared/components/HapticButton';
import { Skeleton } from '../../shared/components/Skeleton';
import { EmptyState } from '../../shared/components/EmptyState';

interface Trip {
  id: string;
  origin: string;
  destination: string;
  departureAt: string;
  arrivalAt: string;
  busNumber: string;
  busClass: 'VIP' | 'EXECUTIVE' | 'STANDARD';
  price: number;
  availableSeats: number;
  totalSeats: number;
  agencyName: string;
  status: 'scheduled' | 'boarding' | 'in_progress' | 'completed' | 'cancelled';
}

export default function BusTab() {
  const router = useRouter();
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchOrigin, setSearchOrigin] = useState('');
  const [searchDestination, setSearchDestination] = useState('');

  const loadTrips = async () => {
    setLoading(true);
    try {
      // TODO: Replace with actual API call
      // const res = await fetch('/api/bus/trips');
      // const data = await res.json();
      // setTrips(data);
      
      // Mock data for now
      setTrips([
        {
          id: '1',
          origin: 'Douala',
          destination: 'Yaoundé',
          departureAt: '2026-12-13T08:00:00Z',
          arrivalAt: '2026-12-13T12:30:00Z',
          busNumber: 'EL-75-001',
          busClass: 'VIP',
          price: 8500,
          availableSeats: 23,
          totalSeats: 75,
          agencyName: 'EataLyft Express',
          status: 'scheduled',
        },
        {
          id: '2',
          origin: 'Yaoundé',
          destination: 'Bafoussam',
          departureAt: '2026-12-13T10:30:00Z',
          arrivalAt: '2026-12-13T14:00:00Z',
          busNumber: 'EL-65-002',
          busClass: 'EXECUTIVE',
          price: 6500,
          availableSeats: 12,
          totalSeats: 65,
          agencyName: 'Cameroon Coach',
          status: 'scheduled',
        },
        {
          id: '3',
          origin: 'Douala',
          destination: 'Buea',
          departureAt: '2026-12-13T14:00:00Z',
          arrivalAt: '2026-12-13T17:00:00Z',
          busNumber: 'EL-50-003',
          busClass: 'STANDARD',
          price: 4500,
          availableSeats: 8,
          totalSeats: 50,
          agencyName: 'Southwest Transit',
          status: 'boarding',
        },
      ]);
    } catch (error) {
      console.error('Failed to load trips:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadTrips();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    loadTrips();
  };

  const filteredTrips = trips.filter(trip =>
    trip.origin.toLowerCase().includes(searchOrigin.toLowerCase()) &&
    trip.destination.toLowerCase().includes(searchDestination.toLowerCase())
  );

  const formatTime = (iso: string) => {
    const date = new Date(iso);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const formatDate = (iso: string) => {
    const date = new Date(iso);
    return date.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  };

  const getStatusColor = (status: Trip['status']) => {
    switch (status) {
      case 'boarding': return EataTokens.colors.warning;
      case 'in_progress': return EataTokens.colors.primary;
      case 'completed': return EataTokens.colors.success;
      case 'cancelled': return EataTokens.colors.error;
      default: return EataTokens.colors.primary;
    }
  };

  const renderTrip = ({ item }: { item: Trip }) => (
    <TouchableOpacity
      style={styles.tripCard}
      onPress={() => router.push(`/bus/${item.id}/seats` as never)}
      activeOpacity={0.85}
    >
      <View style={styles.tripHeader}>
        <View style={styles.routeInfo}>
          <View style={styles.locationRow}>
            <View style={styles.dotContainer}>
              <View style={[styles.dot, { backgroundColor: EataTokens.colors.primary }]} />
              <View style={styles.line} />
              <View style={[styles.dot, { backgroundColor: EataTokens.colors.primary }]} />
            </View>
            <View style={styles.locationTexts}>
              <Text style={styles.originText}>{item.origin}</Text>
              <Text style={styles.destinationText}>{item.destination}</Text>
            </View>
          </View>
          <View style={styles.timeRow}>
            <Text style={styles.departureTime}>{formatTime(item.departureAt)}</Text>
            <Text style={styles.arrivalTime}>{formatTime(item.arrivalAt)}</Text>
          </View>
        </View>
        <View style={styles.badgeContainer}>
          <View style={styles.badgeRow}>
            <Text style={[styles.badge, { backgroundColor: getStatusColor(item.status) }]}>
              {item.status.charAt(0).toUpperCase() + item.status.slice(1).replace('_', ' ')}
            </Text>
            <Text style={styles.busClassBadge}>{item.busClass}</Text>
          </View>
        </View>
      </View>

      <View style={styles.tripDetails}>
        <View style={styles.detailItem}>
          <Text style={styles.detailLabel}>Agency</Text>
          <Text style={styles.detailValue}>{item.agencyName}</Text>
        </View>
        <View style={styles.detailItem}>
          <Text style={styles.detailLabel}>Bus</Text>
          <Text style={styles.detailValue}>{item.busNumber}</Text>
        </View>
        <View style={styles.detailItem}>
          <Text style={styles.detailLabel}>Seats</Text>
          <Text style={styles.detailValue}>{item.availableSeats}/{item.totalSeats}</Text>
        </View>
        <View style={styles.detailItem}>
          <Text style={styles.detailLabel}>Price</Text>
          <Text style={[styles.detailValue, styles.priceText]}>{item.price.toLocaleString()} XAF</Text>
        </View>
      </View>

      <View style={styles.dateRow}>
        <Text style={styles.dateText}>{formatDate(item.departureAt)}</Text>
      </View>
    </TouchableOpacity>
  );

  const renderSkeleton = () => (
    <View style={styles.tripCard}>
      <Skeleton style={styles.skeletonHeader} />
      <Skeleton style={styles.skeletonDetails} />
      <Skeleton style={styles.skeletonDate} />
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <LinearGradient
          colors={[EataTokens.colors.primary, EataTokens.colors.primaryDark]}
          style={styles.headerGradient}
        >
          <View style={styles.headerContent}>
            <Text style={styles.headerTitle}>Bus Travel</Text>
            <Text style={styles.headerSubtitle}>Book intercity trips across Cameroon</Text>
          </View>
        </LinearGradient>
      </View>

      <View style={styles.searchSection}>
        <View style={styles.searchRow}>
          <HapticButton
            haptic="light"
            style={styles.searchField}
            onPress={() => {}}
          >
            <Text style={styles.searchIcon}>📍</Text>
            <TextInput
              style={styles.searchInput}
              placeholder="From"
              value={searchOrigin}
              onChangeText={setSearchOrigin}
              placeholderTextColor={EataTokens.colors.textMuted}
            />
          </HapticButton>
          <HapticButton
            haptic="light"
            style={styles.searchField}
            onPress={() => {}}
          >
            <Text style={styles.searchIcon}>📍</Text>
            <TextInput
              style={styles.searchInput}
              placeholder="To"
              value={searchDestination}
              onChangeText={setSearchDestination}
              placeholderTextColor={EataTokens.colors.textMuted}
            />
          </HapticButton>
        </View>
        <HapticButton
          haptic="light"
          style={styles.swapButton}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            const temp = searchOrigin;
            setSearchOrigin(searchDestination);
            setSearchDestination(temp);
          }}
        >
          <Text style={styles.swapIcon}>⇄</Text>
        </HapticButton>
      </View>

      <FlatList
        data={filteredTrips}
        keyExtractor={item => item.id}
        style={styles.list}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[EataTokens.colors.primary]}
            progressBackgroundColor={EataTokens.colors.surface}
          />
        }
        renderItem={renderTrip}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListEmptyComponent={
          filteredTrips.length === 0 ? (
            loading ? (
              <View style={styles.loadingPlaceholder}>
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} style={styles.skeletonCard} />
                ))}
              </View>
            ) : (
              <EmptyState
                icon="🚌"
                title={searchOrigin || searchDestination ? 'No trips found' : 'No trips available'}
                subtitle={searchOrigin || searchDestination
                  ? 'Try adjusting your search'
                  : 'Check back later for new routes'}
              />
            )
          ) : (
            <View />
          )
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: EataTokens.colors.bg },
  header: { marginBottom: 0 },
  headerGradient: { paddingTop: 60, paddingBottom: 24, paddingHorizontal: 20 },
  headerContent: { alignItems: 'center' },
  headerTitle: { color: EataTokens.colors.white, fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
  headerSubtitle: { color: 'rgba(255,255,255,0.7)', fontSize: 14, marginTop: 4 },

  searchSection: { padding: 16, backgroundColor: EataTokens.colors.surface, borderBottomWidth: 1, borderBottomColor: EataTokens.colors.border },
  searchRow: { flexDirection: 'row', gap: 12 },
  searchField: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: EataTokens.colors.surfaceInput, borderRadius: 12, paddingHorizontal: 12, borderWidth: 1, borderColor: EataTokens.colors.border },
  searchIcon: { fontSize: 18 },
  searchInput: { flex: 1, color: EataTokens.colors.white, fontSize: 15, paddingVertical: 10 },
  swapButton: { marginTop: 12, alignSelf: 'center', padding: 8, backgroundColor: EataTokens.colors.primarySoft, borderRadius: 20 },
  swapIcon: { fontSize: 18, color: EataTokens.colors.primary },

  list: { flex: 1 },
  listContent: { padding: 16, paddingBottom: 100, gap: 12 },
  separator: { height: 8 },

  tripCard: {
    backgroundColor: EataTokens.colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: EataTokens.colors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  tripHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 },
  routeInfo: { flex: 1 },
  locationRow: { flexDirection: 'row', gap: 12, marginBottom: 8 },
  dotContainer: { flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', height: 40 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  line: { width: 2, flex: 1, backgroundColor: EataTokens.colors.border },
  locationTexts: { gap: 4 },
  originText: { color: EataTokens.colors.white, fontSize: 16, fontWeight: '700' },
  destinationText: { color: EataTokens.colors.textSecondary, fontSize: 15, fontWeight: '500' },
  timeRow: { flexDirection: 'row', justifyContent: 'space-between', paddingLeft: 22 },
  departureTime: { color: EataTokens.colors.primary, fontSize: 14, fontWeight: '700', fontFamily: 'monospace' },
  arrivalTime: { color: EataTokens.colors.textMuted, fontSize: 13, fontWeight: '500', fontFamily: 'monospace' },
  badgeContainer: { alignItems: 'flex-end' },
  badgeRow: { flexDirection: 'column', gap: 4, alignItems: 'flex-end' },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 20, fontSize: 10, fontWeight: '700', color: EataTokens.colors.white, textTransform: 'uppercase' },
  busClassBadge: { fontSize: 10, fontWeight: '700', color: EataTokens.colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.5 },

  tripDetails: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginBottom: 12 },
  detailItem: { flex: 1, minWidth: '40%' },
  detailLabel: { color: EataTokens.colors.textMuted, fontSize: 10, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 2 },
  detailValue: { color: EataTokens.colors.white, fontSize: 13, fontWeight: '600' },
  priceText: { color: EataTokens.colors.primary, fontSize: 15, fontWeight: '800' },

  dateRow: { borderTopWidth: 1, borderTopColor: EataTokens.colors.border, paddingTop: 8 },
  dateText: { color: EataTokens.colors.textMuted, fontSize: 12, fontWeight: '500' },

  skeletonCard: { marginBottom: 12 },
  skeletonHeader: { height: 60, borderRadius: 8, marginBottom: 12 },
  skeletonDetails: { height: 80, borderRadius: 8, marginBottom: 12 },
  skeletonDate: { height: 20, borderRadius: 8, width: '60%' },

  loadingPlaceholder: { padding: 16, gap: 12 },
});