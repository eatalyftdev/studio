/**
 * Expo signup — Step 2 OTP boxes (Phase 5).
 * Auto-advance/rewind, countdown resend, attempts hint, blocked state,
 * deep-link resume (eatalyft://signup → store has the phone step).
 */
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { useLocaleStore } from '../../../shared/locale';
import { api, ApiError } from '../../../shared/api';
import { deviceId, useSignupStore } from '../../../shared/signup';

const LEN = 6;

function fmt(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function SignupOtpScreen() {
  const router = useRouter();
  const { t } = useLocaleStore();
  const { phone, country, masked, cooldownSec, setPhoneStep, setToken } = useSignupStore();
  const [digits, setDigits] = useState<string[]>(Array(LEN).fill(''));
  const [cooldown, setCooldown] = useState(cooldownSec);
  const [working, setWorking] = useState(false);
  const refs = useRef<Array<TextInput | null>>([]);

  useEffect(() => {
    setCooldown(cooldownSec);
  }, [cooldownSec]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  useEffect(() => {
    refs.current[0]?.focus();
  }, []);

  const submit = async (full?: string) => {
    const code = full ?? digits.join('');
    if (code.length !== LEN || working) return;
    setWorking(true);
    try {
      const did = await deviceId();
      const j = await api.post<{ signupToken: string; loginHint: boolean }>(`/api/auth/signup/verify`, {
        phone,
        country,
        code,
        deviceId: did,
      });
      if (j.loginHint) {
        Alert.alert(t('otp_code'), 'Registered — please sign in.', [
          { text: 'OK', onPress: () => router.replace('/(auth)' as never) },
        ]);
        return;
      }
      setToken(j.signupToken);
      router.push('/signup/profile' as never);
    } catch (e) {
      const codeErr = e instanceof ApiError ? e.code : undefined;
      if (codeErr === 'BLOCKED') {
        Alert.alert(t('otp_blocked'), e instanceof Error ? e.message : '');
      } else {
        Alert.alert('Error', e instanceof Error ? e.message : 'Try again.');
      }
      setDigits(Array(LEN).fill(''));
      refs.current[0]?.focus();
    } finally {
      setWorking(false);
    }
  };

  const onChange = (i: number, v: string) => {
    const clean = v.replace(/\D/g, '');
    if (clean.length > 1) {
      const next = [...digits];
      for (let k = 0; k < LEN - i && k < clean.length; k++) next[i + k] = clean[k] ?? '';
      setDigits(next);
      const full = next.join('');
      if (full.length === LEN) submit(full).catch(() => {});
      else refs.current[Math.min(i + clean.length, LEN - 1)]?.focus();
      return;
    }
    const next = [...digits];
    next[i] = clean;
    setDigits(next);
    if (clean && i < LEN - 1) refs.current[i + 1]?.focus();
    const full = next.join('');
    if (full.length === LEN) submit(full).catch(() => {});
  };

  const resend = async () => {
    try {
      const did = await deviceId();
      const j = await api.post<{ masked: string; retryAfterSec: number }>(`/api/auth/signup/phone`, {
        phone,
        country,
        deviceId: did,
      });
      setPhoneStep(phone, country, j.masked, j.retryAfterSec ?? 60);
      setCooldown(j.retryAfterSec ?? 60);
      setDigits(Array(LEN).fill(''));
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Try again.');
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{t('otp_code')}</Text>
      <Text style={styles.sub}>{t('otp_sent_to')} {masked || phone}</Text>
      <View style={styles.boxes}>
        {digits.map((d, i) => (
          <TextInput
            key={i}
            ref={(el) => {
              refs.current[i] = el;
            }}
            style={styles.box}
            value={d}
            onChangeText={(v) => onChange(i, v)}
            onKeyPress={({ nativeEvent }) => {
              if (nativeEvent.key === 'Backspace' && !digits[i] && i > 0) refs.current[i - 1]?.focus();
            }}
            keyboardType="number-pad"
            maxLength={i === 0 ? LEN : 1}
            textAlign="center"
            accessibilityLabel={`${t('otp_code')} ${i + 1}/6`}
          />
        ))}
      </View>
      <TouchableOpacity style={[styles.cta, working && styles.disabled]} onPress={() => submit()} disabled={working}
        accessibilityRole="button" accessibilityLabel={t('otp_verify')}>
        <Text style={styles.ctaText}>{working ? t('loading') : t('otp_verify')}</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.ghost} onPress={resend} disabled={cooldown > 0}
        accessibilityRole="button" accessibilityLabel={t('otp_resend')}>
        <Text style={[styles.ghostText, cooldown > 0 && styles.dim]}>
          {cooldown > 0 ? `${t('otp_resend_in')} ${fmt(cooldown)}` : t('otp_resend')}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background, padding: Spacing.lg, justifyContent: 'center' },
  title: { ...Fonts.extrabold, fontSize: 22, color: Colors.white, textAlign: 'center' },
  sub: { color: Colors.muted, textAlign: 'center', marginTop: 8 },
  boxes: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 20 },
  box: { width: 48, height: 60, borderRadius: 14, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.card, color: Colors.white, fontSize: 22, fontWeight: '800' },
  cta: { backgroundColor: Colors.primary, borderRadius: BorderRadius.lg, minHeight: 56, alignItems: 'center', justifyContent: 'center', marginTop: 20 },
  disabled: { opacity: 0.5 },
  ctaText: { ...Fonts.bold, fontSize: 17, color: Colors.white },
  ghost: { alignItems: 'center', minHeight: 48, justifyContent: 'center' },
  ghostText: { ...Fonts.bold, color: Colors.primary },
  dim: { color: Colors.muted },
});
