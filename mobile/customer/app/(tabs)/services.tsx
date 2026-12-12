import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList, SafeAreaView, ScrollView, RefreshControl } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { EataTokens } from '@theme/tokens';
import { HapticButton } from '@shared/components/HapticButton';
import { Skeleton } from '@shared/components/Skeleton';
import { EmptyState } from '@shared/components/EmptyState';

interface Service {
  id: string;
  name: string;
  description: string;
  icon: string;
  gradient: string;
  category: string;
  route: string;
  comingSoon?: boolean;
  stats?: {
    label: string;
    value: string;
  }[];
}

const SERVICES: Service[] = [
  {
    id: 'esim',
    name: 'eSIM & Data',
    description: 'Instant eSIM activation for 200+ countries',
    icon: '📶',
    gradient: 'linear(135deg, #0891b2 0%, #0e7490 100%)',
    category: 'Connectivity',
    route: '/esim',
    stats: [
      { label: 'Countries', value: '200+' },
      { label: 'Instant', value: 'Activation' },
    ],
  },
  {
    id: 'giftcards',
    name: 'Gift Cards',
    description: 'Netflix, Steam, Xbox, PlayStation, Apple, Google Play & 50+ brands',
    icon: '🎁',
    gradient: 'linear(135deg, #ec4899 0%, #be185d 100%)',
    category: 'Entertainment',
    route: '/gift-cards',
    stats: [
      { label: 'Brands', value: '50+' },
      { label: 'Delivery', value: 'Instant' },
    ],
  },
  {
    id: 'games',
    name: 'Games & Top-Ups',
    description: 'Mobile Legends, Free Fire, PUBG, Roblox, Clash of Clans & more',
    icon: '🎮',
    gradient: 'linear(135deg, #8b5cf6 0%, #6d28d9 100%)',
    category: 'Gaming',
    route: '/games',
    stats: [
      { label: 'Games', value: '20+' },
      { label: 'Servers', value: 'Global' },
    ],
  },
  {
    id: 'hotels',
    name: 'Hotel Booking',
    description: 'Book hotels across Cameroon and worldwide',
    icon: '🏨',
    gradient: 'linear(135deg, #f59e0b 0%, #d97706 100%)',
    category: 'Travel',
    route: '/hotels',
    comingSoon: true,
    stats: [
      { label: 'Properties', value: '1,000+' },
      { label: 'Cities', value: '50+' },
    ],
  },
  {
    id: 'realtor',
    name: 'Real Estate',
    description: 'Property listings, rentals & viewings',
    icon: '🏘️',
    gradient: 'linear(135deg, #10b981 0%, #059669 100%)',
    category: 'Property',
    route: '/realtor',
    comingSoon: true,
    stats: [
      { label: 'Listings', value: '500+' },
      { label: 'Agents', value: 'Verified' },
    ],
  },
];

