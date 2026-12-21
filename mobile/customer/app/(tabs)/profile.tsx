import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Switch } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { signOut } from 'firebase/auth';
import { auth } from '@shared/firebase';
import { api } from '@shared/api';
import { revokeCurrentPushToken } from '@shared/push';
import { useEataTheme } from '@theme/provider';
import { getRestSession, clearRestSession } from '@shared/restAuth';

export default function ProfileScreen() {
  const router = useRouter();
  const { mode, colors, setMode } = useEataTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [email, setEmail] = useState('EataLyft Member');
  const [name, setName] = useState('EataLyft Member');
  const [biometrics, setBiometrics] = useState(false);
  const [securitySaving, setSecuritySaving] = useState(false);

  useEffect(() => {
    let active = true;
    getRestSession().then((s) => {
      if (!active) return;
      if (s?.email) setEmail(s.email);
      if (s?.displayName) setName(s.displayName);
    });
    return () => { active = false; };
  }, []);

  const logout = async () => {
    try {
      await revokeCurrentPushToken().catch((error) => console.warn('[profile] push token revocation failed:', error));
      await signOut(auth);
    } finally {
      await clearRestSession();
      router.replace('/(auth)/login');
    }
  };

  const updateBiometrics = async (enabled: boolean) => {
    setSecuritySaving(true);
    try {
      await api.post('/api/user/security/pin', {
        action: 'toggle_biometric',
        biometricEnabled: enabled,
        biometricType: enabled ? 'device_biometrics' : 'none',
      });
      setBiometrics(enabled);
    } catch (error: any) {
      console.warn('[profile] biometric preference update failed:', error?.message);
    } finally {
      setSecuritySaving(false);
    }
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <View style={styles.profileCard}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{name.slice(0, 1).toUpperCase()}</Text>
        </View>
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.email}>{email}</Text>
      </View>

      <View style={styles.menuCard}>
        <View style={styles.menuRow}>
          <Ionicons name={mode === 'light' ? 'sunny' : 'moon'} size={20} color={colors.primary} />
          <Text style={styles.menuText}>Appearance · {mode === 'light' ? 'Light theme' : 'Dark theme'}</Text>
          <Switch value={mode === 'dark'} onValueChange={(enabled) => setMode(enabled ? 'dark' : 'light')} />
        </View>
        <Pressable style={styles.menuRow} onPress={() => router.push('/signup/pin')}>
          <Ionicons name="keypad" size={20} color={colors.primary} />
          <Text style={styles.menuText}>Set / Reset Safe PIN</Text>
          <Ionicons name="chevron-forward" size={18} color={colors.onSurfaceVariant} />
        </Pressable>
        <View style={styles.menuRow}>
          <Ionicons name="finger-print" size={20} color={colors.primary} />
          <Text style={styles.menuText}>Face ID / Biometric Unlock</Text>
          <Switch value={biometrics} disabled={securitySaving} onValueChange={updateBiometrics} trackColor={{ true: colors.primary, false: colors.outlineVariant }} />
        </View>
        <Pressable style={styles.menuRow} onPress={() => router.push('/verification')}>
          <Ionicons name="id-card" size={20} color={colors.primary} />
          <Text style={styles.menuText}>KYC Identity Verification</Text>
          <Ionicons name="chevron-forward" size={18} color={colors.onSurfaceVariant} />
        </Pressable>
        <Pressable style={styles.menuRow} onPress={() => router.push('/activity')}>
          <Ionicons name="list" size={20} color={colors.primary} />
          <Text style={styles.menuText}>Ledger Activity & Receipts</Text>
          <Ionicons name="chevron-forward" size={18} color={colors.onSurfaceVariant} />
        </Pressable>
      </View>

      <Pressable style={styles.logoutBtn} onPress={logout}>
        <Text style={styles.logoutText}>Sign Out</Text>
      </Pressable>
    </ScrollView>
  );
}

function makeStyles(colors: ReturnType<typeof useEataTheme>['colors']) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },
    content: { padding: 20, paddingTop: 52, paddingBottom: 40, gap: 18 },
    profileCard: { backgroundColor: colors.surfaceContainerLowest, borderRadius: 24, padding: 22, alignItems: 'center', gap: 6, borderWidth: 1, borderColor: colors.outlineVariant },
    avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primaryContainer, alignItems: 'center', justifyContent: 'center' },
    avatarText: { color: colors.onPrimaryContainer, fontSize: 26, fontWeight: '900' },
    name: { color: colors.onSurface, fontSize: 20, fontWeight: '800' },
    email: { color: colors.onSurfaceVariant, fontSize: 13 },
    menuCard: { backgroundColor: colors.surfaceContainerLowest, borderRadius: 22, paddingHorizontal: 16, borderWidth: 1, borderColor: colors.outlineVariant },
    menuRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: colors.outlineVariant },
    menuText: { color: colors.onSurface, fontSize: 14, fontWeight: '700', flex: 1 },
    logoutBtn: { backgroundColor: colors.errorContainer, borderColor: colors.error, borderWidth: 1, borderRadius: 999, paddingVertical: 15, alignItems: 'center' },
    logoutText: { color: colors.onErrorContainer, fontSize: 15, fontWeight: '800' },
  });
}
