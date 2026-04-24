import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Dimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuthStore, useNotificationStore } from '../../../shared/store';
import { Colors, Fonts, Spacing, BorderRadius, Shadow } from '../../../shared/theme';

const { width } = Dimensions.get('window');

const SERVICES = [
  { id: 'rides', icon: '🚗', label: 'LyftGo', subtitle: 'Book a ride', route: '/(tabs)/rides', color: '#DC2626' },
  { id: 'food', icon: '🍔', label: 'Eatz', subtitle: 'Order food', route: '/(tabs)/food', color: '#F59E0B' },
  { id: 'parcel', icon: '📦', label: 'Parcels', subtitle: 'Send packages', route: '/parcel/', color: '#3B82F6' },
  { id: 'bus', icon: '🚌', label: 'Bus', subtitle: 'Book a seat', route: '/bus/', color: '#EAB308' },
  { id: 'handyman', icon: '🔧', label: 'LyftCare', subtitle: 'Home services', route: '/services/', color: '#22C55E' },
  { id: 'grocery', icon: '🛒', label: 'Grocery', subtitle: 'Fresh delivery', route: null, color: '#8B5CF6' },
  { id: 'pharmacy', icon: '💊', label: 'Pharmacy', subtitle: 'Medicines', route: null, color: '#EC4899' },
  { id: 'hotel', icon: '🏨', label: 'Hotels', subtitle: 'Book a stay', route: '/hotel/', color: '#06B6D4' },
  { id: 'rental', icon: '🚙', label: 'Car Rental', subtitle: 'Rent a car', route: null, color: '#84CC16' },
];

const PROMOS = [
  { id: '1', title: '50% OFF your first ride', subtitle: 'Use code: NEWUSER', color: '#DC2626' },
  { id: '2', title: 'Free delivery all weekend', subtitle: 'On Eatz orders above 2500 FCFA', color: '#F59E0B' },
];

export default function HomeScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const { unreadCount } = useNotificationStore();
  const firstName = user?.displayName?.split(' ')[0] || 'there';

  return (
    <View style={styles.container}>
      <LinearGradient colors={['#1A0000', '#0F0F0F']} style={styles.header}>
        <View style={styles.headerTop}>
          <View>
            <Text style={styles.greeting}>Good morning,</Text>
            <Text style={styles.userName}>{firstName} 👋</Text>
          </View>
          <TouchableOpacity
            style={styles.notifBtn}
            onPress={() => router.push('/notifications')}
          >
            <Text style={styles.notifIcon}>🔔</Text>
            {unreadCount > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{unreadCount}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.searchBar}>
          <Text style={styles.searchIcon}>🔍</Text>
          <Text style={styles.searchText}>Where to? Search services...</Text>
        </TouchableOpacity>
      </LinearGradient>

      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.promoScroll}>
          {PROMOS.map((p) => (
            <LinearGradient
              key={p.id}
              colors={[p.color, p.color + '99']}
              style={styles.promoCard}
            >
              <Text style={styles.promoTitle}>{p.title}</Text>
              <Text style={styles.promoSub}>{p.subtitle}</Text>
            </LinearGradient>
          ))}
        </ScrollView>

        <Text style={styles.sectionTitle}>Our Services</Text>
        <View style={styles.servicesGrid}>
          {SERVICES.map((s) => (
            <TouchableOpacity
              key={s.id}
              style={styles.serviceCard}
              onPress={() => s.route ? router.push(s.route as any) : null}
              activeOpacity={0.8}
            >
              <View style={[styles.serviceIconBg, { backgroundColor: s.color + '22', borderColor: s.color + '44' }]}>
                <Text style={styles.serviceIcon}>{s.icon}</Text>
              </View>
              <Text style={styles.serviceLabel}>{s.label}</Text>
              <Text style={styles.serviceSubtitle}>{s.subtitle}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.sectionTitle}>Recent Activity</Text>
        <View style={styles.emptyState}>
          <Text style={styles.emptyIcon}>🛵</Text>
          <Text style={styles.emptyText}>No recent activity yet</Text>
          <Text style={styles.emptySubtext}>Book a service to get started</Text>
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: { paddingTop: 56, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.lg, gap: Spacing.md },
  headerTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  greeting: { ...Fonts.regular, fontSize: 14, color: Colors.textSecondary },
  userName: { ...Fonts.extrabold, fontSize: 24, color: Colors.white },
  notifBtn: { position: 'relative', padding: 8 },
  notifIcon: { fontSize: 22 },
  badge: {
    position: 'absolute', top: 4, right: 4,
    backgroundColor: Colors.primary, borderRadius: 10,
    width: 18, height: 18, alignItems: 'center', justifyContent: 'center',
  },
  badgeText: { ...Fonts.bold, fontSize: 10, color: Colors.white },
  searchBar: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: Colors.surface, borderRadius: BorderRadius.xl,
    paddingVertical: 14, paddingHorizontal: 16,
    borderWidth: 1, borderColor: Colors.border,
  },
  searchIcon: { fontSize: 16 },
  searchText: { ...Fonts.regular, color: Colors.textMuted, fontSize: 14 },
  scroll: { flex: 1 },
  promoScroll: { paddingHorizontal: Spacing.lg, marginVertical: Spacing.md },
  promoCard: {
    width: width * 0.7, borderRadius: BorderRadius.lg,
    padding: Spacing.md, marginRight: Spacing.sm, gap: 4,
  },
  promoTitle: { ...Fonts.bold, fontSize: 15, color: Colors.white },
  promoSub: { ...Fonts.regular, fontSize: 12, color: Colors.white + 'CC' },
  sectionTitle: { ...Fonts.bold, fontSize: 18, color: Colors.white, paddingHorizontal: Spacing.lg, marginTop: Spacing.md, marginBottom: Spacing.sm },
  servicesGrid: {
    flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: Spacing.md, gap: 12,
  },
  serviceCard: {
    width: (width - Spacing.md * 2 - 12 * 3) / 4,
    backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    padding: Spacing.sm, alignItems: 'center', gap: 6,
    borderWidth: 1, borderColor: Colors.border,
  },
  serviceIconBg: {
    width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1,
  },
  serviceIcon: { fontSize: 22 },
  serviceLabel: { ...Fonts.semibold, fontSize: 11, color: Colors.white, textAlign: 'center' },
  serviceSubtitle: { ...Fonts.regular, fontSize: 9, color: Colors.textMuted, textAlign: 'center' },
  emptyState: { alignItems: 'center', paddingVertical: Spacing.xl, gap: 8 },
  emptyIcon: { fontSize: 40 },
  emptyText: { ...Fonts.semibold, fontSize: 16, color: Colors.textSecondary },
  emptySubtext: { ...Fonts.regular, fontSize: 13, color: Colors.textMuted },
});
