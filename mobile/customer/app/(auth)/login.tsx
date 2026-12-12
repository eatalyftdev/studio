import { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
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
import { signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from '@shared/firebase';
import { EataTokens } from '@theme/tokens';
import { FintechInput, triggerTapFeedback, triggerErrorFeedback } from '@components/ui/FintechFeedback';
import { TopToastBanner, type ToastNotice } from '@components/ui/TopToastBanner';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function FintechLoginScreen() {
  const router = useRouter();
  const [mode, setMode] = useState<'email' | 'whatsapp'>('email');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const emailValid = useMemo(() => EMAIL_RE.test(email.trim()), [email]);

  const handleSocialTap = (provider: 'Google' | 'Facebook' | 'WhatsApp' | 'Apple') => {
    triggerTapFeedback();
    if (provider === 'WhatsApp') {
      setMode('whatsapp');
      return;
    }
    if (provider === 'Facebook') {
      setToast({ id: String(Date.now()), title: 'Service still loading', body: 'Facebook sign-in is rolling out soon.', tone: 'info' });
      return;
    }
    if (provider === 'Apple' && Platform.OS !== 'ios') {
      setToast({ id: String(Date.now()), title: 'Service still loading', body: 'Apple Sign-In is active on iOS devices.', tone: 'info' });
      return;
    }
    setToast({ id: String(Date.now()), title: `${provider} Sign-In`, body: 'Connecting to your account...', tone: 'info' }); };  const handleSignIn = async () => { if (mode === 'whatsapp') { if (phone.trim().length < 8) { triggerErrorFeedback(); setToast({ id: String(Date.now()), title: 'Invalid WhatsApp number', body: 'Enter a valid WhatsApp number.', tone: 'error' }); return; } triggerTapFeedback(); router.push({ pathname: '/signup/otp', params: { phone: phone.trim() } } as any); return; }  if (!emailValid \vert{}\vert{} !password) { triggerErrorFeedback(); setToast({ id: String(Date.now()), title: 'Missing details', body: 'Enter a valid email and password.', tone: 'error' }); return; }  setSubmitting(true); const apiBase = process.env.EXPO_PUBLIC_API_URL \vert{}\vert{} 'https://eatalyft.cm'; try { const checkRes = await fetch(`${apiBase}/api/auth/check-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      }).then((r) => r.json()).catch(() => null);

      if (checkRes && checkRes.exists === false) {
        triggerErrorFeedback();
        setToast({ id: String(Date.now()), title: 'Account not found', body: 'No account exists with this email. Sign up first.', tone: 'error' });
        setSubmitting(false);
        return;
      }
      if (checkRes && checkRes.exists === true && checkRes.emailVerified === false) {
        triggerErrorFeedback();
        setToast({ id: String(Date.now()), title: 'Email not verified', body: 'Please verify your email address before signing in.', tone: 'error' });
        setSubmitting(false);
        return;
      }

      const cred = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
      const idToken = await cred.user.getIdToken();
      await fetch(`${apiBase}/api/auth/session`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken, platform: 'mobile' }), }).catch(() => {});  router.replace('/(tabs)'); } catch (err) { fetch(`${apiBase}/api/health`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Client-Log': 'login' },
        body: JSON.stringify({ error: err instanceof Error ? err.message : String(err) }),
      }).catch(() => {});
      triggerErrorFeedback();
      setToast({ id: String(Date.now()), title: 'Sign in failed', body: 'Check your credentials and connection, then try again.', tone: 'error' });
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

          <Text style={styles.eyebrow}>WELCOME BACK</Text>
          <Text style={styles.title}>Sign In</Text>
          <Text style={styles.sub}>Access your EataPay wallet, active bus passes, eSIMs, and transfers.</Text>

          <View style={styles.segment}>
            <TouchableOpacity
              style={[styles.segBtn, mode === 'email' && styles.segBtnActive]}
              onPress={() => { triggerTapFeedback(); setMode('email'); }}
            >
              <Text style={[styles.segText, mode === 'email' && styles.segTextActive]}>Email</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.segBtn, mode === 'whatsapp' && styles.segBtnActive]}
              onPress={() => { triggerTapFeedback(); setMode('whatsapp'); }}
            >
              <Text style={[styles.segText, mode === 'whatsapp' && styles.segTextActive]}>WhatsApp</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.formCard}>
            {mode === 'whatsapp' ? (
              <FintechInput
                label="WhatsApp Number"
                placeholder="+237 6XX XXX XXX"
                keyboardType="phone-pad"
                value={phone}
                onChangeText={setPhone}
              />
            ) : (
              <>
                <FintechInput
                  label="Email Address"
                  placeholder="you@example.com"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  value={email}
                  onChangeText={setEmail}
                  hasError={email.length > 0 && !emailValid}
                />
                {email.length > 0 && (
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
                )}

                <FintechInput
                  label="Password"
                  placeholder="Enter your password"
                  secureTextEntry
                  value={password}
                  onChangeText={setPassword}
                />
              </>
            )}

            <TouchableOpacity
              style={styles.submitBtn}
              disabled={submitting}
              onPress={handleSignIn}
              activeOpacity={0.9}
            >
              <Text style={styles.submitText}>{submitting ? 'Signing In...' : 'Sign In'}</Text>
            </TouchableOpacity>
          </View>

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

            {Platform.OS === 'ios' && (
              <TouchableOpacity style={styles.socialBtn} onPress={() => handleSocialTap('Apple')}>
                <Ionicons name="logo-apple" size={18} color="#FFFFFF" />
                <Text style={styles.socialText}>Apple</Text>
              </TouchableOpacity>
            )}
          </View>

          <TouchableOpacity style={styles.switchAuth} onPress={() => router.replace('/(auth)/register')}>
            <Text style={styles.switchAuthText}>
              New to EataLyft? <Text style={styles.switchAuthRed}>Sign Up</Text>
            </Text>
          </TouchableOpacity>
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
  segment: {
    flexDirection: 'row',
    backgroundColor: 'rgba(20,20,22,0.9)',
    borderRadius: 999,
    padding: 4,
    borderWidth: 1,
    borderColor: '#27272A',
    marginBottom: 16,
  },
  segBtn: { flex: 1, paddingVertical: 10, borderRadius: 999, alignItems: 'center' },
  segBtnActive: { backgroundColor: EataTokens.colors.primary },
  segText: { color: '#A1A1AA', fontSize: 13, fontWeight: '700' },
  segTextActive: { color: '#FFFFFF' },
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