/**
 * EataLyft Customer App — Home Screen (redesigned for v2).
 * Header → location+search → promo carousel → service grid → wallet card → stats.
 */

import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Dimensions, Pressable,
} from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import { useAuthStore, useNotificationStore } from '@shared/store';
import { useEffect, useRef, useState } from 'react';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { EataTokens } from '@theme/tokens';

const { width } = Dimensions.get('window');
const CARD_W = (width - 16 * 2 - 8) / 2;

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
    id: 'esim',
    headline: 'STAY CONNECTED\nEVERYWHERE',
    sub: 'Instant eSIM activation\nfor 200+ countries',
    cta: 'GET eSIM',
    route: '/esim',
    img: 'https://images.unsplash.com/photo-1558346490-a72e53ae2d4f?auto=format&fit=crop&w=800&q=80',
  },
  {
    id: 'hotel',
    headline: 'STAY WELL\nWHEREVER YOU GO',
    sub: 'Find comfortable hotel stays\nwith secure XAF payments',
    cta: 'EXPLORE HOTELS',
    route: '/hotels',
    img: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=800&q=80',
  },
];

const SERVICES = [
  {
    id: 'bus',
    title: 'BUS TRAVEL',
    sub: 'Book tickets to 1,200+ routes',
    badge: '1,200+ Routes',
    variant: 'red' as const,
    img: 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=600&q=80',
    route: '/bus/',
  },
  {
    id: 'hotel',
    title: 'HOTEL STAYS',
    sub: 'Comfortable stays with secure XAF payments',
    badge: 'Core service',
    variant: 'black' as const,
    img: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=600&q=80',
    route: '/hotels',
  },
  {
    id: 'esim',
    title: 'eSIM & DATA',
    sub: 'Instant activation for 200+ countries',
    badge: '200+ Countries',
    variant: 'blue' as const,
    img: 'https://images.unsplash.com/photo-1558346490-a72e53ae2d4f?auto=format&fit=crop&w=600&q=80',
    route: '/esim',
  },
  {
    id: 'giftcards',
    title: 'GIFT CARDS',
    sub: 'Netflix, Steam, Xbox, Apple & 50+ brands',
    badge: '50+ Brands',
    variant: 'pink' as const,
    img: 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=600&q=80',
    route: '/gift-cards',
  },
];

