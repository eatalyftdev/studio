import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { EataTokens } from '@theme/tokens';
import { SlideInBox } from '@components/ui/FintechMotion';

const SEATS = Array.from({ length: 24 }, (_, i) => i + 1);
const OCCUPIED = new Set([3, 4, 9, 14, 19]);

export default function BusScreen() {
  const [fromCity, setFromCity] = useState('Douala');
  const [toCity, setToCity] = useState('Bamenda');
  const [subAgentCode, setSubAgentCode] = useState('');
  const [selectedSeats, setSelectedSeats] = useState<number[]>([7]);
  const [bookedTicketId, setBookedTicketId] = useState<string | null>(null);

  const toggleSeat = (num: number) => {
    if (OCCUPIED.has(num)) return;
    Haptics.selectionAsync().catch(() => {});
    setSelectedSeats((prev) =>
      prev.includes(num) ? prev.filter((s) => s !== num) : [...prev, num]
    );
  };

  const confirmBooking = () => {
    if (selectedSeats.length === 0) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setBookedTicketId('BUS-EL-' + Math.floor(100000 + Math.random() * 900000));
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Intercity Bus & Seat Map</Text>
      <Text style={styles.sub}>Verified Agencies • Sub-Agent Attribution • Instant QR Pass</Text>

      <SlideInBox delay={50} style={styles.routeCard}>
        <View style={styles.routeRow}>
          <TextInput style={styles.cityInput} value={fromCity} onChangeText={setFromCity} placeholder="Origin" placeholderTextColor="#899390" />
          <Pressable
            style={styles.swapBtn}
            onPress={() => {
              const tmp = fromCity;
              setFromCity(toCity);
              setToCity(tmp);
            }}
          >
            <Ionicons name="swap-horizontal" size={18} color="#101414" />
          </Pressable>
          <TextInput style={styles.cityInput} value={toCity} onChangeText={setToCity} placeholder="Destination" placeholderTextColor="#899390" />
        </View>
        <TextInput
          style={styles.agentInput}
          value={subAgentCode}
          onChangeText={setSubAgentCode}
          placeholder="Optional Agency / Sub-Agent Code (e.g. AGT-237)"
          placeholderTextColor="#899390"
        />
      </SlideInBox>

      <SlideInBox delay={110} style={styles.seatCard}>
        <View style={styles.legendRow}>
          <View style={styles.legendItem}><View style={[styles.dot, { backgroundColor: EataTokens.colors.surfaceElevated }]} /><Text style={styles.legendText}>Available</Text></View>
          <View style={styles.legendItem}><View style={[styles.dot, { backgroundColor: EataTokens.colors.primary }]} /><Text style={styles.legendText}>Selected</Text></View>
          <View style={styles.legendItem}><View style={[styles.dot, { backgroundColor: '#3E4947' }]} /><Text style={styles.legendText}>Booked</Text></View>
        </View>

        <View style={styles.seatGrid}>
          {SEATS.map((num) => {
            const isOcc = OCCUPIED.has(num);
            const isSel = selectedSeats.includes(num);
            return (
              <Pressable
                key={num}
                onPress={() => toggleSeat(num)}
                style={[
                  styles.seat,
                  isOcc && styles.seatOccupied,
                  isSel && styles.seatSelected,
                ]}
              >
                <Text style={[styles.seatNum, isSel && { color: '#FFFFFF' }]}>{num}</Text>
              </Pressable>
            );
          })}
        </View>
      </SlideInBox>

      <Pressable style={styles.bookBtn} onPress={confirmBooking}>
        <Text style={styles.bookBtnText}>
          Issue QR Ticket ({selectedSeats.length} Seat{selectedSeats.length === 1 ? '' : 's'} • {(selectedSeats.length * 6500).toLocaleString()} XAF)
        </Text>
      </Pressable>

      {bookedTicketId && (
        <View style={styles.qrCard}>
          <Ionicons name="qr-code" size={64} color={EataTokens.colors.primaryLight} />
          <Text style={styles.qrTitle}>Digital Boarding Pass Ready</Text>
          <Text style={styles.qrMeta}>{bookedTicketId} • {fromCity} → {toCity} • Seats {selectedSeats.join(', ')}</Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: EataTokens.colors.bg },
  content: { padding: 20, paddingTop: 52, paddingBottom: 40, gap: 16 },
  title: { color: '#FFFFFF', fontSize: 24, fontWeight: '800' },
  sub: { color: EataTokens.colors.textSecondary, fontSize: 13 },
  routeCard: { backgroundColor: EataTokens.colors.surface, borderRadius: 20, padding: 14, gap: 10, borderWidth: 1, borderColor: EataTokens.colors.border },
  routeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cityInput: { flex: 1, backgroundColor: EataTokens.colors.surfaceInput, color: '#FFFFFF', borderRadius: 12, padding: 12, fontWeight: '700' },
  swapBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: EataTokens.colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
  agentInput: { backgroundColor: EataTokens.colors.surfaceInput, color: '#FFFFFF', borderRadius: 12, padding: 12, fontSize: 13 },
  seatCard: { backgroundColor: EataTokens.colors.surface, borderRadius: 22, padding: 16, gap: 14, borderWidth: 1, borderColor: EataTokens.colors.border },
  legendRow: { flexDirection: 'row', justifyContent: 'space-around' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 12, height: 12, borderRadius: 4 },
  legendText: { color: EataTokens.colors.textSecondary, fontSize: 12 },
  seatGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' },
  seat: { width: '21%', height: 44, borderRadius: 12, backgroundColor: EataTokens.colors.surfaceElevated, alignItems: 'center', justifyContent: 'center' },
  seatOccupied: { backgroundColor: '#262B2A', opacity: 0.45 },
  seatSelected: { backgroundColor: EataTokens.colors.primary, borderWidth: 1.5, borderColor: EataTokens.colors.primaryLight },
  seatNum: { color: '#E0E3E1', fontWeight: '800', fontSize: 13 },
  bookBtn: { backgroundColor: EataTokens.colors.primary, borderRadius: 999, paddingVertical: 16, alignItems: 'center' },
  bookBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  qrCard: { backgroundColor: EataTokens.colors.surface, borderRadius: 22, padding: 20, alignItems: 'center', gap: 8, borderWidth: 1, borderColor: EataTokens.colors.primaryLight },
  qrTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  qrMeta: { color: EataTokens.colors.primaryLight, fontSize: 12, fontWeight: '700' },
});