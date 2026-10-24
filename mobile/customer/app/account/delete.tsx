/**
 * Customer app — Delete Account (Phase 2, store requirement).
 * Soft delete: POST /api/user/request-deletion flags users/{uid}
 * (archive design), disables Firebase login, revokes tokens. Wallets and
 * history are preserved. User sees "Account deleted"; sign-in is blocked.
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { signOut } from 'firebase/auth';
import { auth } from '../../../shared/firebase';
import { api } from '../../../shared/api';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { useLocaleStore } from '../../../shared/locale';
import { logoutBoxo } from '../../lib/boxo';

export default function DeleteAccountScreen() {
  const router = useRouter();
  const { t } = useLocaleStore();
  const [reason, setReason] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const [working, setWorking] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async () => {
    if (confirmText.trim().toUpperCase() !== 'DELETE') {
      Alert.alert(t('del_title'), t('del_confirm_label'));
      return;
    }
    setWorking(true);
    try {
      await api.post('/api/user/request-deletion', { confirm: true, reason: reason.trim() || undefined });
      await logoutBoxo();
      await signOut(auth).catch(() => {});
      setDone(true);
    } catch (e) {
      Alert.alert(t('del_title'), e instanceof Error ? e.message : 'Error');
    } finally {
      setWorking(false);
    }
  };

  if (done) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>{t('del_done_t')}</Text>
        <Text style={styles.sub}>{t('del_done_s')}</Text>
        <TouchableOpacity style={styles.cta} onPress={() => router.replace('/(auth)')} accessibilityRole="button" accessibilityLabel={t('del_back')}>
          <Text style={styles.ctaText}>{t('del_back')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{t('del_title')}</Text>
      <Text style={styles.sub}>{t('del_sub')}</Text>
      <Text style={styles.label}>{t('del_reason')}</Text>
      <TextInput
        style={styles.input}
        value={reason}
        onChangeText={setReason}
        placeholder={t('del_reason')}
        placeholderTextColor={Colors.muted}
        accessibilityLabel={t('del_reason')}
      />
      <Text style={styles.label}>{t('del_confirm_label')}</Text>
      <TextInput
        style={styles.input}
        value={confirmText}
        onChangeText={setConfirmText}
        placeholder="DELETE"
        placeholderTextColor={Colors.muted}
        autoCapitalize="characters"
        accessibilityLabel={t('del_confirm_label')}
      />
      <TouchableOpacity
        style={[styles.danger, working && styles.disabled]}
        onPress={submit}
        disabled={working}
        accessibilityRole="button"
        accessibilityLabel={t('del_cta')}
      >
        <Text style={styles.dangerText}>{working ? t('del_deleting') : t('del_cta')}</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.back} onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('back')}>
        <Text style={styles.backText}>{t('cancel')}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background, padding: Spacing.lg, justifyContent: 'center' },
  title: { ...Fonts.extrabold, fontSize: 22, color: Colors.error, textAlign: 'center' },
  sub: { ...Fonts.regular, fontSize: 14, color: Colors.muted, textAlign: 'center', marginTop: 8 },
  label: { ...Fonts.bold, fontSize: 12, color: Colors.muted, marginTop: 16, marginBottom: 6, textTransform: 'uppercase' },
  input: { backgroundColor: Colors.card, borderRadius: BorderRadius.lg, minHeight: 52, paddingHorizontal: 16, fontSize: 15, color: Colors.white, borderWidth: 1, borderColor: Colors.border },
  danger: { backgroundColor: Colors.error, borderRadius: BorderRadius.lg, minHeight: 52, alignItems: 'center', justifyContent: 'center', marginTop: 20 },
  disabled: { opacity: 0.5 },
  dangerText: { ...Fonts.bold, fontSize: 16, color: Colors.white },
  cta: { backgroundColor: Colors.primary, borderRadius: BorderRadius.lg, minHeight: 52, alignItems: 'center', justifyContent: 'center', marginTop: 24 },
  ctaText: { ...Fonts.bold, fontSize: 16, color: Colors.white },
  back: { alignItems: 'center', marginTop: 12, minHeight: 44, justifyContent: 'center' },
  backText: { ...Fonts.bold, fontSize: 14, color: Colors.muted },
});