function ServiceCard({
  title, sub, badge, variant, img, route, onPress,
}: {
  title: string; sub: string; badge: string;
  variant: 'red' | 'black' | 'blue' | 'pink'; img: string;
  route?: string; onPress: () => void;
}) {
  const bg = variant === 'red' ? EataTokens.colors.primary
    : variant === 'black' ? EataTokens.colors.surface
    : variant === 'blue' ? '#0891b2'
    : '#ec4899';
  const titleColor = variant === 'black' ? EataTokens.colors.textPrimary : EataTokens.colors.white;
  const subColor = variant === 'black' ? EataTokens.colors.textMuted : 'rgba(255,255,255,0.7)';
  const badgeBg = variant === 'black' ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.15)';
  const badgeColor = variant === 'black' ? EataTokens.colors.textPrimary : EataTokens.colors.white;

  return (
    <Pressable onPress={onPress} style={[s.serviceCard, { backgroundColor: bg, borderColor: variant === 'black' ? EataTokens.colors.border : 'transparent' }]}>
      <View style={s.serviceImgWrap}>
        <Image source={{ uri: img }} style={s.serviceImg} contentFit="cover" />
        <LinearGradient
          colors={[bg, bg + '80', 'transparent']}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
          style={StyleSheet.absoluteFill}
        />
      </View>
      <View style={s.serviceContent}>
        <Text style={[s.serviceTitle, { color: titleColor }]}>{title}</Text>
        <Text style={[s.serviceSub, { color: subColor }]}>{sub}</Text>
        <View style={s.serviceBadgeRow}>
          <View style={[s.serviceBadge, { backgroundColor: badgeBg }]}>
            <Text style={[s.serviceBadgeText, { color: badgeColor }]}>{badge}</Text>
          </View>
          <View style={[s.serviceArrow, { backgroundColor: variant === 'black' ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.2)' }]}>
            <Text style={{ color: titleColor, fontSize: 13 }}>›</Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

export default function HomeScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const { unreadCount } = useNotificationStore();
  const insets = useSafeAreaInsets();
  const firstName = user?.displayName?.split(' ')[0] || 'there';
  const [slide, setSlide] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    timerRef.current = setInterval(() => setSlide(c => (c + 1) % PROMO_SLIDES.length), 5000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, []);

  const promo = PROMO_SLIDES[slide];

  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      {/* ── Sticky Header ── */}
      <View style={s.header}>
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
        <View style={s.searchRow}>
          <TouchableOpacity style={s.locationBtn}>
            <Text style={s.pinIcon}>📍</Text>
            <Text style={s.cityName} numberOfLines={1}>Cameroon</Text>
            <Text style={s.chevron}>⌄</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.searchBar}>
            <Text style={s.searchIcon}>🔍</Text>
            <Text style={s.searchText}>Search buses, hotels, eSIM, gift cards...</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView style={s.scroll} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 80 }}>

        {/* ── Hero Promo Carousel ── */}
        <View style={s.carouselWrap}>
          <View style={s.carousel}>
            <Image source={{ uri: promo.img }} style={StyleSheet.absoluteFill} contentFit="cover" />
            <LinearGradient
              colors={[EataTokens.colors.primary, EataTokens.colors.primaryDark, 'transparent']}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
              style={StyleSheet.absoluteFill}
            />
            <View style={s.carouselContent}>
              <Text style={s.carouselHeadline}>{promo.headline}</Text>
              <Text style={s.carouselSub}>{promo.sub}</Text>
              <TouchableOpacity style={s.ctaBtn} onPress={() => router.push(promo.route as any)}>
                <Text style={s.ctaBtnText}>{promo.cta}  ›</Text>
              </TouchableOpacity>
            </View>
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
              { label: 'Add Money', icon: '+', primary: true,  route: '/(tabs)/wallet' },
              { label: 'Send',      icon: '↗', primary: false, route: '/(tabs)/wallet' },
              { label: 'Receive',   icon: '↙', primary: false, route: '/(tabs)/wallet' },
              { label: 'Scan QR',   icon: '▦', primary: false, route: '/(tabs)/wallet' },
            ].map(a => (
              <TouchableOpacity key={a.label} style={s.walletAction} onPress={() => router.push(a.route as any)}>
                <View style={[s.walletActionIcon, { backgroundColor: a.primary ? EataTokens.colors.primary : 'rgba(255,255,255,0.12)' }]}>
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
            { icon: '🏨', label: 'Hotel Stays',   n: 0 },
            { icon: '📶', label: 'eSIM Plans',    n: 0 },
            { icon: '🎁', label: 'Gift Cards',    n: 0 },
          ].map(st => (
            <View key={st.label} style={s.statCard}>
              <Text style={s.statIcon}>{st.icon}</Text>
              <Text style={s.statCount}>{st.n}</Text>
              <Text style={s.statLabel}>{st.label}</Text>
              <Text style={s.statSub}>This Month</Text>
            </View>
          ))}
        </View>

        {/* ── CTA ── */}
        <TouchableOpacity style={s.ctaBanner} onPress={() => router.push('/(tabs)/services')}>
          <LinearGradient colors={[EataTokens.colors.primary, EataTokens.colors.primaryDark]} style={StyleSheet.absoluteFill} />
          <View style={s.ctaContent}>
            <Text style={s.ctaTitle}>Discover All Services</Text>
            <Text style={s.ctaSub}>eSIM, Gift Cards, Games, Hotels & more</Text>
            <Text style={s.ctaArrow}>Explore  ›</Text>
          </View>
        </TouchableOpacity>

      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: EataTokens.colors.lightBg },
  header: { backgroundColor: EataTokens.colors.lightSurface, paddingHorizontal: 16, paddingBottom: 12, gap: 10, borderBottomWidth: 1, borderBottomColor: EataTokens.colors.border },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 6 },
  logoEata: { fontSize: 22, fontWeight: '900', color: EataTokens.colors.textPrimary, letterSpacing: -1 },
  logoLyft: { color: EataTokens.colors.primary },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bellBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: EataTokens.colors.lightSurface, alignItems: 'center', justifyContent: 'center' },
  bellIcon: { fontSize: 17 },
  bellBadge: { position: 'absolute', top: 2, right: 2, backgroundColor: EataTokens.colors.primary, borderRadius: 8, minWidth: 16, height: 16, alignItems: 'center', justifyContent: 'center' },
  bellBadgeText: { color: EataTokens.colors.white, fontSize: 9, fontWeight: '900' },
  walletPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: EataTokens.colors.textPrimary, paddingHorizontal: 12, height: 38, borderRadius: 19 },
  walletIcon: { fontSize: 13 },
  walletText: { color: EataTokens.colors.white, fontSize: 12, fontWeight: '900' },
  searchRow: { flexDirection: 'row', gap: 8, paddingBottom: 4 },
  locationBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: EataTokens.colors.lightSurface, borderRadius: 12, paddingHorizontal: 10, height: 42, borderWidth: 1, borderColor: EataTokens.colors.border, maxWidth: 130 },
  pinIcon: { fontSize: 13 },
  cityName: { fontSize: 12, fontWeight: '700', color: EataTokens.colors.textPrimary, flex: 1 },
  chevron: { fontSize: 14, color: EataTokens.colors.textMuted },
  searchBar: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: EataTokens.colors.lightSurface, borderRadius: 12, paddingHorizontal: 12, height: 42, borderWidth: 1, borderColor: EataTokens.colors.border },
  searchIcon: { fontSize: 14 },
  searchText: { color: EataTokens.colors.textMuted, fontSize: 12, fontWeight: '500', flex: 1 },
  scroll: { flex: 1 },
  carouselWrap: { padding: 16, paddingBottom: 0 },
  carousel: { height: 180, borderRadius: 20, overflow: 'hidden', position: 'relative' },
  carouselContent: { position: 'absolute', left: 16, right: '45%', top: 0, bottom: 0, justifyContent: 'center', gap: 6 },
  carouselHeadline: { color: EataTokens.colors.white, fontSize: 16, fontWeight: '900', lineHeight: 20 },
  carouselSub: { color: 'rgba(255,255,255,0.8)', fontSize: 10, lineHeight: 14 },
  ctaBtn: { alignSelf: 'flex-start', backgroundColor: EataTokens.colors.white, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, marginTop: 4 },
  ctaBtnText: { color: EataTokens.colors.primary, fontSize: 10, fontWeight: '900', letterSpacing: 0.5 },
  dots: { position: 'absolute', bottom: 10, left: '50%', flexDirection: 'row', gap: 5, transform: [{ translateX: -16 }] },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.5)' },
  dotActive: { width: 18, backgroundColor: EataTokens.colors.white },
  grid: { flexDirection: 'row', flexWrap: 'wrap', padding: 16, gap: 8 },
  serviceCard: { width: CARD_W, minHeight: 150, borderRadius: 18, overflow: 'hidden', borderWidth: 1, position: 'relative', padding: 12, justifyContent: 'flex-end' },
  serviceImgWrap: { ...StyleSheet.absoluteFill },
  serviceImg: { width: '100%', height: '100%' },
  serviceContent: { gap: 4 },
  serviceTitle: { fontSize: 12, fontWeight: '900', letterSpacing: -0.3 },
  serviceSub: { fontSize: 9, fontWeight: '500', lineHeight: 12 },
  serviceBadgeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  serviceBadge: { borderRadius: 999, paddingHorizontal: 7, paddingVertical: 3 },
  serviceBadgeText: { fontSize: 8, fontWeight: '900' },
  serviceArrow: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  walletCard: { margin: 16, marginBottom: 0, backgroundColor: EataTokens.colors.textPrimary, borderRadius: 22, padding: 16, gap: 10 },
  walletCardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  walletCardLabel: { color: 'rgba(255,255,255,0.5)', fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  walletViewAll: { color: 'rgba(255,255,255,0.5)', fontSize: 10, fontWeight: '900' },
  walletBalance: { color: EataTokens.colors.white, fontSize: 28, fontWeight: '900', letterSpacing: -1 },
  walletTrend: { color: EataTokens.colors.success, fontSize: 11, fontWeight: '700' },
  walletDivider: { height: 1, backgroundColor: 'rgba(255,255,255,0.08)' },
  walletActions: { flexDirection: 'row', justifyContent: 'space-around' },
  walletAction: { alignItems: 'center', gap: 6 },
  walletActionIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  walletActionIconText: { color: EataTokens.colors.white, fontSize: 18, fontWeight: '700' },
  walletActionLabel: { color: 'rgba(255,255,255,0.6)', fontSize: 9, fontWeight: '700' },
  stats: { flexDirection: 'row', margin: 16, marginBottom: 0, gap: 8 },
  statCard: { flex: 1, backgroundColor: EataTokens.colors.white, borderRadius: 16, padding: 10, alignItems: 'center', gap: 3, borderWidth: 1, borderColor: EataTokens.colors.border },
  statIcon: { fontSize: 18 },
  statCount: { fontSize: 17, fontWeight: '900', color: EataTokens.colors.textPrimary },
  statLabel: { fontSize: 8, fontWeight: '700', color: EataTokens.colors.textMuted, textAlign: 'center' },
  statSub: { fontSize: 7, color: EataTokens.colors.textMuted, fontWeight: '500' },
  ctaBanner: { margin: 16, borderRadius: 16, overflow: 'hidden', height: 80 },
  ctaContent: { flex: 1, padding: 16, alignItems: 'center', justifyContent: 'center', gap: 4 },
  ctaTitle: { color: EataTokens.colors.white, fontSize: 16, fontWeight: '900' },
  ctaSub: { color: 'rgba(255,255,255,0.8)', fontSize: 11 },
  ctaArrow: { color: EataTokens.colors.white, fontSize: 13, fontWeight: '700' },
});