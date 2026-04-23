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

const STORE_TYPES = ['Restaurant', 'Grocery', 'Pharmacy', 'Bakery', 'Other'];

export default function VendorRegister() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [storeName, setStoreName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [storeType, setStoreType] = useState('');
  const [address, setAddress] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (!storeType || !address.trim()) { Alert.alert('Missing info', 'Please choose a store type and address.'); return; }
    setLoading(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(cred.user, { displayName: ownerName });
      await setDoc(doc(db, 'users', cred.user.uid), {
        uid: cred.user.uid,
        displayName: ownerName,
        email: email.trim(),
        phoneNumber: phone,
        role: 'vendor',
        status: 'pending_approval',
        createdAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'vendors', cred.user.uid), {
        ownerId: cred.user.uid,
        storeName, storeType, address, phone,
        status: 'pending_approval',
        isOpen: false,
        createdAt: serverTimestamp(),
      });
      Alert.alert(
        'Application submitted',
        'Your vendor application is under review. You will receive an email within 24-48h once approved.',
        [{ text: 'OK', onPress: () => router.replace('/(auth)/login') }],
      );
    } catch (e: any) {
      Alert.alert('Registration failed', e.message);
    } finally { setLoading(false); }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <TouchableOpacity style={styles.backBtn} onPress={() => step > 1 ? setStep(s => s - 1) : router.back()}>
          <Text style={styles.backText}>← {step > 1 ? 'Back' : 'Home'}</Text>
        </TouchableOpacity>

        <View style={styles.header}>
          <Text style={styles.title}>Become a Vendor</Text>
          <Text style={styles.subtitle}>Step {step} of 2</Text>
          <View style={styles.progressBar}><View style={[styles.progressFill, { width: `${(step / 2) * 100}%` }]} /></View>
        </View>

        {step === 1 ? (
          <View style={styles.form}>
            {[
              { label: 'Owner full name', value: ownerName, onChange: setOwnerName, placeholder: 'Jane Doe' },
              { label: 'Email', value: email, onChange: setEmail, placeholder: 'vendor@email.com', type: 'email-address' as const },
              { label: 'Phone', value: phone, onChange: setPhone, placeholder: '+237 6XX XXX XXX', type: 'phone-pad' as const },
              { label: 'Password', value: password, onChange: setPassword, placeholder: 'Min 6 characters', secure: true },
            ].map(f => (
              <View key={f.label} style={styles.inputGroup}>
                <Text style={styles.label}>{f.label}</Text>
                <TextInput
                  style={styles.input}
                  placeholder={f.placeholder}
                  placeholderTextColor={Colors.textMuted}
                  value={f.value}
                  onChangeText={f.onChange}
                  keyboardType={(f as any).type || 'default'}
                  autoCapitalize={(f as any).type ? 'none' : 'words'}
                  secureTextEntry={(f as any).secure}
                />
              </View>
            ))}
            <TouchableOpacity
              style={[styles.nextBtn, (!ownerName || !email || !phone || !password) && styles.btnDisabled]}
              onPress={() => {
                if (!ownerName || !email || !phone || !password) { Alert.alert('Please fill all fields'); return; }
                setStep(2);
              }}
              disabled={!ownerName || !email || !phone || !password}
            >
              <Text style={styles.nextBtnText}>Continue →</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.form}>
            <Text style={styles.sectionTitle}>Store information</Text>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Store name</Text>
              <TextInput style={styles.input} value={storeName} onChangeText={setStoreName} placeholder="My Tasty Spot" placeholderTextColor={Colors.textMuted} />
            </View>

            <Text style={styles.label}>Store type</Text>
            <View style={styles.typeGrid}>
              {STORE_TYPES.map(t => (
                <TouchableOpacity
                  key={t}
                  style={[styles.typeChip, storeType === t && styles.typeChipActive]}
                  onPress={() => setStoreType(t)}
                >
                  <Text style={[styles.typeLabel, storeType === t && styles.typeLabelActive]}>{t}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Store address</Text>
              <TextInput style={styles.input} value={address} onChangeText={setAddress} placeholder="Street, neighbourhood, city" placeholderTextColor={Colors.textMuted} />
            </View>

            <View style={styles.kycInfo}>
              <Text style={styles.kycTitle}>📋 What happens next</Text>
              <Text style={styles.kycItem}>• Our team reviews your application within 24-48h</Text>
              <Text style={styles.kycItem}>• You will receive an email once approved</Text>
              <Text style={styles.kycItem}>• After approval, sign in and add your menu</Text>
            </View>

            <TouchableOpacity style={[styles.nextBtn, loading && styles.btnDisabled]} onPress={submit} disabled={loading}>
              {loading ? <ActivityIndicator color={Colors.white} /> : <Text style={styles.nextBtnText}>Submit application</Text>}
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  scroll: { flexGrow: 1, paddingHorizontal: Spacing.lg, paddingTop: 60, paddingBottom: 40 },
  backBtn: { marginBottom: Spacing.lg },
  backText: { ...Fonts.medium, color: Colors.textSecondary, fontSize: 15 },
  header: { marginBottom: Spacing.xl, gap: 6 },
  title: { ...Fonts.extrabold, fontSize: 32, color: Colors.white },
  subtitle: { ...Fonts.regular, fontSize: 14, color: Colors.textSecondary },
  progressBar: { height: 4, backgroundColor: Colors.border, borderRadius: 2, marginTop: 8 },
  progressFill: { height: 4, backgroundColor: Colors.primary, borderRadius: 2 },
  form: { gap: Spacing.md },
  inputGroup: { gap: 8 },
  label: { ...Fonts.semibold, fontSize: 13, color: Colors.textSecondary },
  input: {
    backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border,
    borderRadius: BorderRadius.md, paddingHorizontal: 16, paddingVertical: 14,
    color: Colors.white, fontSize: 15,
  },
  sectionTitle: { ...Fonts.bold, fontSize: 18, color: Colors.white, marginBottom: -4 },
  typeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  typeChip: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.full,
    paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1.5, borderColor: Colors.border,
  },
  typeChipActive: { borderColor: Colors.primary, backgroundColor: Colors.primary + '15' },
  typeLabel: { ...Fonts.semibold, fontSize: 13, color: Colors.textSecondary },
  typeLabelActive: { color: Colors.primary },
  kycInfo: { backgroundColor: Colors.surface, borderRadius: BorderRadius.md, padding: Spacing.md, gap: 6, borderWidth: 1, borderColor: Colors.info + '44' },
  kycTitle: { ...Fonts.bold, fontSize: 14, color: Colors.info },
  kycItem: { ...Fonts.regular, fontSize: 13, color: Colors.textSecondary },
  nextBtn: { backgroundColor: Colors.primary, borderRadius: BorderRadius.xl, paddingVertical: 18, alignItems: 'center', marginTop: 8 },
  btnDisabled: { opacity: 0.6 },
  nextBtnText: { ...Fonts.bold, color: Colors.white, fontSize: 16 },
});
