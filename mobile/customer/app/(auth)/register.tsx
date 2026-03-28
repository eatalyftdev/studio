import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, Alert, ActivityIndicator, ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../../../shared/firebase';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';

export default function RegisterScreen() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleRegister = async () => {
    if (!name.trim() || !email.trim() || !phone.trim() || !password) {
      Alert.alert('Missing fields', 'Please fill in all fields.');
      return;
    }
    if (password.length < 6) {
      Alert.alert('Weak password', 'Password must be at least 6 characters.');
      return;
    }
    setLoading(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
      await updateProfile(cred.user, { displayName: name.trim() });
      await setDoc(doc(db, 'users', cred.user.uid), {
        uid: cred.user.uid,
        displayName: name.trim(),
        email: email.trim().toLowerCase(),
        phoneNumber: phone.trim(),
        role: 'user',
        createdAt: serverTimestamp(),
        isActive: true,
      });
      await setDoc(doc(db, 'wallets', cred.user.uid), {
        userId: cred.user.uid,
        balance: 0,
        currency: 'XAF',
        updatedAt: serverTimestamp(),
      });
      router.replace('/(tabs)');
    } catch (e: any) {
      const msg = e.code === 'auth/email-already-in-use'
        ? 'An account with this email already exists.'
        : e.message || 'Registration failed. Please try again.';
      Alert.alert('Registration Failed', msg);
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
          <Text style={styles.title}>Create account</Text>
          <Text style={styles.subtitle}>Join millions using EataLyft</Text>
        </View>

        <View style={styles.form}>
          {[
            { label: 'Full Name', value: name, onChange: setName, placeholder: 'John Doe', type: 'default' },
            { label: 'Email Address', value: email, onChange: setEmail, placeholder: 'you@example.com', type: 'email-address' },
            { label: 'Phone Number', value: phone, onChange: setPhone, placeholder: '+237 6XX XXX XXX', type: 'phone-pad' },
          ].map((field) => (
            <View key={field.label} style={styles.inputGroup}>
              <Text style={styles.label}>{field.label}</Text>
              <TextInput
                style={styles.input}
                placeholder={field.placeholder}
                placeholderTextColor={Colors.textMuted}
                value={field.value}
                onChangeText={field.onChange}
                keyboardType={field.type as any}
                autoCapitalize={field.type === 'default' ? 'words' : 'none'}
              />
            </View>
          ))}

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Password</Text>
            <TextInput
              style={styles.input}
              placeholder="Min 6 characters"
              placeholderTextColor={Colors.textMuted}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
            />
          </View>

          <TouchableOpacity
            style={[styles.registerBtn, loading && styles.btnDisabled]}
            onPress={handleRegister}
            disabled={loading}
            activeOpacity={0.85}
          >
            {loading
              ? <ActivityIndicator color={Colors.white} />
              : <Text style={styles.registerBtnText}>Create Account</Text>
            }
          </TouchableOpacity>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>Already have an account? </Text>
          <TouchableOpacity onPress={() => router.push('/(auth)/login')}>
            <Text style={styles.footerLink}>Sign In</Text>
          </TouchableOpacity>
        </View>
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
  registerBtn: {
    backgroundColor: Colors.primary, borderRadius: BorderRadius.xl,
    paddingVertical: 18, alignItems: 'center', marginTop: 8,
    shadowColor: Colors.primary, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4, shadowRadius: 12, elevation: 6,
  },
  btnDisabled: { opacity: 0.7 },
  registerBtnText: { ...Fonts.bold, color: Colors.white, fontSize: 16 },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: Spacing.xl },
  footerText: { ...Fonts.regular, color: Colors.textSecondary, fontSize: 14 },
  footerLink: { ...Fonts.bold, color: Colors.primary, fontSize: 14 },
});
