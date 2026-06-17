import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, Alert, ActivityIndicator, ScrollView,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../../../shared/firebase';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';

const VENDOR_TYPES = ['Restaurant', 'Bakery', 'Fast Food', 'Café', 'Other'];
const SHOP_TYPES   = ['Grocery', 'Pharmacy', 'Electronics', 'Clothing', 'Other'];

export default function VendorRegister() {
  const router = useRouter();
  const params = useLocalSearchParams<{ role?: string }>();
  const roleHint = params.role === 'shop' ? 'shop' : 'vendor';
  const isShop = roleHint === 'shop';

  const [step, setStep] = useState(1);
  const [storeName, setStoreName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [storeType, setStoreType] = useState('');
  const [address, setAddress] = useState('');
  const [loading, setLoading] = useState(false);

  const types = isShop ? SHOP_TYPES : VENDOR_TYPES;
  const title = isShop ? 'Register your Shop' : 'Become a Vendor';
  const collection = isShop ? 'shops' : 'vendors';
  const role = isShop ? 'shop' : 'vendor';

  const submit = async () => {
    if (!storeType || !storeName.trim() || !address.trim()) {
      Alert.alert('Missing info', 'Please fill in all store details.');
      return;
    }
    setLoading(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
      await updateProfile(cred.user, { displayName: ownerName.trim() });
      await setDoc(doc(db, 'users', cred.user.uid), {
        uid: cred.user.uid,
        displayName: ownerName.trim(),
        email: email.trim().toLowerCase(),
        phoneNumber: phone.trim(),
        role,
        status: 'pending_approval',
        createdAt: serverTimestamp(),
      });
      await setDoc(doc(db, collection, cred.user.uid), {
        ownerId: cred.user.uid,
        storeName: storeName.trim(),
        storeType,
        address: address.trim(),
        phone: phone.trim(),
        status: 'pending_approval',
        isOpen: false,
        createdAt: serverTimestamp(),
      });
      Alert.alert(
        'Application Submitted! 🎉',
        isShop
          ? 'Your shop application is under review. You will receive an email within 24-48h once approved.'
          : 'Your vendor application is under review. You will receive an email within 24-48h once approved.',
        [{ text: 'OK', onPress: () => router.replace('/(auth)/login') }],
      );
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
        <TouchableOpacity style={styles.backBtn} onPress={() => step > 1 ? setStep(s => s - 1) : router.back()}>
          <Text style={styles.backText}>← {step > 1 ? 'Back' : 'Home'}</Text>
        </TouchableOpacity>

        <View style={styles.header}>
          <Text style={styles.roleIcon}>{isShop ? '🛒' : '🍔'}</Text>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>Step {step} of 2</Text>
          <View style={styles.progressBar}>
            <View style={[styles.progressFill, { width: `${(step / 2) * 100}%` }]} />
          </View>
        </View>

        {step === 1 ? (
          <View style={styles.form}>
            {[
              { label: 'Owner full name', value: ownerName, onChange: setOwnerName, placeholder: 'Jane Doe' },
              { label: 'Email', value: email, onChange: setEmail, placeholder: `${roleHint}@email.com`, type: 'email-address' as const },
              { label: 'Phone', value: phone, onChange: setPhone, placeholder: '+237 6XX XXX XXX', type: 'phone-pad' as const },
              { label: 'Password', value: password, onChange: setPassword, placeholder: 'Min 6 characters', secure: true },
            ].map((f) => (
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
                if (password.length < 6) { Alert.alert('Weak password', 'Password must be at least 6 characters.'); return; }
                setStep(2);
              }}
              disabled={!ownerName || !email || !phone || !password}
            >
              <Text style={styles.nextBtnText}>Continue →</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.form}>
            <Text style={styles.sectionTitle}>{isShop ? 'Shop' : 'Store'} information</Text>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>{isShop ? 'Shop' : 'Store'} name</Text>
              <TextInput
                style={styles.input}
                value={storeName}
                onChangeText={setStoreName}
                placeholder={isShop ? 'My Corner Store' : 'My Tasty Spot'}
                placeholderTextColor={Colors.textMuted}
              />
            </View>

            <Text style={styles.label}>{isShop ? 'Shop' : 'Store'} type</Text>
            <View style={styles.typeGrid}>
              {types.map((t) => (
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
              <Text style={styles.label}>Address</Text>
              <TextInput
                style={styles.input}
                value={address}
                onChangeText={setAddress}
                placeholder="Street, neighbourhood, city"
                placeholderTextColor={Colors.textMuted}
              />
            </View>

            <View style={styles.kycInfo}>
              <Text style={styles.kycTitle}>📋 What happens next</Text>
              <Text style={styles.kycItem}>• Our team reviews your application within 24-48h</Text>
              <Text style={styles.kycItem}>• You will receive an email once approved</Text>
              <Text style={styles.kycItem}>• After approval, sign in and set up your {isShop ? 'products' : 'menu'}</Text>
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
  header: { marginBottom: Spacing.xl, gap: 6, alignItems: 'center' },
  roleIcon: { fontSize: 44, marginBottom: 4 },
  title: { ...Fonts.extrabold, fontSize: 30, color: Colors.white },
  subtitle: { ...Fonts.regular, fontSize: 14, color: Colors.textSecondary },
  progressBar: { height: 4, backgroundColor: Colors.border, borderRadius: 2, marginTop: 8, width: '100%' },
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
