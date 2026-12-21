import { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { auth } from '@shared/firebase';
import { firebaseRestSignIn, firestoreRestUpsertDoc } from '@shared/restAuth';

import { EataTokens } from '@theme/tokens';
import { FintechInput, triggerTapFeedback, triggerErrorFeedback } from '@components/ui/FintechFeedback';
import { TopToastBanner, type ToastNotice } from '@components/ui/TopToastBanner';
import { SlideInBox } from '@components/ui/FintechMotion';
import { getApiBaseUrl } from '@components/ui/apiBase';
import { sendBrandedPushNotification } from '@components/ui/FintechPermissions';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function mapSignInError(err: any): string {
  const code = String(err?.code || '');
  if (code.includes('user-not-found') || code.includes('invalid-credential') || code.includes('wrong-password')) {
    return 'Incorrect email or password. Please check and try again.';
  }
  if (code.includes('too-many-requests')) {
    return 'Too many failed attempts. Wait a moment before trying again.';
  }
  if (code.includes('network-request-failed')) {
    return 'Network error reaching Firebase. Check your internet connection and try again.';
  }
  return 'Sign in failed. Please check your credentials and try again.';
}

export default function FintechLoginScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const emailValid = useMemo(() => EMAIL_RE.test(email.trim()), [email]);

  const handleSocialTap = async (provider: 'Google' | 'Facebook' | 'WhatsApp' | 'Apple') => {
    triggerTapFeedback();
    if (provider === 'WhatsApp') {
      router.push('/signup/phone' as any);
      return;
    }
    if (provider === 'Apple' && Platform.OS !== 'ios') {
      setToast({
        id: String(Date.now()),
        title: 'Service still loading',
        body: 'Apple Sign-In is active on iOS devices.',
        tone: 'info',
      });
      return;
    }
    const apiBase = getApiBaseUrl();
    const oauthUrl = `${apiBase}/api/auth/oauth/start?provider=${provider.toLowerCase()}&platform=${Platform.OS === 'web' ? 'web' : 'mobile'}`;
    try {
      const probe = await fetch(oauthUrl, { redirect: 'manual' });
      if (probe.status === 503 || probe.status === 404) {
        setToast({
          id: String(Date.now()),
          title: 'Service still loading',
          body: `${provider} OAuth is awaiting Admin configuration.`,
          tone: 'info',
        });
        return;
      }
      await Linking.openURL(oauthUrl);
    } catch {
      await Linking.openURL(oauthUrl).catch(() => {
        setToast({
          id: String(Date.now()),
          title: 'Service still loading',
          body: `${provider} sign-in could not be opened right now.`,
          tone: 'info',
        });
      });
    }
  };

  const handleSignIn = async () => {
    if (!emailValid || !password) {
      triggerErrorFeedback();
      const title = 'Missing details';
      const body = 'Enter a valid email and password.';
      setToast({ id: String(Date.now()), title, body, tone: 'error' });
      sendBrandedPushNotification(title, body, { screen: 'login' });
      return;
    }

    setSubmitting(true);
    try {
      const cleanEmail = email.trim().toLowerCase();
      const session = await firebaseRestSignIn(cleanEmail, password);
      // Mirror the REST-created session into the Firebase JS SDK so the root
      // auth listener, Firestore subscriptions and API client share one user.
      const credential = await signInWithEmailAndPassword(auth, cleanEmail, password);
      if (credential.user.uid !== session.uid) {
        await signOut(auth);
        throw new Error('Firebase authentication identity mismatch. Please sign in again.');
      }

      await firestoreRestUpsertDoc('users', session.uid, session.idToken, {
        uid: session.uid,
        email: cleanEmail,
        lastLoginAt: new Date().toISOString(),
      });

      const idToken = session.idToken;
      const apiBase = getApiBaseUrl();
      fetch(`${apiBase}/api/auth/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken, platform: Platform.OS === 'web' ? 'web' : 'mobile' }),
      }).catch(() => {});

      router.replace('/(tabs)');
    } catch (err: any) {
      triggerErrorFeedback();
      const title = 'Sign in failed';
      const body = (err?.message || 'Sign in failed. Please try again.');
      setToast({ id: String(Date.now()), title, body, tone: 'error' });
      sendBrandedPushNotification(title, body, { screen: 'login' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <LinearGradient colors={['#1B0507', '#0A0A0A', '#070708']} style={styles.root}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <TopToastBanner notice={toast} onDismiss={() => setToast(null)} />
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.glowTop} />
          <SlideInBox delay={40}>
            <Text style={styles.eyebrow}>WELCOME BACK</Text>
            <Text style={styles.title}>Sign In</Text>
            <Text style={styles.sub}>Access your EataPay wallet, active bus passes, eSIMs, and transfers.</Text>
          </SlideInBox>
          <SlideInBox delay={120} style={styles.formCard}>
            <FintechInput
              label="Email Address"
              placeholder="you@example.com"
              keyboardType="email-address"
              autoCapitalize="none"
              value={email}
              onChangeText={setEmail}
              hasError={email.length > 0 && !emailValid}
            />
            {email.length > 0 ? (
              <View style={styles.barTrack}>
                <View
                  style={[
                    styles.barFill,
                    {
                      width: emailValid ? '100%' : '45%',
                      backgroundColor: emailValid ? EataTokens.colors.success : EataTokens.colors.error,
                    },
                  ]}
                />
              </View>
            ) : null}
            <FintechInput
              label="Password"
              placeholder="Enter your password"
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />
            <TouchableOpacity
              style={styles.submitBtn}
              disabled={submitting}
              onPress={handleSignIn}
              activeOpacity={0.9}
            >
              <Text style={styles.submitText}>{submitting ? 'Signing In...' : 'Sign In'}</Text>
            </TouchableOpacity>
          </SlideInBox>
          <SlideInBox delay={210}>
            <Text style={styles.orLabel}>Continue with</Text>
            <View style={styles.socialRow}>
              <TouchableOpacity style={styles.socialBtn} onPress={() => handleSocialTap('Google')}>
                <Ionicons name="logo-google" size={18} color="#FFFFFF" />
                <Text style={styles.socialText}>Google</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.socialBtn} onPress={() => handleSocialTap('Facebook')}>
                <Ionicons name="logo-facebook" size={18} color="#60A5FA" />
                <Text style={styles.socialText}>Facebook</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.socialBtn} onPress={() => handleSocialTap('WhatsApp')}>
                <Ionicons name="logo-whatsapp" size={18} color="#34D399" />
                <Text style={styles.socialText}>WhatsApp</Text>
              </TouchableOpacity>
              {Platform.OS === 'ios' ? (
                <TouchableOpacity style={styles.socialBtn} onPress={() => handleSocialTap('Apple')}>
                  <Ionicons name="logo-apple" size={18} color="#FFFFFF" />
                  <Text style={styles.socialText}>Apple</Text>
                </TouchableOpacity>
              ) : null}
            </View>
            <TouchableOpacity style={styles.switchAuth} onPress={() => router.replace('/(auth)/register')}>
              <Text style={styles.switchAuthText}>
                New to EataLyft? <Text style={styles.switchAuthRed}>Sign Up</Text>
              </Text>
            </TouchableOpacity>
          </SlideInBox>
        </ScrollView>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 22, paddingTop: 60, paddingBottom: 42 },
  glowTop: {
    position: 'absolute',
    top: -60,
    right: -50,
    width: 210,
    height: 210,
    borderRadius: 105,
    backgroundColor: 'rgba(227,30,36,0.18)',
  },
  eyebrow: { color: EataTokens.colors.primary, fontSize: 11, fontWeight: '800', letterSpacing: 1.4 },
  title: { color: '#FFFFFF', fontSize: 30, fontWeight: '900', marginTop: 4 },
  sub: { color: '#A1A1AA', fontSize: 13.5, lineHeight: 20, marginTop: 6, marginBottom: 18 },
  formCard: {
    backgroundColor: 'rgba(20,20,22,0.88)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: 24,
    padding: 18,
  },
  barTrack: { height: 4, borderRadius: 2, backgroundColor: '#27272A', overflow: 'hidden', marginTop: -6, marginBottom: 14 },
  barFill: { height: '100%', borderRadius: 2 },
  submitBtn: {
    backgroundColor: EataTokens.colors.primary,
    borderRadius: 999,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 6,
  },
  submitText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  orLabel: { color: '#A1A1AA', fontSize: 12, fontWeight: '700', textAlign: 'center', marginVertical: 18 },
  socialRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  socialBtn: {
    flex: 1,
    minWidth: '30%',
    flexDirection: 'row',
    gap: 7,
    backgroundColor: '#141416',
    borderWidth: 1,
    borderColor: '#2E2E32',
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  socialText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' },
  switchAuth: { alignItems: 'center', marginTop: 22 },
  switchAuthText: { color: '#A1A1AA', fontSize: 13 },
  switchAuthRed: { color: EataTokens.colors.primary, fontWeight: '800' },
});