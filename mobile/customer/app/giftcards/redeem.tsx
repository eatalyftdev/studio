import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen, Card, Input, Header } from '@components/stitch';
import { HapticButton } from '@shared/components/HapticButton';
import Badge from '@shared/components/Badge';
import { EataTokens } from '@theme/tokens';
import { api, ApiError } from '@shared/api';

interface RedeemResponse {
  success: boolean;
  redemption: {
    id: string;
    brand: string;
    currency: string;
    faceValueMinor: number;
    quotedXafMinor: number;
    rateUsed: number;
    spreadPercent: number;
    volatilityBufferPercent: number;
    status: string;
    expiresAt: string;
  };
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
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RedeemResponse['redemption'] | null>(null);

  const handleSubmit = async () => {
    setError(null);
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
      });
      setResult(res.redemption);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not submit this gift card. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen scroll>
      <Header title="Redeem Gift Card" subtitle="Cash in a code to your XAF wallet" onBack={() => router.back()} />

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
        {error ? (
          <Text style={styles.errorText}>{error}</Text>
        ) : (
          <Text style={styles.helperText}>
            The XAF quote locks for 20 seconds (market rate minus spread and volatility buffer), then awaits
            operator review before credit.
          </Text>
        )}
        <HapticButton onPress={() => void handleSubmit()} loading={submitting} disabled={submitting} style={styles.submitWrap}>
          <View style={styles.submitBtn}>
            <Text style={styles.submitBtnText}>{submitting ? 'Submitting…' : 'Redeem Gift Card'}</Text>
          </View>
        </HapticButton>
      </Card>

      {result ? (
        <Card padding="lg" style={styles.card}>
          <View style={styles.resultTop}>
            <Text style={styles.resultTitle}>Quote locked</Text>
            <Badge variant="success" size="sm">
              Pending review
            </Badge>
          </View>
          <Text style={styles.resultAmount}>
            {(result.quotedXafMinor / 100).toLocaleString('en-US', { maximumFractionDigits: 0 })} XAF
          </Text>
          <Text style={styles.resultDetail}>
            {result.brand} · {result.currency} {(result.faceValueMinor / 10 ** decimalsFor(result.currency)).toFixed(2)} ·
            rate {result.rateUsed.toFixed(2)} · spread {result.spreadPercent}% + buffer {result.volatilityBufferPercent}%
          </Text>
          <Text style={styles.resultDetail}>
            20s FX lock expires {new Date(result.expiresAt).toLocaleTimeString()}. Credit lands after operator approval.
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
});
