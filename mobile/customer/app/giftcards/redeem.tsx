import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen, Card, Input, Header, Chip } from '@components/stitch';
import { HapticButton } from '@shared/components/HapticButton';
import Badge from '@shared/components/Badge';
import { EataTokens } from '@theme/tokens';
import { api, ApiError } from '@shared/api';

type PayoutCurrency = 'XAF' | 'USD' | 'EUR';

const PAYOUT_OPTIONS: PayoutCurrency[] = ['XAF', 'USD', 'EUR'];

interface PublicQuote {
  id: string;
  brand: string;
  country: string;
  payoutCurrency: PayoutCurrency;
  netPayoutMinor: number;
  netPayoutFormatted: string;
  status: string;
  expiresAt: string;
}

interface RedeemResponse {
  success: boolean;
  quote: PublicQuote;
}

function decimalsFor(currency: string): number {
  return currency.trim().toUpperCase() === 'XAF' ? 0 : 2;
}

export default function RedeemGiftCardScreen() {
  const router = useRouter();
  const [brand, setBrand] = useState('');
  const [code, setCode] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [amount, setAmount] = useState('');
  const [payoutCurrency, setPayoutCurrency] = useState<PayoutCurrency>('XAF');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [quote, setQuote] = useState<PublicQuote | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!quote) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [quote]);

  const secondsLeft = quote
    ? Math.max(0, Math.ceil((new Date(quote.expiresAt).getTime() - now) / 1000))
    : 0;

  const handleSubmit = async () => {
    setError(null);
    setBlocked(false);
    const cur = currency.trim().toUpperCase();
    const faceMajor = Number(amount.replace(',', '.'));
    if (brand.trim().length < 2) {
      setError('Enter the gift card brand (e.g. Amazon, Apple, Steam).');
      return;
    }
    if (code.trim().length < 4) {
      setError('Enter the full gift card code.');
      return;
    }
    if (!/^[A-Z]{3}$/.test(cur)) {
      setError('Currency must be a 3-letter code (e.g. USD, EUR, NGN).');
      return;
    }
    if (!Number.isFinite(faceMajor) || faceMajor <= 0) {
      setError('Enter a valid face value amount.');
      return;
    }

    const faceValueMinor = Math.round(faceMajor * 10 ** decimalsFor(cur));
    setSubmitting(true);
    try {
      const res = await api.post<RedeemResponse>('/api/giftcards/redeem', {
        brand: brand.trim(),
        code: code.trim(),
        currency: cur,
        faceValueMinor,
        payoutCurrency,
      });
      setQuote(res.quote);
      setNow(Date.now());
    } catch (e) {
      if (e instanceof ApiError && e.code === 'CARD_ALREADY_REDEEMED') {
        setBlocked(true);
        setQuote(null);
      } else if (e instanceof ApiError && e.code === 'QUOTE_EXPIRED') {
        setError('That quote expired — tap Redeem again for a fresh quote.');
      } else {
        setError(e instanceof ApiError ? e.message : 'Could not submit this gift card. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen scroll>
      <Header title="Redeem Gift Card" subtitle="Cash in a code to your wallet" onBack={() => router.back()} />

      <Card padding="lg" style={styles.card}>
        <Input
          label="Brand"
          value={brand}
          onChangeText={setBrand}
          placeholder="Amazon, Apple, Steam…"
          autoCapitalize="words"
          returnKeyType="next"
          containerStyle={styles.field}
        />
        <Input
          label="Gift card code"
          value={code}
          onChangeText={setCode}
          placeholder="XXXX-XXXX-XXXX"
          autoCapitalize="characters"
          autoCorrect={false}
          returnKeyType="next"
          containerStyle={styles.field}
        />
        <View style={styles.row}>
          <Input
            label="Currency"
            value={currency}
            onChangeText={(v) => setCurrency(v.toUpperCase())}
            placeholder="USD"
            autoCapitalize="characters"
            maxLength={3}
            containerStyle={styles.half}
          />
          <Input
            label="Face value"
            value={amount}
            onChangeText={setAmount}
            placeholder="25.00"
            keyboardType="decimal-pad"
            returnKeyType="done"
            containerStyle={styles.half}
          />
        </View>
        <Text style={styles.fieldLabel}>Payout currency</Text>
        <View style={styles.chipRow}>
          {PAYOUT_OPTIONS.map((option) => (
            <Chip
              key={option}
              selected={payoutCurrency === option}
              onPress={() => setPayoutCurrency(option)}
            >
              {option}
            </Chip>
          ))}
        </View>
        {error ? (
          <Text style={styles.errorText}>{error}</Text>
        ) : (
          <Text style={styles.helperText}>
            Your net payout is locked for 20 seconds, then verified and credited automatically to your{' '}
            {payoutCurrency} balance.
          </Text>
        )}
        <HapticButton onPress={() => void handleSubmit()} loading={submitting} disabled={submitting} style={styles.submitWrap}>
          <View style={styles.submitBtn}>
            <Text style={styles.submitBtnText}>{submitting ? 'Submitting…' : 'Redeem Gift Card'}</Text>
          </View>
        </HapticButton>
      </Card>

      {blocked ? (
        <Card padding="lg" style={styles.card}>
          <View style={styles.resultTop}>
            <Text style={styles.resultTitle}>Already redeemed</Text>
            <Badge variant="error" size="sm">
              Blocked
            </Badge>
          </View>
          <Text style={[styles.resultDetail, styles.blockedText]}>
            This gift card has already been used and cannot be redeemed again. Each code can only be cashed in once —
            check the code and try a different card.
          </Text>
        </Card>
      ) : quote ? (
        <Card padding="lg" style={styles.card}>
          <View style={styles.resultTop}>
            <Text style={styles.resultTitle}>You&apos;ll receive</Text>
            <Badge variant="success" size="sm">
              Pending verification
            </Badge>
          </View>
          <Text style={styles.resultAmount}>{quote.netPayoutFormatted}</Text>
          <Text style={styles.resultDetail}>
            {quote.brand} · paid to your {quote.payoutCurrency} balance
          </Text>
          <Text style={styles.resultDetail}>
            {secondsLeft > 0
              ? `Quote locked — ${secondsLeft}s left.`
              : 'Quote window passed — a fresh quote is issued automatically at settlement.'}{' '}
            Credit lands in your wallet once verification completes.
          </Text>
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: EataTokens.spacing.md, gap: EataTokens.spacing.md },
  field: { marginBottom: EataTokens.spacing.md },
  row: { flexDirection: 'row', gap: EataTokens.spacing.md, marginBottom: EataTokens.spacing.md },
  half: { flex: 1 },
  fieldLabel: { color: EataTokens.colors.textSecondary, fontSize: 12, fontWeight: '700', marginBottom: EataTokens.spacing.xs },
  chipRow: { flexDirection: 'row', gap: EataTokens.spacing.sm, marginBottom: EataTokens.spacing.md },
  helperText: { color: EataTokens.colors.textSecondary, fontSize: 12, lineHeight: 17, marginBottom: EataTokens.spacing.md },
  errorText: { color: '#FCA5A5', fontSize: 13, fontWeight: '600', marginBottom: EataTokens.spacing.md },
  submitWrap: { marginTop: EataTokens.spacing.xs },
  submitBtn: {
    backgroundColor: EataTokens.colors.primary,
    borderRadius: 999,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  resultTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: EataTokens.spacing.sm },
  resultTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  resultAmount: { color: EataTokens.colors.primaryLight, fontSize: 28, fontWeight: '900', marginBottom: EataTokens.spacing.xs },
  resultDetail: { color: EataTokens.colors.textSecondary, fontSize: 12, lineHeight: 17 },
  blockedText: { color: '#FCA5A5' },
});
