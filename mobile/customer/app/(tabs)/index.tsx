/**
 * EataLyft Customer App — Home Screen (redesigned).
 * Matches the reference design: header → location+search → promo carousel →
 * 2×2 service grid → quick ride banner → wallet card → stats → bottom section.
 */

import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Dimensions, Pressable, ImageBackground,
} from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import { useAuthStore, useNotificationStore } from '../../../shared/store';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { useEffect, useRef, useState } from 'react';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

const { width } = Dimensions.get('window');
const CARD_W = (width - Spacing.md * 2 - Spacing.sm) / 2;

// ─── Data constants ────────────────────────────────────────────────────────────

const PROMO_SLIDES = [
  {
    id: 'bus',
    headline: 'TRAVEL SMARTER\nACROSS CAMEROON',
    sub: 'Book bus tickets in seconds\nand travel with comfort',
    cta: 'BOOK NOW',
    route: '/bus/',
    img: 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=800&q=80',
  },
  {
    id: 'hotel',
    headline: 'STAY WELL\nWHEREVER YOU GO',
    sub: 'Find comfortable hotel stays\nwith secure XAF payments',
    cta: 'EXPLORE HOTELS',
    route: '/hotel/',
    img: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=800&q=80',
  },
];

const SERVICES = [
  {
    id: 'bus', title: 'BUS TRAVEL', sub: 'Book tickets to any destination',
    badge: '1,200+ Routes', variant: 'red' as const,
    img: 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=600&q=80',
    route: '/bus/',
  },
  {
    id: 'hotel', title: 'HOTEL STAYS', sub: 'Comfortable stays with secure XAF payments',
    badge: 'Core service', variant: 'black' as const,
    img: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=600&q=80',
    route: '/hotel/',
  },
  {
    id: 'handyman', title: 'HANDYMAN', sub: 'Trusted help for repairs and maintenance',
    badge: 'Core service', variant: 'white' as const,
    img: 'https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=600&q=80',
    route: null,
  },
  {
    id: 'agent', title: 'AGENT DELIVERY', sub: 'Request, assign, fulfill, and confirm',
    badge: 'Agent fulfillment', variant: 'white' as const,
    img: 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=600&q=80',
    route: null,
  },
];

// ─── Sub-components ─────────────────────────────────────────────────────────

