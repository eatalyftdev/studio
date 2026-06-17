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

const VEHICLE_TYPES = ['Motorcycle', 'Bicycle', 'On Foot', 'Car'];

export default function AgentRegisterScreen() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [vehicleType, setVehicleType] = useState('');
  const [zone, setZone] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!vehicleType) {
      Alert.alert('Missing info', 'Please select your transport type.');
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
        role: 'agent',
        status: 'pending_approval',
        createdAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'delivery_agents', cred.user.uid), {
        agentId: cred.user.uid,
        displayName: name.trim(),
        email: email.trim().toLowerCase(),
        phoneNumber: phone.trim(),
        vehicleType,
        zone: zone.trim(),
        status: 'pending_approval',
        isOnline: false,
        todayDeliveries: 0,
        todayEarnings: 0,
        createdAt: serverTimestamp(),
      });
      Alert.alert(
        'Application Submitted! 🎉',
        'Your courier application is under review. Our team will verify your details within 24-48 hours and send you an email once approved.',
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
          <Text style={styles.icon}>🛺</Text>
          <Text style={styles.title}>Become a Courier</Text>
          <Text style={styles.subtitle}>Step {step} of 2</Text>
          <View style={styles.progressBar}>
            <View style={[styles.progressFill, { width: `${(step / 2) * 100}%` }]} />
          </View>
        </View>

        {step === 1 ? (
          <View style={styles.form}>
            {[
              { label: 'Full Name', value: name, onChange: setName, placeholder: 'John Doe' },
              { label: 'Email', value: email, onChange: setEmail, placeholder: 'agent@email.com', type: 'email-address' as const },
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
              style={[styles.nextBtn, (!name || !email || !phone || !password) && styles.btnDisabled]}
              onPress={() => {
                if (!name || !email || !phone || !password) { Alert.alert('Please fill all fields'); return; }
                if (password.length < 6) { Alert.alert('Weak password', 'Password must be at least 6 characters.'); return; }
                setStep(2);
              }}
              disabled={!name || !email || !phone || !password}
            >
              <Text style={styles.nextBtnText}>Continue →</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.form}>
            <Text style={styles.sectionTitle}>Delivery Details</Text>

            <Text style={styles.label}>Transport type</Text>
            <View style={styles.vehicleGrid}>
              {VEHICLE_TYPES.map((v) => (
                <TouchableOpacity
                  key={v}
                  style={[styles.vehicleChip, vehicleType === v && styles.vehicleChipActive]}
                  onPress={() => setVehicleType(v)}
                >
                  <Text style={styles.vehicleIcon}>
                    {v === 'Motorcycle' ? '🏍️' : v === 'Bicycle' ? '🚲' : v === 'On Foot' ? '🚶' : '🚗'}
                  </Text>
                  <Text style={[styles.vehicleLabel, vehicleType === v && styles.vehicleLabelActive]}>{v}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Operating zone / neighbourhood</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Bonamoussadi, Douala"
                placeholderTextColor={Colors.textMuted}
                value={zone}
                onChangeText={setZone}
              />
            </View>

            <View style={styles.kycInfo}>
              <Text style={styles.kycTitle}>📋 What happens next</Text>
              <Text style={styles.kycItem}>• Our team reviews your application within 24-48h</Text>
              <Text style={styles.kycItem}>• You'll receive an email once approved</Text>
              <Text style={styles.kycItem}>• After approval, sign in and start accepting deliveries</Text>
            </View>

            <TouchableOpacity
              style={[styles.nextBtn, loading && styles.btnDisabled]}
              onPress={handleSubmit}
              disabled={loading}
            >
              {loading ? <ActivityIndicator color={Colors.white} /> : <Text style={styles.nextBtnText}>Submit Application</Text>}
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
  icon: { fontSize: 48, marginBottom: 4 },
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
  vehicleGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  vehicleChip: {
    width: '47%', backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    padding: Spacing.md, alignItems: 'center', gap: 6, borderWidth: 1.5, borderColor: Colors.border,
  },
  vehicleChipActive: { borderColor: Colors.primary, backgroundColor: Colors.primary + '15' },
  vehicleIcon: { fontSize: 28 },
  vehicleLabel: { ...Fonts.semibold, fontSize: 13, color: Colors.textSecondary },
  vehicleLabelActive: { color: Colors.primary },
  kycInfo: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.md,
    padding: Spacing.md, gap: 6, borderWidth: 1, borderColor: Colors.info + '44',
  },
  kycTitle: { ...Fonts.bold, fontSize: 14, color: Colors.info },
  kycItem: { ...Fonts.regular, fontSize: 13, color: Colors.textSecondary },
  nextBtn: { backgroundColor: Colors.primary, borderRadius: BorderRadius.xl, paddingVertical: 18, alignItems: 'center', marginTop: 8 },
  btnDisabled: { opacity: 0.6 },
  nextBtnText: { ...Fonts.bold, color: Colors.white, fontSize: 16 },
});
