import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, Alert, ActivityIndicator, ScrollView,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../../../shared/firebase';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';

export default function VendorLoginScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ role?: string }>();
  const roleHint = params.role === 'shop' ? 'shop' : 'vendor';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const isShop = roleHint === 'shop';
  const title = isShop ? 'Shop Sign In' : 'Vendor Sign In';
  const subtitle = isShop ? 'Access your shop dashboard' : 'Access your restaurant dashboard';
  const placeholder = isShop ? 'shop@example.com' : 'restaurant@example.com';
  const allowedRoles = isShop ? ['shop'] : ['vendor'];

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      Alert.alert('Missing fields', 'Enter email and password.');
      return;
    }
    setLoading(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
      // Check the role-specific collection — no cross-collection reads
      const collection = isShop ? 'shops' : 'vendors';
      const profileDoc = await getDoc(doc(db, collection, cred.user.uid));
      if (!profileDoc.exists()) {
        // Try the other collection and give a helpful redirect message
        const otherCol = isShop ? 'vendors' : 'shops';
        const otherDoc = await getDoc(doc(db, otherCol, cred.user.uid));
        await auth.signOut();
        if (otherDoc.exists()) {
          Alert.alert(
            'Wrong Role',
            isShop
              ? 'This account is registered as a food vendor, not a shop. Please sign in as a vendor instead.'
              : 'This account is registered as a shop, not a food vendor. Please sign in as a shop owner instead.',
          );
        } else {
          Alert.alert('Not Found', 'No partner account found. Please register first.');
        }
        return;
      }
      const profileData = profileDoc.data();
      if (profileData?.status === 'pending_approval') {
        await auth.signOut();
        Alert.alert('Under Review', 'Your application is still being reviewed. You will be notified by email once approved.');
        return;
      }
      if (profileData?.status === 'suspended') {
        await auth.signOut();
        Alert.alert('Account Suspended', 'Your account has been suspended. Contact support.');
        return;
      }
      router.replace('/(tabs)');
    } catch (e: any) {
      const msg = e.code === 'auth/invalid-credential'
        ? 'Invalid email or password.'
        : e.message || 'Login failed. Please try again.';
      Alert.alert('Login Failed', msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>

        <View style={styles.header}>
          <Text style={styles.roleIcon}>{isShop ? '🛒' : '🍔'}</Text>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </View>

        <View style={styles.form}>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Email Address</Text>
            <TextInput
              style={styles.input}
              placeholder={placeholder}
              placeholderTextColor={Colors.textMuted}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Password</Text>
            <View style={styles.passwordRow}>
              <TextInput
                style={[styles.input, { flex: 1, borderWidth: 0 }]}
                placeholder="Enter your password"
                placeholderTextColor={Colors.textMuted}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
              />
              <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeBtn}>
                <Text style={styles.eyeText}>{showPassword ? '🙈' : '👁️'}</Text>
              </TouchableOpacity>
            </View>
          </View>

          <TouchableOpacity
            style={[styles.loginBtn, loading && styles.btnDisabled]}
            onPress={handleLogin}
            disabled={loading}
            activeOpacity={0.85}
          >
            {loading ? <ActivityIndicator color={Colors.white} /> : <Text style={styles.loginBtnText}>Sign In</Text>}
          </TouchableOpacity>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>Don't have an account? </Text>
          <TouchableOpacity onPress={() => router.push({ pathname: '/(auth)/register', params: { role: roleHint } })}>
            <Text style={styles.footerLink}>Apply Now</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.switchRole}
          onPress={() => router.push('/(auth)/role-select' as any)}
        >
          <Text style={styles.switchRoleText}>
            {isShop ? '🍔 Sign in as a Vendor instead' : '🛒 Sign in as a Shop owner instead'}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  scroll: { flexGrow: 1, paddingHorizontal: Spacing.lg, paddingTop: 60, paddingBottom: 40 },
  backBtn: { marginBottom: Spacing.xl },
  backText: { ...Fonts.medium, color: Colors.textSecondary, fontSize: 15 },
  header: { marginBottom: Spacing.xl * 1.5, gap: 6, alignItems: 'center' },
  roleIcon: { fontSize: 44, marginBottom: 4 },
  title: { ...Fonts.extrabold, fontSize: 32, color: Colors.white },
  subtitle: { ...Fonts.regular, fontSize: 15, color: Colors.textSecondary },
  form: { gap: Spacing.md },
  inputGroup: { gap: 8 },
  label: { ...Fonts.semibold, fontSize: 13, color: Colors.textSecondary },
  input: {
    backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border,
    borderRadius: BorderRadius.md, paddingHorizontal: 16, paddingVertical: 14,
    color: Colors.white, fontSize: 15,
  },
  passwordRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border,
    borderRadius: BorderRadius.md, paddingRight: 12,
  },
  eyeBtn: { padding: 8 },
  eyeText: { fontSize: 18 },
  loginBtn: {
    backgroundColor: Colors.primary, borderRadius: BorderRadius.xl,
    paddingVertical: 18, alignItems: 'center', marginTop: 8,
    shadowColor: Colors.primary, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4, shadowRadius: 12, elevation: 6,
  },
  btnDisabled: { opacity: 0.7 },
  loginBtnText: { ...Fonts.bold, color: Colors.white, fontSize: 16 },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: Spacing.xl },
  footerText: { ...Fonts.regular, color: Colors.textSecondary, fontSize: 14 },
  footerLink: { ...Fonts.bold, color: Colors.primary, fontSize: 14 },
  switchRole: { alignItems: 'center', marginTop: Spacing.md, paddingVertical: 8 },
  switchRoleText: { ...Fonts.medium, fontSize: 13, color: Colors.textSecondary },
});
