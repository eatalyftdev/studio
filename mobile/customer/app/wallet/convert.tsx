/**
 * Customer app — Convert screen (Phase 2).
 * From/to pickers (catalog), major-unit amount → signed quote with live
 * countdown → confirm executes POST /api/wallet/convert. Tier/limit errors
 * surface with a verify CTA. Minor units throughout, no floats for money.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, Modal, FlatList, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { useCurrencyStore, fetchQuote, formatMinor, quoteCountdownMs, type SignedFxQuote } from '../../../shared/fx';
import { useLocaleStore } from '../../../shared/locale';
import { api, ApiError } from '../../../shared/api';

function useNow(stepMs = 1000): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), stepMs);
    return () => clearInterval(t);
  }, [stepMs]);
  return now;
}

export default function ConvertScreen() {
  const router = useRouter();
  const { t } = useLocaleStore();
  const { currency, catalog, refreshRates } = useCurrencyStore();
  const [from, setFrom] = useState('XAF');
  const [to, setTo] = useState(currency === 'XAF' ? 'USD' : currency);
  const [amountStr, setAmountStr] = useState('');
  const [picker, setPicker] = useState<'from' | 'to' | null>(null);
  const [quote, setQuote] = useState<SignedFxQuote | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const now = useNow();

  useEffect(() => {
    refreshRates().catch(() => {});
  }, [refreshRates]);

  const options = useMemo(
    () => (catalog.length > 0 ? catalog : [{ code: 'XAF', name: 'CFA Franc', symbol: 'FCFA', icon: '🇨🇲', decimalPlaces: 0, isSelectable: true }]),
    [catalog],
  );
  const decimalsOf = (code: string) => options.find((c) => c.code === code)?.decimalPlaces ?? (code === 'XAF' ? 0 : 2);
  const amountMinor = Math.max(0, Math.round(Number(amountStr.replace(/[^\d.]/g, '')) * 10 ** decimalsOf(from) || 0));
  const msLeft = quote ? quoteCountdownMs(quote.expiresAt, now) : 0;

  const getQuote = async () => {
    if (amountMinor <= 0 || from === to) return;
    setQuoting(true);
    setError(null);
    setQuote(null);
    try {
      setQuote(await fetchQuote({ from, to, amountMinor }));
    } catch (e) {
      const code = e instanceof ApiError ? e.code : undefined;
      if (code === 'KYC_TIER_REQUIRED' || code === 'KYC_LIMIT_SINGLE' || code === 'KYC_LIMIT_DAILY' || code === 'KYC_LIMIT_MONTHLY') {
        Alert.alert('Verification needed', e instanceof Error ? e.message : 'Tier limit reached.', [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Verify now', onPress: () => router.push('/kyc/' as never) },
        ]);
      }
      setError(e instanceof Error ? e.message : 'Quote failed.');
    } finally {
      setQuoting(false);
    }
  };

  const confirm = async () => {
    if (!quote || msLeft <= 0) return;
    setConfirming(true);
    setError(null);
    try {
      await api.post('/api/wallet/convert', { quote });
      Alert.alert('Converted', `${formatMinor(quote.amountMinor, quote.from)} → ${formatMinor(quote.quotedMinor, quote.to)}`, [
        { text: 'Done', onPress: () => router.back() },
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Conversion failed.');
    } finally {
      setConfirming(false);
    }
  };

  const pick = (side: 'from' | 'to') => setPicker(side);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{t('convert_title')}</Text>

      <Text style={styles.label}>{t('convert_from')}</Text>
      <TouchableOpacity style={styles.select} onPress={() => pick('from')} accessibilityRole="button" accessibilityLabel={`${t('convert_from')} ${from}`}>
        <Text style={styles.selectText}>{from}</Text>
      </TouchableOpacity>

      <Text style={styles.label}>{t('convert_to')}</Text>
      <TouchableOpacity style={styles.select} onPress={() => pick('to')} accessibilityRole="button" accessibilityLabel={`${t('convert_to')} ${to}`}>
        <Text style={styles.selectText}>{to}</Text>
      </TouchableOpacity>

      <Text style={styles.label}>{t('convert_amount')} ({from})</Text>
      <TextInput
        style={styles.input}
        value={amountStr}
        onChangeText={setAmountStr}
        keyboardType="decimal-pad"
        placeholder="0"
        placeholderTextColor={Colors.muted}
        accessibilityLabel={t('convert_amount')}
      />

      <TouchableOpacity
        style={[styles.cta, (quoting || amountMinor <= 0 || from === to) && styles.ctaDisabled]}
        onPress={getQuote}
        disabled={quoting || amountMinor <= 0 || from === to}
        accessibilityRole="button"
        accessibilityLabel={t('convert_quote')}
      >
        <Text style={styles.ctaText}>{quoting ? t('convert_quoting') : t('convert_quote')}</Text>
      </TouchableOpacity>

      {error && <Text style={styles.error} accessibilityRole="alert">{error}</Text>}

      {quote && (
        <View style={styles.quote} accessibilityRole="summary">
          <Text style={styles.quoteMain}>
            {formatMinor(quote.amountMinor, quote.from)} → {formatMinor(quote.quotedMinor, quote.to)}
          </Text>
          <Text style={msLeft > 0 ? styles.quoteMeta : styles.quoteExpired}>
            {msLeft > 0 ? `${t('convert_expires')} ${Math.ceil(msLeft / 1000)}s` : t('convert_expired')}
          </Text>
          <TouchableOpacity
            style={[styles.cta, (confirming || msLeft <= 0) && styles.ctaDisabled]}
            onPress={confirm}
            disabled={confirming || msLeft <= 0}
            accessibilityRole="button"
            accessibilityLabel={t('convert_confirm')}
          >
            <Text style={styles.ctaText}>{confirming ? t('convert_confirming') : t('convert_confirm')}</Text>
          </TouchableOpacity>
        </View>
      )}

      <Modal visible={picker !== null} transparent animationType="fade" onRequestClose={() => setPicker(null)}>
        <View style={styles.sheet}>
          <View style={styles.sheetBox}>
            <FlatList
              data={options}
              keyExtractor={(c) => c.code}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.opt}
                  onPress={() => {
                    if (picker === 'from') setFrom(item.code);
                    else setTo(item.code);
                    setQuote(null);
                    setPicker(null);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Pick ${item.code}`}
                >
                  <Text style={styles.optText}>{item.icon} {item.code} · {item.symbol}</Text>
                </TouchableOpacity>
              )}
            />
            <TouchableOpacity style={styles.close} onPress={() => setPicker(null)} accessibilityRole="button" accessibilityLabel={t('close')}>
              <Text style={styles.closeText}>{t('close')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background, padding: Spacing.lg },
  title: { ...Fonts.extrabold, fontSize: 24, color: Colors.white, marginTop: 48, marginBottom: 16 },
  label: { ...Fonts.bold, fontSize: 12, color: Colors.muted, marginTop: 12, marginBottom: 6, textTransform: 'uppercase' },
  select: { backgroundColor: Colors.card, borderRadius: BorderRadius.lg, minHeight: 52, justifyContent: 'center', paddingHorizontal: 16, borderWidth: 1, borderColor: Colors.border },
  selectText: { ...Fonts.bold, fontSize: 17, color: Colors.white },
  input: { backgroundColor: Colors.card, borderRadius: BorderRadius.lg, minHeight: 52, paddingHorizontal: 16, fontSize: 17, color: Colors.white, borderWidth: 1, borderColor: Colors.border },
  cta: { backgroundColor: Colors.primary, borderRadius: BorderRadius.lg, minHeight: 52, alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  ctaDisabled: { opacity: 0.5 },
  ctaText: { ...Fonts.bold, fontSize: 16, color: Colors.white },
  error: { color: Colors.error, fontSize: 13, marginTop: 12, textAlign: 'center' },
  quote: { marginTop: 16, backgroundColor: Colors.card, borderRadius: BorderRadius.lg, padding: 16, borderWidth: 1, borderColor: Colors.border },
  quoteMain: { ...Fonts.extrabold, fontSize: 18, color: Colors.white, textAlign: 'center' },
  quoteMeta: { fontSize: 13, color: Colors.muted, textAlign: 'center', marginTop: 4 },
  quoteExpired: { fontSize: 13, color: Colors.error, textAlign: 'center', marginTop: 4 },
  sheet: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheetBox: { backgroundColor: Colors.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, maxHeight: '70%' },
  opt: { minHeight: 52, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: Colors.border },
  optText: { fontSize: 16, color: Colors.white },
  close: { minHeight: 52, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  closeText: { ...Fonts.bold, fontSize: 15, color: Colors.primary },
});
