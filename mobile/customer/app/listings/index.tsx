/**
 * Customer app — Homes & Rentals browse (Phase 4).
 * Location-scoped via the currency store country; tap for inline detail
 * + inquiry (contact reveals after first inquiry, server-side).
 */
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList, TextInput, Image, Modal, Alert, Linking } from 'react-native';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { useLocaleStore } from '../../../shared/locale';
import { useCurrencyStore, formatMinor } from '../../../shared/fx';
import { api } from '../../../shared/api';

interface Item {
  id: string;
  title: string;
  kind: string;
  price_minor: number;
  currency: string;
  city_name: string;
  photos: Array<{ url: string }>;
  converted_minor?: number;
  converted_currency?: string;
  rating_avg?: number;
  rating_count?: number;
}

interface Contact {
  phone: string;
  whatsappUrl: string;
  callUrl: string;
  verified: boolean;
}

export default function ListingsBrowseScreen() {
  const { t } = useLocaleStore();
  const { currency, country } = useCurrencyStore();
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [kind, setKind] = useState('');
  const [detail, setDetail] = useState<Item | null>(null);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [contact, setContact] = useState<Contact | null>(null);
  const [contactBusy, setContactBusy] = useState(false);
  const [savedIds, setSavedIds] = useState<string[]>([]);

  const revealContact = async (channel: 'whatsapp' | 'call') => {
    if (!detail || contactBusy) return;
    setContactBusy(true);
    try {
      const j = await api.post<Contact>(`/api/listings/${detail.id}/contact`, { channel });
      setContact(j);
      if (channel === 'whatsapp') {
        await Linking.openURL(j.whatsappUrl).catch(() => {});
      } else {
        await Linking.openURL(j.callUrl).catch(() => {});
      }
    } catch (e) {
      Alert.alert('Contact unavailable', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setContactBusy(false);
    }
  };

  const toggleSave = async () => {
    if (!detail) return;
    const saved = savedIds.includes(detail.id);
    try {
      if (saved) {
        await api.delete(`/api/listings/${detail.id}/save`);
        setSavedIds((s) => s.filter((x) => x !== (detail as Item).id));
      } else {
        await api.post(`/api/listings/${detail.id}/save`, {});
        setSavedIds((s) => [...s, (detail as Item).id]);
      }
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Try again.');
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams({ limit: '48', currency });
      if (kind) p.set('kind', kind);
      if (country) p.set('country', country);
      const j = await api.get<{ items: Item[] }>(`/api/listings?${p}`);
      setItems(j.items);
    } catch {
      // offline
    } finally {
      setLoading(false);
    }
  }, [kind, currency, country]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const inquire = async () => {
    if (!detail || !message.trim()) return;
    setSending(true);
    try {
      const j = await api.post<{ contact?: { phone?: string | null } }>(`/api/listings/${detail.id}/inquire`, { message: message.trim() });
      Alert.alert('Sent', j.contact?.phone ? `Realtor contact: ${j.contact.phone}` : 'The realtor will reply soon.');
      setMessage('');
      setDetail(null);
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setSending(false);
    }
  };

  const priceOf = (i: Item): string => {
    if (i.converted_minor && i.converted_currency) {
      return formatMinor(i.converted_minor, i.converted_currency);
    }
    return formatMinor(i.price_minor, i.currency);
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{t('homes_title')}</Text>
      <Text style={styles.sub}>{country ?? 'Everywhere'} · {currency}</Text>
      <View style={styles.kinds}>
        {['', 'rent', 'sale', 'hotel'].map((k) => (
          <TouchableOpacity
            key={k}
            onPress={() => setKind(k)}
            accessibilityRole="button"
            accessibilityLabel={k || 'All'}
            style={[styles.chip, kind === k && styles.chipActive]}
          >
            <Text style={styles.chipText}>{k || 'All'}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {loading ? (
        <Text style={styles.sub}>Loading…</Text>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(i) => i.id}
          numColumns={2}
          columnWrapperStyle={{ gap: 10 }}
          contentContainerStyle={{ paddingBottom: 100 }}
          ListEmptyComponent={<Text style={styles.sub}>No listings here yet.</Text>}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.card} onPress={() => setDetail(item)} accessibilityRole="button" accessibilityLabel={item.title}>
              {item.photos[0] ? (
                <Image source={{ uri: item.photos[0].url }} style={styles.img} />
              ) : (
                <View style={[styles.img, styles.imgPh]}><Text style={{ fontSize: 32 }}>🏠</Text></View>
              )}
              <Text style={styles.cardTitle} numberOfLines={1}>{item.title}</Text>
              <Text style={styles.cardSub}>{item.city_name} · {item.kind}</Text>
              {(item.rating_count ?? 0) > 0 && (
                <Text style={styles.rating}>⭐ {Number(item.rating_avg ?? 0).toFixed(1)} ({item.rating_count})</Text>
              )}
              <Text style={styles.price}>{priceOf(item)}</Text>
            </TouchableOpacity>
          )}
        />
      )}

      <Modal visible={detail !== null} animationType="slide" onRequestClose={() => { setDetail(null); setContact(null); }}>
        <View style={styles.modal}>
          <Text style={styles.title}>{detail?.title}</Text>
          <Text style={styles.sub}>{detail?.city_name} · {detail?.kind}</Text>
          {(detail?.rating_count ?? 0) > 0 && (
            <Text style={styles.rating}>⭐ {Number(detail?.rating_avg ?? 0).toFixed(1)} · {detail?.rating_count} review{(detail?.rating_count ?? 0) > 1 ? 's' : ''} (verified stays only)</Text>
          )}
          <Text style={styles.bigPrice}>{detail && priceOf(detail)}</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
            <TouchableOpacity style={[styles.cta, { flex: 1, marginTop: 0 }]} onPress={() => revealContact('whatsapp')} disabled={contactBusy} accessibilityRole="button" accessibilityLabel="Contact on WhatsApp">
              <Text style={styles.ctaText}>💬 WhatsApp</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.cta, { flex: 1, marginTop: 0, backgroundColor: '#15803D' }]} onPress={() => revealContact('call')} disabled={contactBusy} accessibilityRole="button" accessibilityLabel="Call realtor">
              <Text style={styles.ctaText}>📞 Call</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.cta, { marginTop: 0, backgroundColor: savedIds.includes(detail?.id ?? '') ? '#B45309' : Colors.card }]} onPress={toggleSave} accessibilityRole="button" accessibilityLabel="Save listing">
              <Text style={styles.ctaText}>{savedIds.includes(detail?.id ?? '') ? '★ Saved' : '☆ Save'}</Text>
            </TouchableOpacity>
          </View>
          {contact && (
            <Text style={styles.sub}>{contact.phone}{contact.verified ? ' · ✓ Verified realtor' : ''}</Text>
          )}
          <Text style={styles.label}>{t('inquiry_msg')}</Text>
          <TextInput
            style={[styles.input, { minHeight: 88, textAlignVertical: 'top', paddingTop: 12 }]}
            value={message}
            onChangeText={setMessage}
            multiline
            maxLength={2000}
            placeholder="…"
            placeholderTextColor={Colors.muted}
            accessibilityLabel={t('inquiry_msg')}
          />
          <TouchableOpacity style={[styles.cta, sending && styles.disabled]} onPress={inquire} disabled={sending || !message.trim()} accessibilityRole="button" accessibilityLabel={t('inquiry')}>
            <Text style={styles.ctaText}>{sending ? t('loading') : t('inquiry')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.close} onPress={() => setDetail(null)} accessibilityRole="button" accessibilityLabel={t('close')}>
            <Text style={styles.closeText}>{t('close')}</Text>
          </TouchableOpacity>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background, padding: Spacing.lg },
  title: { ...Fonts.extrabold, fontSize: 24, color: Colors.white, marginTop: 48 },
  sub: { color: Colors.muted, fontSize: 13, marginTop: 4 },
  kinds: { flexDirection: 'row', gap: 8, marginTop: 12 },
  chip: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.border },
  chipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  chipText: { color: Colors.white, fontWeight: '700', fontSize: 13 },
  card: { flex: 1, backgroundColor: Colors.card, borderRadius: BorderRadius.lg, marginBottom: 10, overflow: 'hidden', borderWidth: 1, borderColor: Colors.border },
  img: { width: '100%', height: 120 },
  imgPh: { alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.border },
  cardTitle: { ...Fonts.bold, fontSize: 14, color: Colors.white, margin: 8, marginBottom: 0 },
  cardSub: { fontSize: 12, color: Colors.muted, marginHorizontal: 8 },
  rating: { fontSize: 12, fontWeight: '700', color: Colors.white, marginHorizontal: 8, marginTop: 2 },
  price: { ...Fonts.bold, fontSize: 14, color: Colors.primary, margin: 8, marginTop: 4 },
  modal: { flex: 1, backgroundColor: Colors.background, padding: Spacing.lg, paddingTop: 64 },
  label: { ...Fonts.bold, fontSize: 12, color: Colors.muted, marginTop: 16, textTransform: 'uppercase' },
  input: { backgroundColor: Colors.card, borderRadius: BorderRadius.lg, paddingHorizontal: 14, fontSize: 15, color: Colors.white, borderWidth: 1, borderColor: Colors.border, marginTop: 8 },
  cta: { backgroundColor: Colors.primary, borderRadius: BorderRadius.lg, minHeight: 52, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  disabled: { opacity: 0.5 },
  ctaText: { ...Fonts.bold, fontSize: 16, color: Colors.white },
  close: { alignItems: 'center', minHeight: 48, justifyContent: 'center' },
  closeText: { ...Fonts.bold, color: Colors.muted },
  bigPrice: { ...Fonts.extrabold, fontSize: 22, color: Colors.primary, marginTop: 8 },
});
