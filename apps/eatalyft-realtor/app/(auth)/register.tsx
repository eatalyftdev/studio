import React, { useState } from 'react';
import { View, Text, TextInput, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../../lib/firebase';
import { api } from '../../lib/api';
import { S, Cta } from '../../lib/ui';
import { useOnboarding, useSession } from '../../lib/store';

export default function RegisterScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [phoneOk, setPhoneOk] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendCode = async () => {
    if (phone.replace(/\D/g, '').length < 8) {
      setError('Enter a valid phone number first.');
      return;
    }
    setWorking(true);
    setError(null);
    try {
      await api.post('/api/auth/otp/request', { phone: phone.trim() });
      setCodeSent(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send code.');
    } finally {
      setWorking(false);
    }
  };

  const verifyCode = async () => {
    if (!/^\d{6}$/.test(code.trim())) {
      setError('Enter the 6-digit code.');
      return;
    }
    setWorking(true);
    setError(null);
    try {
      const j = await api.post<{ verified: boolean; phone: string }>('/api/auth/otp/verify', { phone: phone.trim(), code: code.trim() });
      if (!j.verified) throw new Error('Wrong code.');
      useOnboarding.getState().set({ phone: j.phone });
      setPhoneOk(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Wrong code.');
    } finally {
      setWorking(false);
    }
  };

  const submit = async () => {
    if (!phoneOk) {
      setError('Verify your phone number first.');
      return;
    }
    setWorking(true);
    setError(null);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      useSession.getState().setSession(cred.user.uid);
      router.replace('/(auth)/location' as never);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Registration failed.');
    } finally {
      setWorking(false);
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: '#0F0F0F' }} contentContainerStyle={[S.container, { justifyContent: 'flex-start', paddingTop: 72 }]}>
      <Text style={S.title}>Create realtor account</Text>
      <Text style={S.sub}>Email + password, then phone OTP.</Text>

      <Text style={S.label}>Email</Text>
      <TextInput style={S.input} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" accessibilityLabel="Email" />
      <Text style={S.label}>Password (min 6)</Text>
      <TextInput style={S.input} value={password} onChangeText={setPassword} secureTextEntry accessibilityLabel="Password" />

      <Text style={S.label}>Phone (WhatsApp OTP)</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TextInput style={[S.input, { flex: 1, marginTop: 0 }]} value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="+237 6XX XX XX XX" placeholderTextColor="#71717A" accessibilityLabel="Phone" />
      </View>
      {!codeSent ? (
        <Cta title={working ? 'Sending…' : 'Send code'} onPress={sendCode} disabled={working} />
      ) : !phoneOk ? (
        <View>
          <Text style={S.label}>6-digit code</Text>
          <TextInput style={S.input} value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} accessibilityLabel="OTP code" />
          <Cta title={working ? 'Checking…' : 'Verify code'} onPress={verifyCode} disabled={working} />
        </View>
      ) : (
        <Text style={{ color: '#22C55E', fontWeight: '700', marginTop: 12 }}>✓ Phone verified</Text>
      )}

      {error && <Text style={S.error} accessibilityRole="alert">{error}</Text>}
      <Cta title={working ? 'Creating…' : 'Create account'} onPress={submit} disabled={working || !email || password.length < 6 || !phoneOk} />
    </ScrollView>
  );
}
