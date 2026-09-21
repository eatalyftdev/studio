import React, { useState } from 'react';
import { View, Text, TextInput, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { auth, db } from '../../lib/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { S, Cta } from '../../lib/ui';
import { useSession } from '../../lib/store';

export default function LoginScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setWorking(true);
    setError(null);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const snap = await getDoc(doc(db, 'realtors', cred.user.uid));
      if (!snap.exists()) {
        await auth.signOut().catch(() => {});
        throw new Error('No realtor account for this email. Register first.');
      }
      useSession.getState().setSession(cred.user.uid);
      // Push lifecycle: registers only if permission already granted. Non-blocking.
      import('../../lib/push').then((m) => m.registerRealtorPush().catch(() => {})).catch(() => {});
      router.replace('/(tabs)/dashboard' as never);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign-in failed.');
    } finally {
      setWorking(false);
    }
  };

  return (
    <View style={S.container}>
      <Text style={S.title}>Welcome back</Text>
      <Text style={S.sub}>Sign in to your realtor workspace.</Text>
      <Text style={S.label}>Email</Text>
      <TextInput style={S.input} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" accessibilityLabel="Email" />
      <Text style={S.label}>Password</Text>
      <TextInput style={S.input} value={password} onChangeText={setPassword} secureTextEntry accessibilityLabel="Password" />
      {error && <Text style={S.error} accessibilityRole="alert">{error}</Text>}
      <Cta title={working ? 'Signing in…' : 'Sign in'} onPress={submit} disabled={working || !email || !password} />
      <Cta title="Create account" onPress={() => router.push('/(auth)/register' as never)} />
    </View>
  );
}
