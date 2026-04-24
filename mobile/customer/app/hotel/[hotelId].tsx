import { useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Image, TouchableOpacity,
  Alert, Modal, Platform, ActivityIndicator,
} from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { doc, getDoc, addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from '../../../shared/firebase';
import { useAuthStore } from '../../../shared/store';
import { useRealtimeCollection } from '../../../shared/hooks';
import { Hotel, Room } from '../../../shared/types';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { formatCurrency } from '../../../shared/utils';
import { HapticButton, EmptyState, Skeleton } from '../../../shared/components';

const AMENITY_ICON: Record<string, string> = {
  wifi: '📶', pool: '🏊', parking: '🅿️', restaurant: '🍽️',
  gym: '💪', breakfast: '🥐', spa: '💆', bar: '🍸',
  ac: '❄️', tv: '📺', laundry: '🧺', nonsmoking: '🚭',
};

const PAYMENT_METHODS = [
  { id: 'cash',   label: 'Pay at hotel', icon: '💵' },
  { id: 'mtn',    label: 'MTN MoMo',     icon: '📱' },
  { id: 'orange', label: 'Orange Money', icon: '🟠' },
  { id: 'wallet', label: 'EataLyft Wallet', icon: '💳' },
];

const fmtDate = (d: Date) =>
  d.toLocaleDateString(undefined, { weekday: 'short', day: '2-digit', month: 'short' });

const addDays = (d: Date, n: number) => {
  const copy = new Date(d);
  copy.setDate(copy.getDate() + n);
  return copy;
};

export default function HotelDetailScreen() {
  const { hotelId } = useLocalSearchParams<{ hotelId: string }>();
  const router = useRouter();
  const { user } = useAuthStore();

  const [hotel, setHotel] = useState<Hotel | null>(null);
  const [loadingHotel, setLoadingHotel] = useState(true);
  const [photoIdx, setPhotoIdx] = useState(0);
  const [isFav, setIsFav] = useState(false);

  const { data: rooms, loading: loadingRooms } = useRealtimeCollection<Room>(
    'rooms',
    [{ field: 'hotelId', op: '==', value: hotelId || '' }],
    undefined, 50,
  );

  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);
  const [checkIn, setCheckIn] = useState<Date>(addDays(new Date(), 1));
  const [checkOut, setCheckOut] = useState<Date>(addDays(new Date(), 2));
  const [guests, setGuests] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [submitting, setSubmitting] = useState(false);
  const [bookingOpen, setBookingOpen] = useState(false);

  useEffect(() => {
    (async () => {
      if (!hotelId) return;
      setLoadingHotel(true);
      try {
        const snap = await getDoc(doc(db, 'hotels', hotelId));
        if (snap.exists()) setHotel({ id: snap.id, ...snap.data() } as Hotel);
      } catch (e) { console.warn('[Hotel] load error', e); }
      finally { setLoadingHotel(false); }
    })();
  }, [hotelId]);

  useEffect(() => {
    if (!selectedRoom && rooms.length > 0) setSelectedRoom(rooms[0]);
  }, [rooms, selectedRoom]);

  const photos = useMemo(() => {
    if (!hotel) return [];
    const arr = hotel.photos?.length ? hotel.photos : [hotel.photoUrl || `https://picsum.photos/seed/${hotel.id}/800/500`];
    return arr;
  }, [hotel]);

  const nights = useMemo(() => {
    const ms = checkOut.getTime() - checkIn.getTime();
    return Math.max(1, Math.round(ms / (1000 * 60 * 60 * 24)));
  }, [checkIn, checkOut]);

  const pricePerNight = selectedRoom?.pricePerNight ?? hotel?.pricePerNight ?? 25000;
  const totalAmount = nights * pricePerNight;

  const submitBooking = async () => {
    if (!user?.uid || !hotel) {
      Alert.alert('Sign in required', 'You need an account to book a stay.');
      return;
    }
    if (checkOut <= checkIn) {
      Alert.alert('Invalid dates', 'Check-out must be after check-in.');
      return;
    }
    setSubmitting(true);
    try {
      const ref = await addDoc(collection(db, 'hotel_bookings'), {
        userId: user.uid,
        hotelId: hotel.id,
        hotelName: hotel.name,
        roomId: selectedRoom?.id || null,
        roomName: selectedRoom?.name || null,
        checkIn,
        checkOut,
        guests,
        nights,
        totalAmount,
        paymentMethod,
        paymentStatus: paymentMethod === 'cash' ? 'pending' : 'pending',
        status: 'pending',
        createdAt: serverTimestamp(),
      });
      setBookingOpen(false);
      Alert.alert(
        'Request sent',
        'Your booking request has been sent to the hotel. You will be notified once it is confirmed.',
        [{ text: 'View bookings', onPress: () => router.replace('/history' as any) }, { text: 'OK' }],
      );
    } catch (e: any) {
      Alert.alert('Could not book', e.message || 'Try again in a moment.');
    } finally { setSubmitting(false); }
  };

  if (loadingHotel) {
    return (
      <View style={styles.container}>
        <Stack.Screen options={{ headerShown: false }} />
        <View style={{ height: 280 }}><Skeleton style={{ flex: 1, borderRadius: 0 } as any} /></View>
        <View style={{ padding: Spacing.md, gap: 10 }}>
          <Skeleton style={{ width: '70%', height: 22 } as any} />
          <Skeleton style={{ width: '50%', height: 14 } as any} />
          <Skeleton style={{ width: '100%', height: 80, marginTop: 10 } as any} />
        </View>
      </View>
    );
  }

  if (!hotel) {
    return (
      <View style={styles.container}>
        <Stack.Screen options={{ title: 'Hotel', headerStyle: { backgroundColor: Colors.background }, headerTintColor: Colors.white }} />
        <EmptyState icon="🏨" title="Hotel not found" subtitle="This listing may have been removed." />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 120 }}>
        {/* Hero */}
        <View style={styles.hero}>
          <Image source={{ uri: photos[photoIdx] }} style={styles.heroImage} />
          <View style={styles.heroOverlay} />
          <View style={styles.heroTopRow}>
            <TouchableOpacity style={styles.iconBtn} onPress={() => router.back()} activeOpacity={0.85}>
              <Text style={{ fontSize: 18, color: Colors.white }}>←</Text>
            </TouchableOpacity>
            <View style={{ flex: 1 }} />
            <TouchableOpacity style={styles.iconBtn} onPress={() => setIsFav(v => !v)} activeOpacity={0.85}>
              <Text style={{ fontSize: 16 }}>{isFav ? '❤️' : '🤍'}</Text>
            </TouchableOpacity>
          </View>
          {photos.length > 1 && (
            <View style={styles.dotsRow}>
              {photos.map((_, i) => (
                <TouchableOpacity key={i} onPress={() => setPhotoIdx(i)}>
                  <View style={[styles.dot, i === photoIdx && styles.dotActive]} />
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        {/* Title block */}
        <View style={styles.section}>
          <View style={styles.titleRow}>
            <Text style={styles.title} numberOfLines={2}>{hotel.name}</Text>
            {hotel.isVerified && (
              <View style={styles.verifiedPill}><Text style={styles.verifiedText}>✓ Verified</Text></View>
            )}
          </View>
          <Text style={styles.address}>📍 {hotel.address || hotel.city || '—'}</Text>
          <View style={styles.metaRow}>
            <View style={styles.metaItem}>
              <Text style={styles.metaIcon}>⭐</Text>
              <Text style={styles.metaText}>{(hotel.rating ?? 4.5).toFixed(1)}</Text>
            </View>
            <View style={styles.metaItem}>
              <Text style={styles.metaIcon}>🏷️</Text>
              <Text style={styles.metaText}>{hotel.category}</Text>
            </View>
            {hotel.checkInTime && (
              <View style={styles.metaItem}>
                <Text style={styles.metaIcon}>🕒</Text>
                <Text style={styles.metaText}>Check-in {hotel.checkInTime}</Text>
              </View>
            )}
          </View>
        </View>

        {/* Description */}
        {hotel.description && (
          <View style={styles.section}>
            <Text style={styles.h2}>About</Text>
            <Text style={styles.body}>{hotel.description}</Text>
          </View>
        )}

        {/* Amenities */}
        {hotel.amenities && hotel.amenities.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.h2}>Amenities</Text>
            <View style={styles.amenityWrap}>
              {hotel.amenities.map(a => (
                <View key={a} style={styles.amenityChip}>
                  <Text style={{ fontSize: 14 }}>{AMENITY_ICON[a.toLowerCase()] || '•'}</Text>
                  <Text style={styles.amenityLabel}>{a}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Rooms */}
        <View style={styles.section}>
          <Text style={styles.h2}>Available rooms</Text>
          {loadingRooms ? (
            <ActivityIndicator color={Colors.primary} style={{ marginTop: Spacing.sm }} />
          ) : rooms.length === 0 ? (
            <View style={styles.singleRoomCard}>
              <Text style={styles.singleRoomTitle}>Standard room</Text>
              <Text style={styles.singleRoomMeta}>1 room · From {formatCurrency(pricePerNight)} / night</Text>
              <Text style={styles.singleRoomNote}>Direct booking — the hotel will confirm room assignment after request.</Text>
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              {rooms.map(r => {
                const active = selectedRoom?.id === r.id;
                return (
                  <TouchableOpacity
                    key={r.id}
                    style={[styles.roomCard, active && styles.roomCardActive]}
                    onPress={() => setSelectedRoom(r)}
                    activeOpacity={0.85}
                  >
                    {r.photos?.[0] && <Image source={{ uri: r.photos[0] }} style={styles.roomImage} />}
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={styles.roomName}>{r.name}</Text>
                      <Text style={styles.roomMeta}>
                        {r.bedType ? `${r.bedType} · ` : ''}{r.capacity ? `${r.capacity} guest${r.capacity > 1 ? 's' : ''}` : ''}
                      </Text>
                      <Text style={styles.roomPrice}>{formatCurrency(r.pricePerNight)}<Text style={styles.roomPriceUnit}> / night</Text></Text>
                    </View>
                    <View style={[styles.radio, active && styles.radioActive]}>
                      {active && <View style={styles.radioDot} />}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>

        {/* Date + guests */}
        <View style={styles.section}>
          <Text style={styles.h2}>Stay details</Text>
          <View style={styles.dateRow}>
            <DateTile label="Check-in" value={checkIn} onChange={d => { setCheckIn(d); if (d >= checkOut) setCheckOut(addDays(d, 1)); }} />
            <DateTile label="Check-out" value={checkOut} onChange={setCheckOut} min={addDays(checkIn, 1)} />
          </View>
          <View style={styles.guestRow}>
            <Text style={styles.label}>Guests</Text>
            <View style={styles.stepper}>
              <TouchableOpacity style={styles.stepBtn} onPress={() => setGuests(g => Math.max(1, g - 1))}><Text style={styles.stepText}>−</Text></TouchableOpacity>
              <Text style={styles.stepCount}>{guests}</Text>
              <TouchableOpacity style={styles.stepBtn} onPress={() => setGuests(g => g + 1)}><Text style={styles.stepText}>+</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Sticky CTA */}
      <View style={styles.cta}>
        <View>
          <Text style={styles.ctaTotal}>{formatCurrency(totalAmount)}</Text>
          <Text style={styles.ctaSub}>{nights} night{nights > 1 ? 's' : ''} · {guests} guest{guests > 1 ? 's' : ''}</Text>
        </View>
        <HapticButton haptic="medium" style={styles.ctaBtn as any} onPress={() => setBookingOpen(true)}>
          <Text style={styles.ctaBtnText}>Send request ↗</Text>
        </HapticButton>
      </View>

      {/* Booking confirm modal */}
      <Modal visible={bookingOpen} transparent animationType="slide" onRequestClose={() => setBookingOpen(false)}>
        <TouchableOpacity style={styles.modalBackdrop} activeOpacity={1} onPress={() => setBookingOpen(false)} />
        <View style={styles.modalSheet}>
          <View style={styles.sheetGrabber} />
          <Text style={styles.sheetTitle}>Confirm booking</Text>
          <View style={styles.summaryRow}><Text style={styles.summaryK}>Hotel</Text><Text style={styles.summaryV}>{hotel.name}</Text></View>
          {selectedRoom && <View style={styles.summaryRow}><Text style={styles.summaryK}>Room</Text><Text style={styles.summaryV}>{selectedRoom.name}</Text></View>}
          <View style={styles.summaryRow}><Text style={styles.summaryK}>Dates</Text><Text style={styles.summaryV}>{fmtDate(checkIn)} → {fmtDate(checkOut)}</Text></View>
          <View style={styles.summaryRow}><Text style={styles.summaryK}>Guests</Text><Text style={styles.summaryV}>{guests}</Text></View>
          <View style={styles.summaryRow}><Text style={styles.summaryK}>Total</Text><Text style={[styles.summaryV, { color: Colors.primary, ...Fonts.extrabold }]}>{formatCurrency(totalAmount)}</Text></View>

          <Text style={[styles.h2, { marginTop: Spacing.md }]}>Payment method</Text>
          <View style={styles.payRow}>
            {PAYMENT_METHODS.map(m => {
              const active = paymentMethod === m.id;
              return (
                <TouchableOpacity
                  key={m.id}
                  style={[styles.payChip, active && styles.payChipActive]}
                  onPress={() => setPaymentMethod(m.id)}
                  activeOpacity={0.85}
                >
                  <Text style={{ fontSize: 16 }}>{m.icon}</Text>
                  <Text style={[styles.payLabel, active && { color: Colors.primary }]}>{m.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <HapticButton
            haptic="medium"
            style={[styles.confirmBtn, submitting && { opacity: 0.6 }] as any}
            onPress={submitBooking}
            disabled={submitting}
          >
            {submitting
              ? <ActivityIndicator color={Colors.white} />
              : <Text style={styles.confirmText}>Confirm & send request</Text>}
          </HapticButton>
        </View>
      </Modal>
    </View>
  );
}

function DateTile({
  label, value, onChange, min,
}: { label: string; value: Date; onChange: (d: Date) => void; min?: Date }) {
  const bump = (days: number) => {
    const next = addDays(value, days);
    if (min && next < min) return;
    if (next < new Date(new Date().toDateString())) return;
    onChange(next);
  };
  return (
    <View style={styles.dateTile}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.dateInner}>
        <TouchableOpacity onPress={() => bump(-1)} style={styles.dateNudge}><Text style={styles.dateNudgeText}>−</Text></TouchableOpacity>
        <Text style={styles.dateValue}>{fmtDate(value)}</Text>
        <TouchableOpacity onPress={() => bump(1)} style={styles.dateNudge}><Text style={styles.dateNudgeText}>+</Text></TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },

  hero: { width: '100%', height: 280, position: 'relative' },
  heroImage: { width: '100%', height: '100%' },
  heroOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.15)' },
  heroTopRow: { position: 'absolute', top: 50, left: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  dotsRow: { position: 'absolute', bottom: 14, left: 0, right: 0, flexDirection: 'row', gap: 6, justifyContent: 'center' },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.5)' },
  dotActive: { width: 18, backgroundColor: Colors.white },

  section: { paddingHorizontal: Spacing.md, paddingTop: Spacing.md, gap: 8 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  title: { ...Fonts.extrabold, fontSize: 22, color: Colors.white, flex: 1 },
  address: { ...Fonts.regular, fontSize: 13, color: Colors.textSecondary },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 6 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaIcon: { fontSize: 13 },
  metaText: { ...Fonts.semibold, fontSize: 12, color: Colors.textSecondary },
  verifiedPill: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 4, borderRadius: BorderRadius.full, backgroundColor: Colors.success + '22' },
  verifiedText: { ...Fonts.bold, fontSize: 11, color: Colors.success },

  h2: { ...Fonts.extrabold, fontSize: 16, color: Colors.white, marginBottom: 4 },
  body: { ...Fonts.regular, fontSize: 13, color: Colors.textSecondary, lineHeight: 19 },
  amenityWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  amenityChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: Colors.surface, borderRadius: BorderRadius.full, borderWidth: 1, borderColor: Colors.border },
  amenityLabel: { ...Fonts.semibold, fontSize: 12, color: Colors.textSecondary, textTransform: 'capitalize' },

  singleRoomCard: { backgroundColor: Colors.surface, borderRadius: BorderRadius.lg, padding: Spacing.md, gap: 4, borderWidth: 1, borderColor: Colors.border },
  singleRoomTitle: { ...Fonts.bold, fontSize: 14, color: Colors.white },
  singleRoomMeta: { ...Fonts.semibold, fontSize: 12, color: Colors.textSecondary },
  singleRoomNote: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted, marginTop: 4 },

  roomCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: Spacing.sm, backgroundColor: Colors.surface, borderRadius: BorderRadius.lg, borderWidth: 1.5, borderColor: Colors.border },
  roomCardActive: { borderColor: Colors.primary },
  roomImage: { width: 60, height: 60, borderRadius: BorderRadius.md },
  roomName: { ...Fonts.bold, fontSize: 14, color: Colors.white },
  roomMeta: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted, textTransform: 'capitalize' },
  roomPrice: { ...Fonts.extrabold, fontSize: 13, color: Colors.primary },
  roomPriceUnit: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' },
  radioActive: { borderColor: Colors.primary },
  radioDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: Colors.primary },

  dateRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  dateTile: { flex: 1, backgroundColor: Colors.surface, borderRadius: BorderRadius.lg, padding: Spacing.sm, gap: 4, borderWidth: 1, borderColor: Colors.border },
  dateInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dateValue: { ...Fonts.bold, fontSize: 13, color: Colors.white, flex: 1, textAlign: 'center' },
  dateNudge: { width: 28, height: 28, borderRadius: 14, backgroundColor: Colors.background, alignItems: 'center', justifyContent: 'center' },
  dateNudgeText: { ...Fonts.bold, color: Colors.white, fontSize: 16 },
  label: { ...Fonts.semibold, fontSize: 11, color: Colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.5 },
  guestRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: Spacing.sm, paddingHorizontal: 4 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: Colors.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.border },
  stepText: { ...Fonts.bold, color: Colors.white, fontSize: 18 },
  stepCount: { ...Fonts.extrabold, fontSize: 16, color: Colors.white, minWidth: 28, textAlign: 'center' },

  cta: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: Spacing.md, paddingBottom: Platform.OS === 'ios' ? 28 : 16, backgroundColor: Colors.background, borderTopWidth: 1, borderTopColor: Colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  ctaTotal: { ...Fonts.extrabold, fontSize: 18, color: Colors.white },
  ctaSub: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted },
  ctaBtn: { backgroundColor: Colors.primary, paddingHorizontal: 22, paddingVertical: 14, borderRadius: BorderRadius.full },
  ctaBtnText: { ...Fonts.bold, color: Colors.white, fontSize: 14 },

  modalBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.55)' },
  modalSheet: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: Colors.background, borderTopLeftRadius: BorderRadius.xl, borderTopRightRadius: BorderRadius.xl, padding: Spacing.md, paddingBottom: Platform.OS === 'ios' ? 32 : 20, borderWidth: 1, borderBottomWidth: 0, borderColor: Colors.border, gap: 6 },
  sheetGrabber: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: Colors.border, marginBottom: 8 },
  sheetTitle: { ...Fonts.extrabold, fontSize: 18, color: Colors.white, marginBottom: 6 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: Colors.border },
  summaryK: { ...Fonts.regular, fontSize: 13, color: Colors.textMuted },
  summaryV: { ...Fonts.bold, fontSize: 13, color: Colors.white, maxWidth: '60%', textAlign: 'right' },
  payRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  payChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: Colors.surface, borderRadius: BorderRadius.md, borderWidth: 1.5, borderColor: Colors.border },
  payChipActive: { borderColor: Colors.primary, backgroundColor: Colors.primary + '15' },
  payLabel: { ...Fonts.semibold, fontSize: 12, color: Colors.textSecondary },
  confirmBtn: { backgroundColor: Colors.primary, borderRadius: BorderRadius.xl, paddingVertical: 15, alignItems: 'center', marginTop: Spacing.md },
  confirmText: { ...Fonts.bold, color: Colors.white, fontSize: 14 },
});