export default function ServicesTab() {
  const router = useRouter();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = () => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 500);
  };

  const renderService = ({ item }: { item: Service }) => {
    // Parse gradient colors for LinearGradient
    const gradientColors = (item.gradient
      .match(/#[0-9a-fA-F]{6}/g)
      ?.slice(0, 2) || [EataTokens.colors.primary, EataTokens.colors.primaryDark]) as unknown as readonly [string, string];

    return (
      <TouchableOpacity
        style={styles.serviceCard}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          if (!item.comingSoon) {
            router.push(item.route as never);
          }
        }}
        activeOpacity={0.85}
        disabled={item.comingSoon}
      >
        <LinearGradient
          colors={gradientColors}
          style={styles.gradientCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        >
          <View style={styles.serviceContent}>
            <View style={styles.iconWrapper}>
              <Text style={styles.serviceIcon}>{item.icon}</Text>
            </View>
            <View style={styles.serviceInfo}>
              <View style={styles.serviceHeader}>
                <Text style={styles.serviceName}>{item.name}</Text>
                {item.comingSoon && (
                  <View style={styles.comingSoonBadge}>
                    <Text style={styles.comingSoonText}>Coming Soon</Text>
                  </View>
                )}
              </View>
              <Text style={styles.serviceDescription}>{item.description}</Text>
              <Text style={styles.serviceCategory}>{item.category}</Text>
              {item.stats && item.stats.length > 0 && (
                <View style={styles.statsRow}>
                  {item.stats.map((stat, i) => (
                    <View key={i} style={styles.statItem}>
                      <Text style={styles.statValue}>{stat.value}</Text>
                      <Text style={styles.statLabel}>{stat.label}</Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
            <View style={styles.chevronWrapper}>
              <Text style={styles.chevron}>›</Text>
            </View>
          </View>
        </LinearGradient>
      </TouchableOpacity>
    );
  };

  const renderSkeleton = () => (
    <View style={styles.serviceCard}>
      <View style={styles.skeletonContent}>
        <Skeleton style={styles.skeletonIcon} />
        <View style={styles.skeletonInfo}>
          <Skeleton style={styles.skeletonTitle} />
          <Skeleton style={styles.skeletonDesc} />
          <Skeleton style={styles.skeletonCategory} />
        </View>
      </View>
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
            <Text style={styles.headerTitle}>Services</Text>
            <Text style={styles.headerSubtitle}>Discover mini-apps powered by Boxo</Text>
          </View>
        </LinearGradient>
      </View>

      <ScrollView
        style={styles.scrollView}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[EataTokens.colors.primary]}
            progressBackgroundColor={EataTokens.colors.surface}
          />
        }
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Available Now</Text>
          <FlatList scrollEnabled={false}
            data={SERVICES.filter(s => !s.comingSoon)}
            keyExtractor={item => item.id}
            renderItem={renderService}
            ItemSeparatorComponent={() => <View style={styles.separator} />}
            ListEmptyComponent={
              <EmptyState
                icon="📦"
                title="No services available"
                subtitle="Check back soon for new mini-apps"
              />
            }
          />
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Coming Soon</Text>
          <FlatList scrollEnabled={false}
            data={SERVICES.filter(s => s.comingSoon)}
            keyExtractor={item => item.id}
            renderItem={renderService}
            ItemSeparatorComponent={() => <View style={styles.separator} />}
            ListEmptyComponent={
              <EmptyState
                icon="🚧"
                title="No upcoming services"
                subtitle="New mini-apps in development"
              />
            }
          />
        </View>

        <View style={styles.footerNote}>
          <Text style={styles.footerText}>
            All services powered by <Text style={styles.boxoText}>Boxo</Text> mini-app platform.
            Secure payments via EataPay wallet.
          </Text>
        </View>
      </ScrollView>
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

  scrollView: { flex: 1 },
  scrollContent: { paddingBottom: 100 },

  section: { padding: 16, paddingTop: 8 },
  sectionTitle: { color: EataTokens.colors.textSecondary, fontSize: 12, fontWeight: '800', letterSpacing: 0.5, textTransform: 'uppercase', marginBottom: 12 },

  serviceCard: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
    overflow: 'hidden',
  },
  gradientCard: {
    flex: 1,
    borderRadius: 16,
    padding: 16,
  },
  serviceContent: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  iconWrapper: { width: 56, height: 56, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  serviceIcon: { fontSize: 28 },
  serviceInfo: { flex: 1, gap: 4 },
  serviceHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  serviceName: { color: EataTokens.colors.white, fontSize: 18, fontWeight: '800' },
  comingSoonBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.2)' },
  comingSoonText: { color: EataTokens.colors.white, fontSize: 9, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  serviceDescription: { color: 'rgba(255,255,255,0.8)', fontSize: 13, lineHeight: 18 },
  serviceCategory: { color: 'rgba(255,255,255,0.6)', fontSize: 10, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  statsRow: { flexDirection: 'row', gap: 16, marginTop: 8 },
  statItem: { gap: 2 },
  statValue: { color: EataTokens.colors.white, fontSize: 13, fontWeight: '800' },
  statLabel: { color: 'rgba(255,255,255,0.6)', fontSize: 9, fontWeight: '600', textTransform: 'uppercase' },
  chevronWrapper: { paddingLeft: 8 },
  chevron: { color: 'rgba(255,255,255,0.5)', fontSize: 24, fontWeight: '300' },

  separator: { height: 8 },

  footerNote: { padding: 20, alignItems: 'center', borderTopWidth: 1, borderTopColor: EataTokens.colors.border, marginTop: 8 },
  footerText: { color: EataTokens.colors.textMuted, fontSize: 11, textAlign: 'center', lineHeight: 18 },
  boxoText: { color: EataTokens.colors.primary, fontWeight: '700' },

  // Skeleton styles (not used directly but kept for reference)
  skeletonContent: { flexDirection: 'row', gap: 16 },
  skeletonIcon: { width: 56, height: 56, borderRadius: 16 },
  skeletonInfo: { flex: 1, gap: 8 },
  skeletonTitle: { height: 22, borderRadius: 4, width: '60%' },
  skeletonDesc: { height: 16, borderRadius: 4, width: '80%' },
  skeletonCategory: { height: 12, borderRadius: 4, width: '40%' },
});