import React, { useEffect } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { EataTokens } from '@theme/tokens';
import { getRestSession } from '@shared/restAuth';

export default function AuthSplashScreen() {
  const router = useRouter();

  useEffect(() => {
    let active = true;
    getRestSession().then((s) => {
      if (active && s?.idToken) {
        router.replace('/(tabs)');
      }
    });
    return () => { active = false; };
  }, [router]);

  return (
    <LinearGradient colors={['#0F766E', '#101414', '#101414']} style={styles.root}>
      <View style={styles.center}>
        <View style={styles.logoCircle}>
          <Ionicons name="flash" size={44} color="#A3FAEF" />
        </View>
        <Text style={styles.title}>EataLyft</Text>
        <Text style={styles.subtitle}>Fintech Super App • Intercity Bus • Boxo Mini-Apps</Text>
      </View>

      <View style={styles.actions}>
        <Pressable style={styles.primaryBtn} onPress={() => router.push('/(auth)/onboarding')}>
          <Text style={styles.primaryText}>Get Started</Text>
          <Ionicons name="arrow-forward" size={18} color="#101414" />
        </Pressable>
        <Pressable style={styles.secondaryBtn} onPress={() => router.push('/(auth)/login')}>
          <Text style={styles.secondaryText}>Sign In to Existing Wallet</Text>
        </Pressable>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'space-between', padding: 24, paddingTop: 80, paddingBottom: 44 },
  center: { alignItems: 'center', gap: 14, marginTop: 60 },
  logoCircle: {
    width: 96,
    height: 96,
    borderRadius: 32,
    backgroundColor: 'rgba(15,118,110,0.28)',
    borderWidth: 1.5,
    borderColor: '#80D5CB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: '#FFFFFF', fontSize: 36, fontWeight: '900', letterSpacing: -1 },
  subtitle: { color: '#BDC9C6', fontSize: 14, textAlign: 'center' },
  actions: { gap: 12 },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#80D5CB',
    borderRadius: 999,
    paddingVertical: 16,
  },
  primaryText: { color: '#101414', fontSize: 16, fontWeight: '900' },
  secondaryBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: EataTokens.colors.surface,
    borderWidth: 1,
    borderColor: EataTokens.colors.border,
    borderRadius: 999,
    paddingVertical: 15,
  },
  secondaryText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});