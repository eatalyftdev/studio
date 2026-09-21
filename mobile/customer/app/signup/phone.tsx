/**
 * Expo signup — Step 1 phone (Phase 5).
 * Country auto-detected via /api/fx/detect; dial map is display-only,
 * the server parses E.164 authoritatively with libphonenumber.
 */
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, Modal, FlatList, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { useLocaleStore } from '../../../shared/locale';
import { api, ApiError } from '../../../shared/api';
import { deviceId, useSignupStore } from '../../../shared/signup';

const DIALS = [
  { cc: 'CM', dial: '237' }, { cc: 'GA', dial: '241' }, { cc: 'GQ', dial: '240' },
  { cc: 'TD', dial: '235' }, { cc: 'CF', dial: '236' }, { cc: 'CG', dial: '242' },
  { cc: 'NG', dial: '234' }, { cc: 'SN', dial: '221' }, { cc: 'CI', dial: '225' },
  { cc: 'GH', dial: '233' }, { cc: 'BJ', dial: '229' }, { cc: 'TG', dial: '228' },
  { cc: 'FR', dial: '33' }, { cc: 'US', dial: '1' }, { cc: 'GB', dial: '44' },
];

export default function SignupPhoneScreen() {
  const router = useRouter();
  const { t } = useLocaleStore();
  const setPhoneStep = useSignupStore((s) => s.setPhoneStep);
  const [cc, setCc] = useState('CM');
  const [national, setNational] = useState('');
  const [picker, setPicker] = useState(false);
  const [working, setWorking] = useState(false);

  useEffect(() => {
    api
      .get<{ country: string }>('/api/fx/detect')
      .then((d) => {
        if (DIALS.some((x) => x.cc === d.country)) setCc(d.country);
      })
      .catch(() => {});
  }, []);

  const dial = DIALS.find((d) => d.cc === cc)?.dial ?? '';

  const submit = async () => {
    const digits = national.replace(/\D/g, '');
    if (digits.length < 7) {
      Alert.alert(t('otp_phone'), t('otp_phone'));
      return;
    }
    setWorking(true);
    try {
      const did = await deviceId();
      const j = await api.post<{ masked: string; retryAfterSec: number }>(`/api/auth/signup/phone`, {
        phone: `+${dial}${digits}`,
        country: cc,
        deviceId: did,
      });
      setPhoneStep(`+${dial}${digits}`, cc, j.masked, j.retryAfterSec ?? 60);
      router.push('/signup/otp' as never);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : undefined;
      if (code === 'BLOCKED') Alert.alert(t('otp_blocked'), e instanceof Error ? e.message : '');
      else if (code === 'COUNTRY_BLOCKED') Alert.alert(t('otp_blocked'), e instanceof Error ? e.message : '');
      else Alert.alert('Error', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setWorking(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>EataLyft</Text>
      <Text style={styles.sub}>{t('otp_phone')}</Text>
      <View style={styles.row}>
        <TouchableOpacity style={styles.cc} onPress={() => setPicker(true)} accessibilityRole="button" accessibilityLabel={t('otp_country')}>
          <Text style={styles.ccText}>+{dial}</Text>
        </TouchableOpacity>
        <TextInput
          style={[styles.input, { flex: 1 }]}
          value={national}
          onChangeText={(v) => setNational(v.replace(/[^\d\s]/g, ''))}
          keyboardType="phone-pad"
          placeholder="6XX XX XX XX"
          placeholderTextColor={Colors.muted}
          accessibilityLabel={t('otp_phone')}
        />
      </View>
      <TouchableOpacity style={[styles.cta, working && styles.disabled]} onPress={submit} disabled={working}
        accessibilityRole="button" accessibilityLabel={t('otp_send_code')}>
        <Text style={styles.ctaText}>{working ? t('loading') : t('otp_send_code')}</Text>
      </TouchableOpacity>

      <Modal visible={picker} transparent animationType="fade" onRequestClose={() => setPicker(false)}>
        <View style={styles.sheet}>
          <View style={styles.sheetBox}>
            <FlatList
              data={DIALS}
              keyExtractor={(d) => `${d.cc}-${d.dial}`}
              renderItem={({ item }) => (
                <TouchableOpacity style={styles.opt} onPress={() => { setCc(item.cc); setPicker(false); }}
                  accessibilityRole="button" accessibilityLabel={item.cc}>
                  <Text style={styles.optText}>{item.cc} +{item.dial}</Text>
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background, padding: Spacing.lg, justifyContent: 'center' },
  title: { ...Fonts.extrabold, fontSize: 28, color: Colors.white, textAlign: 'center' },
  sub: { color: Colors.muted, textAlign: 'center', marginTop: 8 },
  row: { flexDirection: 'row', gap: 8, marginTop: 20 },
  cc: { backgroundColor: Colors.card, borderRadius: BorderRadius.lg, minHeight: 56, minWidth: 88, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.border },
  ccText: { ...Fonts.bold, fontSize: 17, color: Colors.white },
  input: { backgroundColor: Colors.card, borderRadius: BorderRadius.lg, minHeight: 56, paddingHorizontal: 16, fontSize: 18, letterSpacing: 1, color: Colors.white, borderWidth: 1, borderColor: Colors.border },
  cta: { backgroundColor: Colors.primary, borderRadius: BorderRadius.lg, minHeight: 56, alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  disabled: { opacity: 0.5 },
  ctaText: { ...Fonts.bold, fontSize: 17, color: Colors.white },
  sheet: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheetBox: { backgroundColor: Colors.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, maxHeight: '60%' },
  opt: { minHeight: 52, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: Colors.border },
  optText: { fontSize: 16, color: Colors.white },
});
