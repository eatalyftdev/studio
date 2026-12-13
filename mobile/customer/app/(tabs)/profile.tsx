import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Switch } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { EataTokens } from '@theme/tokens';
import { useEataTheme } from '@theme/provider';
import { getRestSession, clearRestSession } from '@shared/restAuth';

export default function ProfileScreen() {
  const router = useRouter();
  const { mode, setMode } = useEataTheme();
  const [email, setEmail] = useState('member@eatalyft.cm');
  const [name, setName] = useState('EataLyft Member');
  const [biometrics, setBiometrics] = useState(false);

  useEffect(() => {
    getRestSession().then((s) => {
      if (s?.email) setEmail(s.email);
      if (s?.displayName) setName(s.displayName);
    });
  }, []);

  const logout = async () => {
    await clearRestSession();
    router.replace('/(auth)/login');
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
          <Ionicons name={mode === 'light' ? 'sunny' : 'moon'} size={20} color={EataTokens.colors.primaryLight} />
          <Text style={styles.menuText}>Appearance · {mode === 'light' ? 'Light theme' : 'Dark theme'}</Text>
          <Switch value={mode === 'dark'} onValueChange={(enabled) => setMode(enabled ? 'dark' : 'light')} />
        </View>
        <Pressable style={styles.menuRow} onPress={() => router.push('/signup/pin')}>
          <Ionicons name="keypad" size={20} color={EataTokens.colors.primaryLight} />
          <Text style={styles.menuText}>Set / Reset 256-Bit Safe PIN</Text>
          <Ionicons name="chevron-forward" size={18} color="#899390" />
        </Pressable>

        <View style={styles.menuRow}>
          <Ionicons name="finger-print" size={20} color={EataTokens.colors.primaryLight} />
          <Text style={styles.menuText}>Face ID / Biometric Unlock</Text>
          <Switch
            value={biometrics}
            onValueChange={setBiometrics}
            trackColor={{ true: EataTokens.colors.primary, false: '#3E4947' }}
          />
        </View>

        <Pressable style={styles.menuRow} onPress={() => router.push('/verification')}>
          <Ionicons name="id-card" size={20} color={EataTokens.colors.primaryLight} />
          <Text style={styles.menuText}>KYC Identity Verification</Text>
          <Ionicons name="chevron-forward" size={18} color="#899390" />
        </Pressable>

        <Pressable style={styles.menuRow} onPress={() => router.push('/activity')}>
          <Ionicons name="list" size={20} color={EataTokens.colors.primaryLight} />
          <Text style={styles.menuText}>Ledger Activity & Receipts</Text>
          <Ionicons name="chevron-forward" size={18} color="#899390" />
        </Pressable>
      </View>

      <Pressable style={styles.logoutBtn} onPress={logout}>
        <Text style={styles.logoutText}>Sign Out</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: EataTokens.colors.bg },
  content: { padding: 20, paddingTop: 52, paddingBottom: 40, gap: 18 },
  profileCard: { backgroundColor: EataTokens.colors.surface, borderRadius: 24, padding: 22, alignItems: 'center', gap: 6, borderWidth: 1, borderColor: EataTokens.colors.border },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: EataTokens.colors.primary, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#FFFFFF', fontSize: 26, fontWeight: '900' },
  name: { color: '#FFFFFF', fontSize: 20, fontWeight: '800' },
  email: { color: EataTokens.colors.textSecondary, fontSize: 13 },
  menuCard: { backgroundColor: EataTokens.colors.surface, borderRadius: 22, paddingHorizontal: 16, borderWidth: 1, borderColor: EataTokens.colors.border },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: EataTokens.colors.borderSubtle },
  menuText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700', flex: 1 },
  logoutBtn: { backgroundColor: 'rgba(147,0,10,0.28)', borderColor: '#93000A', borderWidth: 1, borderRadius: 999, paddingVertical: 15, alignItems: 'center' },
  logoutText: { color: '#FFDAD6', fontSize: 15, fontWeight: '800' },
});