import { useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity,
  Image, ActivityIndicator, Pressable,
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { useAuthStore, useNotificationStore } from '../../../shared/store';
import { useRealtimeCollection } from '../../../shared/hooks';
import { Hotel, HotelCategory } from '../../../shared/types';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { calculateDistance, formatCurrency, getInitials } from '../../../shared/utils';
import { HapticButton, EmptyState } from '../../../shared/components';

const CATEGORIES: { id: HotelCategory | 'all'; label: string; icon: string }[] = [
  { id: 'all',        label: 'All',         icon: '🏠' },
  { id: 'hotel',      label: 'Hotels',      icon: '🏨' },
  { id: 'guesthouse', label: 'Guesthouses', icon: '🏡' },
  { id: 'motel',      label: 'Motels',      icon: '🛏️' },
  { id: 'resort',     label: 'Resorts',     icon: '🌴' },
  { id: 'lodge',      label: 'Lodges',      icon: '⛰️' },
  { id: 'apartment',  label: 'Apartments',  icon: '🏢' },
];

const TOP_TOWNS = [
  { id: 'douala',   name: 'Douala',   image: 'https://images.unsplash.com/photo-1604228898747-d1820f37b71b?w=400' },
  { id: 'yaounde',  name: 'Yaoundé',  image: 'https://images.unsplash.com/photo-1567899378494-47b22a2ae96a?w=400' },
  { id: 'limbe',    name: 'Limbe',    image: 'https://images.unsplash.com/photo-1506929562872-bb421503ef21?w=400' },
  { id: 'kribi',    name: 'Kribi',    image: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=400' },
  { id: 'buea',     name: 'Buea',     image: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?w=400' },
  { id: 'bamenda',  name: 'Bamenda',  image: 'https://images.unsplash.com/photo-1510797215324-95aa89f43c33?w=400' },
  { id: 'bafoussam',name: 'Bafoussam',image: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=400' },
];

export default function HotelDiscoveryScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const { unreadCount } = useNotificationStore();

  const [search, setSearch] = useState('');
  const [activeCat, setActiveCat] = useState<HotelCategory | 'all'>('all');
  const [activeTown, setActiveTown] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());

  const { data: hotels, loading } = useRealtimeCollection<Hotel>(
    'hotels',
    [{ field: 'status', op: '==', value: 'active' }],
    'rating',
    100,
  );

  useEffect(() => {
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;
      try {
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      } catch {}
    })();
  }, []);

  const enriched = useMemo(() => {
    return hotels.map(h => ({
      ...h,
      _distanceKm: coords && h.location?.latitude
        ? calculateDistance(coords.lat, coords.lng, h.location.latitude, h.location.longitude)
        : null,
    }));
  }, [hotels, coords]);

  const filtered = useMemo(() => {
    let list = enriched;
    if (activeCat !== 'all') list = list.filter(h => (h.category || '').toLowerCase() === activeCat);
    if (activeTown) list = list.filter(h => (h.city || h.address || '').toLowerCase().includes(activeTown));
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(h => h.name?.toLowerCase().includes(q) || h.address?.toLowerCase().includes(q));
    }
    return list.sort((a, b) => {
      if (a._distanceKm != null && b._distanceKm != null) return a._distanceKm - b._distanceKm;
      return (b.rating || 0) - (a.rating || 0);
    });
  }, [enriched, activeCat, activeTown, search]);

  const toggleFav = (id: string) => {
    setFavorites(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const firstName = (user?.displayName || 'Friend').split(' ')[0];

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Header */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.welcome}>Welcome to:</Text>
          <Text style={styles.brand}>
            <Text style={{ color: Colors.primary }}>EataLyft</Text>
            <Text style={{ color: Colors.white }}>, {firstName}!</Text>
          </Text>
        </View>
        <TouchableOpacity style={styles.bellBtn} onPress={() => router.push('/notifications' as any)} activeOpacity={0.8}>
          <Text style={{ fontSize: 18 }}>🔔</Text>
          {unreadCount > 0 && <View style={styles.bellDot} />}
        </TouchableOpacity>
        <TouchableOpacity onPress={() => router.push('/(tabs)/profile' as any)} activeOpacity={0.8}>
          {user?.photoURL
            ? <Image source={{ uri: user.photoURL }} style={styles.avatar} />
            : <View style={styles.avatarFallback}><Text style={styles.avatarText}>{getInitials(user?.displayName || 'U')}</Text></View>}
        </TouchableOpacity>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 100 }}>
        {/* Bookable stays (new backend) */}
        <TouchableOpacity
          style={{ backgroundColor: Colors.primary, borderRadius: 14, padding: 14, marginBottom: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
          onPress={() => router.push('/hotel/search' as any)}
          accessibilityRole="button"
          accessibilityLabel="Search and book stays"
          activeOpacity={0.85}
        >
          <Text style={{ color: Colors.white, fontWeight: '800', fontSize: 15 }}>🛏️ Search & book stays</Text>
          <Text style={{ color: Colors.white, fontWeight: '800' }}>→</Text>
        </TouchableOpacity>
        {/* Search */}
        <View style={styles.searchRow}>
          <View style={styles.searchBox}>
            <Text style={styles.searchIcon}>🔎</Text>
            <TextInput
              style={styles.searchInput}
              placeholder="Search hotels, lodges, towns…"
              placeholderTextColor={Colors.textMuted}
              value={search}
              onChangeText={setSearch}
              returnKeyType="search"
            />
          </View>
          <TouchableOpacity style={styles.filterBtn} activeOpacity={0.8}>
            <Text style={{ fontSize: 16, color: Colors.white }}>⚙︎</Text>
          </TouchableOpacity>
        </View>

        {/* Categories */}
        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>Categories <Text style={styles.sectionCount}>({CATEGORIES.length - 1})</Text></Text>
          <TouchableOpacity><Text style={styles.viewAll}>View all</Text></TouchableOpacity>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catRow}>
          {CATEGORIES.map(c => {
            const active = activeCat === c.id;
            return (
              <HapticButton
                key={c.id}
                haptic="selection"
                style={[styles.catChip, active && styles.catChipActive] as any}
                onPress={() => setActiveCat(c.id)}
              >
                <Text style={styles.catIcon}>{c.icon}</Text>
                <Text style={[styles.catLabel, active && { color: Colors.white }]}>{c.label}</Text>
              </HapticButton>
            );
          })}
        </ScrollView>

        {/* Top towns carousel */}
        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>Top towns</Text>
          {activeTown && (
            <TouchableOpacity onPress={() => setActiveTown(null)}>
              <Text style={styles.viewAll}>Clear</Text>
            </TouchableOpacity>
          )}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.townRow}>
          {TOP_TOWNS.map(t => {
            const active = activeTown === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => setActiveTown(active ? null : t.id)}
                style={({ pressed }) => [styles.townCard, pressed && { opacity: 0.85 }]}
              >
                <Image source={{ uri: t.image }} style={styles.townImage} />
                <View style={[styles.townOverlay, active && { backgroundColor: Colors.primary + 'DD' }]} />
                <Text style={styles.townName}>{t.name}</Text>
                {active && <View style={styles.townCheck}><Text style={{ color: Colors.white, fontSize: 12 }}>✓</Text></View>}
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Listings */}
        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>Nearby Listings <Text style={styles.sectionCount}>({filtered.length})</Text></Text>
          <TouchableOpacity><Text style={styles.viewAll}>View all</Text></TouchableOpacity>
        </View>

        {loading ? (
          <ActivityIndicator color={Colors.primary} style={{ marginTop: Spacing.xl }} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon="🏨"
            title="No stays match your filters"
            subtitle="Try a different town or category, or clear your search."
          />
        ) : (
          <View style={{ paddingHorizontal: Spacing.md, gap: Spacing.md }}>
            {filtered.map(h => (
              <HotelCard
                key={h.id}
                hotel={h}
                isFav={favorites.has(h.id)}
                onFav={() => toggleFav(h.id)}
                onOpen={() => router.push(`/hotel/${h.id}` as any)}
              />
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function HotelCard({
  hotel, isFav, onFav, onOpen,
}: { hotel: Hotel & { _distanceKm: number | null }; isFav: boolean; onFav: () => void; onOpen: () => void }) {
  const photo = hotel.photoUrl || hotel.photos?.[0]
    || `https://picsum.photos/seed/${hotel.id}/600/400`;
  const subtitle = hotel.category
    ? `${hotel.category[0].toUpperCase()}${hotel.category.slice(1)}`
    : 'Stay';
  const distanceLabel = hotel._distanceKm != null
    ? `${hotel._distanceKm.toFixed(1)}km away`
    : '—';

  return (
    <Pressable
      onPress={onOpen}
      style={({ pressed }) => [styles.card, pressed && { transform: [{ scale: 0.99 }] }]}
    >
      <View style={styles.cardImageWrap}>
        <Image source={{ uri: photo }} style={styles.cardImage} />
        <TouchableOpacity style={styles.heartBtn} onPress={onFav} activeOpacity={0.85} hitSlop={8}>
          <Text style={{ fontSize: 16 }}>{isFav ? '❤️' : '🤍'}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.cardBody}>
        <View style={styles.cardLine}>
          <Text style={styles.cardTitle} numberOfLines={1}>
            <Text style={{ color: Colors.textMuted, fontSize: 13 }}>🏨 </Text>
            {hotel.name}
            {hotel.category ? <Text style={styles.cardTitleMeta}>  ({subtitle})</Text> : null}
          </Text>
          <Text style={styles.distance}>{distanceLabel}</Text>
        </View>

        <View style={styles.cardLine}>
          <Text style={styles.cardAddress} numberOfLines={1}>📍 {hotel.address || hotel.city || '—'}</Text>
          {hotel.isVerified && (
            <View style={styles.verifiedPill}>
              <Text style={styles.verifiedText}>✓ Verified</Text>
            </View>
          )}
        </View>

        <View style={[styles.cardLine, { marginTop: 8 }]}>
          <View>
            <Text style={styles.priceValue}>{formatCurrency(hotel.pricePerNight || 25000)}</Text>
            <Text style={styles.priceUnit}>/ night</Text>
          </View>
          <HapticButton haptic="medium" style={styles.requestBtn as any} onPress={onOpen}>
            <Text style={styles.requestText}>Send request ↗</Text>
          </HapticButton>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },

  header: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: Spacing.md, paddingTop: 56, paddingBottom: Spacing.sm,
  },
  welcome: { ...Fonts.regular, fontSize: 12, color: Colors.textMuted },
  brand: { ...Fonts.extrabold, fontSize: 20, marginTop: 2 },
  bellBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: Colors.surface, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: Colors.border,
  },
  bellDot: { position: 'absolute', top: 8, right: 9, width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.primary, borderWidth: 1.5, borderColor: Colors.background },
  avatar: { width: 40, height: 40, borderRadius: 20 },
  avatarFallback: { width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' },
  avatarText: { ...Fonts.bold, color: Colors.white, fontSize: 13 },

  searchRow: {
    flexDirection: 'row', gap: 8,
    paddingHorizontal: Spacing.md, paddingTop: Spacing.sm,
  },
  searchBox: {
    flex: 1, flexDirection: 'row', alignItems: 'center',
    backgroundColor: Colors.surface, borderRadius: BorderRadius.full,
    paddingHorizontal: 14, paddingVertical: 4,
    borderWidth: 1, borderColor: Colors.border,
  },
  searchIcon: { fontSize: 14, marginRight: 8, opacity: 0.7 },
  searchInput: { flex: 1, color: Colors.white, fontSize: 14, paddingVertical: 12 },
  filterBtn: {
    width: 48, height: 48, borderRadius: 24,
    backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center',
  },

  sectionRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: Spacing.md, paddingTop: Spacing.lg, paddingBottom: Spacing.sm,
  },
  sectionTitle: { ...Fonts.extrabold, fontSize: 18, color: Colors.white },
  sectionCount: { ...Fonts.regular, fontSize: 14, color: Colors.textMuted },
  viewAll: { ...Fonts.semibold, fontSize: 13, color: Colors.primary },

  catRow: { paddingHorizontal: Spacing.md, gap: 8, paddingBottom: 4 },
  catChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 14, paddingVertical: 12,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border,
  },
  catChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  catIcon: { fontSize: 16 },
  catLabel: { ...Fonts.bold, fontSize: 13, color: Colors.textSecondary },

  townRow: { paddingHorizontal: Spacing.md, gap: 10, paddingBottom: 4 },
  townCard: { width: 120, height: 80, borderRadius: BorderRadius.md, overflow: 'hidden' },
  townImage: { width: '100%', height: '100%', position: 'absolute' },
  townOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.45)' },
  townName: {
    ...Fonts.extrabold, color: Colors.white, fontSize: 14,
    position: 'absolute', bottom: 8, left: 10, right: 10,
  },
  townCheck: {
    position: 'absolute', top: 6, right: 6,
    width: 22, height: 22, borderRadius: 11,
    backgroundColor: Colors.white + '33',
    alignItems: 'center', justifyContent: 'center',
  },

  card: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.xl,
    overflow: 'hidden', borderWidth: 1, borderColor: Colors.border,
  },
  cardImageWrap: { width: '100%', aspectRatio: 16 / 10, position: 'relative' },
  cardImage: { width: '100%', height: '100%' },
  heartBtn: {
    position: 'absolute', top: 12, right: 12,
    width: 34, height: 34, borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.95)',
    alignItems: 'center', justifyContent: 'center',
  },
  cardBody: { padding: Spacing.md, gap: 6 },
  cardLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  cardTitle: { ...Fonts.extrabold, fontSize: 15, color: Colors.white, flex: 1 },
  cardTitleMeta: { ...Fonts.regular, fontSize: 12, color: Colors.textMuted },
  distance: { ...Fonts.semibold, fontSize: 12, color: Colors.textSecondary },
  cardAddress: { ...Fonts.regular, fontSize: 12, color: Colors.textMuted, flex: 1 },
  verifiedPill: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 8, paddingVertical: 2, borderRadius: BorderRadius.full, backgroundColor: Colors.success + '22' },
  verifiedText: { ...Fonts.bold, fontSize: 10, color: Colors.success },
  priceValue: { ...Fonts.extrabold, fontSize: 16, color: Colors.white },
  priceUnit: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted },
  requestBtn: { backgroundColor: Colors.primary, paddingHorizontal: 16, paddingVertical: 11, borderRadius: BorderRadius.full },
  requestText: { ...Fonts.bold, color: Colors.white, fontSize: 12 },
});
