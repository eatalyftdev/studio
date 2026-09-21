import React from 'react';
import { View, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { S, T, Cta } from '../../lib/ui';

export default function WelcomeScreen() {
  const router = useRouter();
  return (
    <View style={[S.container, { alignItems: 'stretch' }]}>
      <Text style={{ fontSize: 48, textAlign: 'center' }}>🏠</Text>
      <Text style={[S.title, { marginTop: 16 }]}>EataLyft Realtor</Text>
      <Text style={S.sub}>List properties, win clients, get paid. Homes, land, rentals and short-stays across Central Africa.</Text>
      <View style={{ height: 24 }} />
      <Cta title="Get started" onPress={() => router.push('/(auth)/register' as never)} />
      <Cta title="Sign in" onPress={() => router.push('/(auth)/login' as never)} />
      <Text style={{ color: T.muted, fontSize: 12, textAlign: 'center', marginTop: 16 }}>
        Publishing listings requires identity verification.
      </Text>
    </View>
  );
}