function ServiceCard({
  title, sub, badge, variant, img, live, route, onPress,
}: {
  title: string; sub: string; badge: string;
  variant: 'red' | 'black' | 'white'; img: string;
  live?: boolean; route?: string | null; onPress: () => void;
}) {
  const bg = variant === 'red' ? '#E31E24' : variant === 'black' ? '#0D0D0D' : '#FFFFFF';
  const titleColor = variant === 'white' ? '#111' : '#FFF';
  const subColor = variant === 'white' ? '#666' : 'rgba(255,255,255,0.7)';
  const badgeBg = variant === 'white' ? 'rgba(227,30,36,0.1)' : 'rgba(255,255,255,0.15)';
  const badgeColor = variant === 'white' ? '#E31E24' : '#FFF';

  return (
    <Pressable onPress={onPress} style={[s.serviceCard, { backgroundColor: bg, borderColor: variant === 'white' ? '#eee' : 'transparent' }]}>
      {/* Photo */}
      <View style={s.serviceImgWrap}>
        <Image source={{ uri: img }} style={s.serviceImg} contentFit="cover" />
        {/* Blend gradient */}
        <LinearGradient
          colors={[bg, bg + '80', 'transparent']}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
          style={StyleSheet.absoluteFillObject}
        />
      </View>
      {/* Live pill */}
      {live && (
        <View style={s.livePill}>
          <Text style={s.livePillText}>● LIVE</Text>
        </View>
      )}
      {/* Content */}
      <View style={s.serviceContent}>
        <Text style={[s.serviceTitle, { color: titleColor }]}>{title}</Text>
        <Text style={[s.serviceSub, { color: subColor }]}>{sub}</Text>
        <View style={s.serviceBadgeRow}>
          <View style={[s.serviceBadge, { backgroundColor: badgeBg }]}>
            <Text style={[s.serviceBadgeText, { color: badgeColor }]}>{badge}</Text>
          </View>
          <View style={[s.serviceArrow, { backgroundColor: variant === 'white' ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.2)' }]}>
            <Text style={{ color: titleColor, fontSize: 13 }}>›</Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

// ─── Main screen ─────────────────────────────────────────────────────────────

export default function HomeScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const { unreadCount } = useNotificationStore();
  const insets = useSafeAreaInsets();
  const firstName = user?.displayName?.split(' ')[0] || 'there';
  const [slide, setSlide] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Auto-rotate carousel
  useEffect(() => {
    timerRef.current = setInterval(() => setSlide(c => (c + 1) % PROMO_SLIDES.length), 4000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, []);

  const promo = PROMO_SLIDES[slide];

  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      {/* ── Sticky Header ── */}
      <View style={s.header}>
        {/* Row 1: Logo + Bell + Wallet */}
        <View style={s.headerRow}>
          <Text style={s.logoEata}>EATA<Text style={s.logoLyft}>LYFT</Text></Text>
          <View style={s.headerRight}>
            <TouchableOpacity style={s.bellBtn} onPress={() => router.push('/notifications')}>
              <Text style={s.bellIcon}>🔔</Text>
              {unreadCount > 0 && (
                <View style={s.bellBadge}><Text style={s.bellBadgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text></View>
              )}
            </TouchableOpacity>
            <TouchableOpacity style={s.walletPill} onPress={() => router.push('/(tabs)/wallet')}>
              <Text style={s.walletIcon}>💳</Text>
              <Text style={s.walletText}>XAF {user ? '—' : '0'}</Text>
            </TouchableOpacity>
          </View>
        </View>
        {/* Row 2: Location + Search */}
        <View style={s.searchRow}>
          <TouchableOpacity style={s.locationBtn}>
            <Text style={s.pinIcon}>📍</Text>
            <Text style={s.cityName} numberOfLines={1}>Cameroon</Text>
            <Text style={s.chevron}>⌄</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.searchBar}>
            <Text style={s.searchIcon}>🔍</Text>
            <Text style={s.searchText}>Search buses, hotels, care, and Agents...</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView style={s.scroll} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 80 }}>

        {/* ── Hero Promo Carousel ── */}
        <View style={s.carouselWrap}>
          <View style={s.carousel}>
            <Image source={{ uri: promo.img }} style={StyleSheet.absoluteFillObject} contentFit="cover" />
            <LinearGradient
              colors={['rgba(200,29,35,0.95)', 'rgba(227,30,36,0.85)', 'rgba(227,30,36,0.2)']}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
              style={StyleSheet.absoluteFillObject}
            />
            <View style={s.carouselContent}>
              <Text style={s.carouselHeadline}>{promo.headline}</Text>
              <Text style={s.carouselSub}>{promo.sub}</Text>
              <TouchableOpacity style={s.ctaBtn} onPress={() => router.push(promo.route as any)}>
                <Text style={s.ctaBtnText}>{promo.cta}  ›</Text>
              </TouchableOpacity>
            </View>
            {/* Dots */}
            <View style={s.dots}>
              {PROMO_SLIDES.map((_, i) => (
                <View key={i} style={[s.dot, i === slide && s.dotActive]} />
              ))}
            </View>
          </View>
        </View>

        {/* ── Service Grid 2×2 ── */}
        <View style={s.grid}>
          {SERVICES.map(svc => (
            <ServiceCard
              key={svc.id}
              {...svc}
              onPress={() => svc.route ? router.push(svc.route as any) : null}
            />
          ))}
        </View>

        {/* ── Agent Fulfillment Banner ── */}
        <TouchableOpacity style={s.quickRide} onPress={() => router.push('/services/')}>
          <View style={s.quickRideLeft}>
            <View style={s.quickRideIcon}>
              <Text style={{ fontSize: 18 }}>📦</Text>
            </View>
            <View>
              <Text style={s.quickRideTitle}>AGENT FULFILLMENT</Text>
              <Text style={s.quickRideSub}>Request, assign, fulfill, and confirm without live GPS</Text>
            </View>
          </View>
          <View style={s.quickRideArrow}>
            <Text style={{ color: '#E31E24', fontSize: 18 }}>›</Text>
          </View>
        </TouchableOpacity>

        {/* ── Wallet Card ── */}
        <View style={s.walletCard}>
          <View style={s.walletCardTop}>
            <Text style={s.walletCardLabel}>EATAPAY WALLET</Text>
            <TouchableOpacity onPress={() => router.push('/(tabs)/wallet')}>
              <Text style={s.walletViewAll}>View All</Text>
            </TouchableOpacity>
          </View>
          <Text style={s.walletBalance}>XAF 0.00</Text>
          <Text style={s.walletTrend}>▲ +0.0% This Month</Text>
          <View style={s.walletDivider} />
          <View style={s.walletActions}>
            {[
              { label: 'Add Money', icon: '+', red: true,  route: '/(tabs)/wallet' },
              { label: 'Send',      icon: '↗', red: false, route: '/(tabs)/wallet' },
              { label: 'Receive',   icon: '↙', red: false, route: '/(tabs)/wallet' },
              { label: 'Scan QR',   icon: '▦', red: false, route: '/(tabs)/wallet' },
            ].map(a => (
              <TouchableOpacity key={a.label} style={s.walletAction} onPress={() => router.push(a.route as any)}>
                <View style={[s.walletActionIcon, { backgroundColor: a.red ? '#E31E24' : 'rgba(255,255,255,0.12)' }]}>
                  <Text style={s.walletActionIconText}>{a.icon}</Text>
                </View>
                <Text style={s.walletActionLabel}>{a.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* ── Monthly Stats ── */}
        <View style={s.stats}>
          {[
            { icon: '🚌', label: 'Bus Tickets',  n: 0 },
            { icon: '📦', label: 'Parcels Sent', n: 0 },
            { icon: '🏨', label: 'Hotel Stays',   n: 0 },
            { icon: '🛠️', label: 'Care Requests', n: 0 },
          ].map(st => (
            <View key={st.label} style={s.statCard}>
              <Text style={s.statIcon}>{st.icon}</Text>
              <Text style={s.statCount}>{st.n}</Text>
              <Text style={s.statLabel}>{st.label}</Text>
              <Text style={s.statSub}>This Month</Text>
            </View>
          ))}
        </View>

      </ScrollView>
    </View>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F6F6F8' },

  // Header
  header: { backgroundColor: '#FFF', paddingHorizontal: Spacing.md, paddingBottom: Spacing.sm, gap: 10, borderBottomWidth: 1, borderBottomColor: '#F0F0F0' },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 6 },
  logoEata: { fontSize: 22, fontWeight: '900', color: '#111', letterSpacing: -1 },
  logoLyft: { color: '#E31E24' },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bellBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#F6F6F8', alignItems: 'center', justifyContent: 'center' },
  bellIcon: { fontSize: 17 },
  bellBadge: { position: 'absolute', top: 2, right: 2, backgroundColor: '#E31E24', borderRadius: 8, minWidth: 16, height: 16, alignItems: 'center', justifyContent: 'center' },
  bellBadgeText: { color: '#FFF', fontSize: 9, fontWeight: '900' },
  walletPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#111', paddingHorizontal: 12, height: 38, borderRadius: 19 },
  walletIcon: { fontSize: 13 },
  walletText: { color: '#FFF', fontSize: 12, fontWeight: '900' },

  // Search row
  searchRow: { flexDirection: 'row', gap: 8, paddingBottom: 4 },
  locationBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#F6F6F8', borderRadius: 12, paddingHorizontal: 10, height: 42, borderWidth: 1, borderColor: '#E8E8E8', maxWidth: 130 },
  pinIcon: { fontSize: 13 },
  cityName: { fontSize: 12, fontWeight: '700', color: '#111', flex: 1 },
  chevron: { fontSize: 14, color: '#888' },
  searchBar: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#F6F6F8', borderRadius: 12, paddingHorizontal: 12, height: 42, borderWidth: 1, borderColor: '#E8E8E8' },
  searchIcon: { fontSize: 14 },
  searchText: { color: '#999', fontSize: 12, fontWeight: '500', flex: 1 },

  scroll: { flex: 1 },

  // Promo carousel
  carouselWrap: { padding: Spacing.md, paddingBottom: 0 },
  carousel: { height: 180, borderRadius: 20, overflow: 'hidden', position: 'relative' },
  carouselContent: { position: 'absolute', left: 16, right: '45%', top: 0, bottom: 0, justifyContent: 'center', gap: 6 },
  carouselHeadline: { color: '#FFF', fontSize: 16, fontWeight: '900', lineHeight: 20 },
  carouselSub: { color: 'rgba(255,255,255,0.8)', fontSize: 10, lineHeight: 14 },
  ctaBtn: { alignSelf: 'flex-start', backgroundColor: '#FFF', paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, marginTop: 4 },
  ctaBtnText: { color: '#E31E24', fontSize: 10, fontWeight: '900', letterSpacing: 0.5 },
  dots: { position: 'absolute', bottom: 10, left: '50%', flexDirection: 'row', gap: 5, transform: [{ translateX: -16 }] },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.5)' },
  dotActive: { width: 18, backgroundColor: '#FFF' },

  // Service grid
  grid: { flexDirection: 'row', flexWrap: 'wrap', padding: Spacing.md, gap: Spacing.sm },
  serviceCard: { width: CARD_W, minHeight: 150, borderRadius: 18, overflow: 'hidden', borderWidth: 1, position: 'relative', padding: 12, justifyContent: 'flex-end' },
  serviceImgWrap: { ...StyleSheet.absoluteFillObject },
  serviceImg: { width: '100%', height: '100%' },
  livePill: { position: 'absolute', top: 8, right: 8, backgroundColor: '#E31E24', borderRadius: 999, paddingHorizontal: 7, paddingVertical: 3 },
  livePillText: { color: '#FFF', fontSize: 8, fontWeight: '900', letterSpacing: 0.5 },
  serviceContent: { gap: 4 },
  serviceTitle: { fontSize: 12, fontWeight: '900', letterSpacing: -0.3 },
  serviceSub: { fontSize: 9, fontWeight: '500', lineHeight: 12 },
  serviceBadgeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  serviceBadge: { borderRadius: 999, paddingHorizontal: 7, paddingVertical: 3 },
  serviceBadgeText: { fontSize: 8, fontWeight: '900' },
  serviceArrow: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },

  // Quick ride
  quickRide: { marginHorizontal: Spacing.md, marginTop: 0, marginBottom: 0, backgroundColor: '#FFF', borderRadius: 18, padding: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderColor: '#F0F0F0' },
  quickRideLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  quickRideIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: 'rgba(227,30,36,0.1)', alignItems: 'center', justifyContent: 'center' },
  quickRideTitle: { fontSize: 13, fontWeight: '900', color: '#111', letterSpacing: -0.3 },
  quickRideSub: { fontSize: 10, color: '#888', fontWeight: '500', marginTop: 1 },
  quickRideArrow: { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(227,30,36,0.08)', alignItems: 'center', justifyContent: 'center' },

  // Wallet card
  walletCard: { margin: Spacing.md, marginBottom: 0, backgroundColor: '#0D0D0D', borderRadius: 22, padding: 16, gap: 10 },
  walletCardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  walletCardLabel: { color: 'rgba(255,255,255,0.5)', fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  walletViewAll: { color: 'rgba(255,255,255,0.5)', fontSize: 10, fontWeight: '900' },
  walletBalance: { color: '#FFF', fontSize: 28, fontWeight: '900', letterSpacing: -1 },
  walletTrend: { color: '#1FAE5C', fontSize: 11, fontWeight: '700' },
  walletDivider: { height: 1, backgroundColor: 'rgba(255,255,255,0.08)' },
  walletActions: { flexDirection: 'row', justifyContent: 'space-around' },
  walletAction: { alignItems: 'center', gap: 6 },
  walletActionIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  walletActionIconText: { color: '#FFF', fontSize: 18, fontWeight: '700' },
  walletActionLabel: { color: 'rgba(255,255,255,0.6)', fontSize: 9, fontWeight: '700' },

  // Stats
  stats: { flexDirection: 'row', margin: Spacing.md, marginBottom: 0, gap: Spacing.sm },
  statCard: { flex: 1, backgroundColor: '#FFF', borderRadius: 16, padding: 10, alignItems: 'center', gap: 3, borderWidth: 1, borderColor: '#F0F0F0' },
  statIcon: { fontSize: 18 },
  statCount: { fontSize: 17, fontWeight: '900', color: '#111' },
  statLabel: { fontSize: 8, fontWeight: '700', color: '#444', textAlign: 'center' },
  statSub: { fontSize: 7, color: '#AAA', fontWeight: '500' },
});
