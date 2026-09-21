/**
 * Expo signup — Step 3 profile + activation (Phase 5).
 * Short form → profile token → activate(platform mobile) → Firebase custom
 * token sign-in → dashboard. Firebase persistence (AsyncStorage) holds the
 * session; no token is written to disk by hand.
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, ScrollView, Switch, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { signInWithCustomToken } from 'firebase/auth';
import { auth } from '../../../shared/firebase';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { useLocaleStore } from '../../../shared/locale';
import { api } from '../../../shared/api';
import { useSignupStore } from '../../../shared/signup';

export default function SignupProfileScreen() {
  const router = useRouter();
  const { t } = useLocaleStore();
  const { signupToken, country, reset } = useSignupStore();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('');
  const [terms, setTerms] = useState(false);
  const [working, setWorking] = useState(false);

  const submit = async () => {
    if (fullName.trim().length < 2) {
      Alert.alert('Error', t('otp_fullname'));
      return;
    }
    if (!city.trim()) {
      Alert.alert('Error', t('otp_city'));
      return;
    }
    if (!terms) {
      Alert.alert('Error', t('otp_create_account'));
      return;
    }
    if (!signupToken) {
      Alert.alert('Error', t('otp_code'));
      router.replace('/signup/phone' as never);
      return;
    }
    setWorking(true);
    try {
      const p = await api.post<{ signupToken: string }>(`/api/auth/signup/profile`, {
        token: signupToken,
        fullName: fullName.trim(),
        ...(email.trim() ? { email: email.trim() } : {}),
        country,
        city: city.trim(),
        terms: true,
      });
      const a = await api.post<{ uid: string; customToken: string }>(`/api/auth/signup/complete`, {
        signupToken: p.signupToken,
        platform: 'mobile',
      });
      await signInWithCustomToken(auth, a.customToken);
      reset();
      router.replace('/(tabs)' as never);
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setWorking(false);
    }
  };

  return (
    <ScrollView style={styles.wrap} contentContainerStyle={styles.container}>
      <Text style={styles.title}>{t('otp_fullname')}</Text>
      <TextInput style={styles.input} value={fullName} onChangeText={setFullName} placeholder="Amina Mbarga"
        placeholderTextColor={Colors.muted} autoCapitalize="words" accessibilityLabel={t('otp_fullname')} />
      <Text style={styles.label}>Email (optional)</Text>
      <TextInput style={styles.input} value={email} onChangeText={setEmail} keyboardType="email-address"
        autoCapitalize="none" placeholderTextColor={Colors.muted} accessibilityLabel="Email" />
      <Text style={styles.label}>{t('otp_city')}</Text>
      <TextInput style={styles.input} value={city} onChangeText={setCity} placeholder="Douala"
        placeholderTextColor={Colors.muted} accessibilityLabel={t('otp_city')} />
      <View style={styles.terms}>
        <Switch value={terms} onValueChange={setTerms} accessibilityLabel="Terms" />
        <Text style={styles.termsText}>Terms & Privacy</Text>
      </View>
      <TouchableOpacity style={[styles.cta, working && styles.disabled]} onPress={submit} disabled={working}
        accessibilityRole="button" accessibilityLabel={t('otp_create_account')}>
        <Text style={styles.ctaText}>{working ? t('loading') : t('otp_create_account')}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: Colors.background },
  container: { padding: Spacing.lg, paddingTop: 72 },
  title: { ...Fonts.extrabold, fontSize: 24, color: Colors.white },
  label: { ...Fonts.bold, fontSize: 12, color: Colors.muted, marginTop: 14, textTransform: 'uppercase' },
  input: { backgroundColor: Colors.card, borderRadius: BorderRadius.lg, minHeight: 52, paddingHorizontal: 16, fontSize: 16, color: Colors.white, borderWidth: 1, borderColor: Colors.border, marginTop: 6 },
  terms: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16, minHeight: 48 },
  termsText: { color: Colors.white, flex: 1 },
  cta: { backgroundColor: Colors.primary, borderRadius: BorderRadius.lg, minHeight: 56, alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  disabled: { opacity: 0.5 },
  ctaText: { ...Fonts.bold, fontSize: 17, color: Colors.white },
});
