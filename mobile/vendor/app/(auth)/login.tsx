import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, Alert, ActivityIndicator, ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../../../shared/firebase';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';

export default function VendorLoginScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    if (!email.trim() || !password) { Alert.alert('Missing fields', 'Enter email and password.'); return; }
    setLoading(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
      const userDoc = await getDoc(doc(db, 'users', cred.user.uid));
      const role = userDoc.data()?.role;
      if (role !== 'vendor') {
        await auth.signOut();
        Alert.alert('Access Denied', 'This app is for vendors only.');
        return;
      }
      router.replace('/(tabs)');
    } catch (e: any) {
      Alert.alert('Login Failed', e.message || 'Invalid credentials.');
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
          <Text style={styles.title}>Vendor Sign In</Text>
          <Text style={styles.subtitle}>Access your restaurant dashboard</Text>
        </View>
        <View style={styles.form}>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Email Address</Text>
            <TextInput
              style={styles.input}
              placeholder="restaurant@example.com"
              placeholderTextColor={Colors.textMuted}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />
          </View>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Password</Text>
            <TextInput
              style={styles.input}
              placeholder="Your password"
              placeholderTextColor={Colors.textMuted}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
            />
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
        <Text style={styles.note}>
          Don't have a vendor account? Contact EataLyft at support@eatalyft.cm to onboard your restaurant.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  scroll: { flexGrow: 1, paddingHorizontal: Spacing.lg, paddingTop: 60, paddingBottom: 40 },
  backBtn: { marginBottom: Spacing.xl },
  backText: { ...Fonts.medium, color: Colors.textSecondary, fontSize: 15 },
  header: { marginBottom: Spacing.xl * 1.5, gap: 6 },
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
  loginBtn: {
    backgroundColor: Colors.primary, borderRadius: BorderRadius.xl,
    paddingVertical: 18, alignItems: 'center', marginTop: 8,
  },
  btnDisabled: { opacity: 0.7 },
  loginBtnText: { ...Fonts.bold, color: Colors.white, fontSize: 16 },
  note: { ...Fonts.regular, fontSize: 12, color: Colors.textMuted, textAlign: 'center', marginTop: Spacing.xl, lineHeight: 18 },
});
