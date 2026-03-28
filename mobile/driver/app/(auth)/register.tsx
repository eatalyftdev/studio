import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, Alert, ActivityIndicator, ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';

const VEHICLE_TYPES = ['Motorcycle', 'Car', 'Van/SUV', 'Truck'];

export default function DriverRegisterScreen() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [vehicleType, setVehicleType] = useState('');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!vehicleType || !vehiclePlate.trim()) {
      Alert.alert('Missing info', 'Please select your vehicle type and enter your plate number.');
      return;
    }
    setLoading(true);
    try {
      Alert.alert(
        'Application Submitted',
        'Your driver application has been submitted. Our team will verify your documents within 24-48 hours. You will receive an email once approved.',
        [{ text: 'OK', onPress: () => router.replace('/(auth)/login') }]
      );
    } catch (e: any) {
      Alert.alert('Error', e.message);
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
          <Text style={styles.title}>Become a Driver</Text>
          <Text style={styles.subtitle}>Step {step} of 2</Text>
          <View style={styles.progressBar}>
            <View style={[styles.progressFill, { width: `${(step / 2) * 100}%` }]} />
          </View>
        </View>

        {step === 1 ? (
          <View style={styles.form}>
            {[
              { label: 'Full Name', value: name, onChange: setName, placeholder: 'John Doe', type: 'default' },
              { label: 'Email', value: email, onChange: setEmail, placeholder: 'driver@email.com', type: 'email-address' },
              { label: 'Phone', value: phone, onChange: setPhone, placeholder: '+237 6XX XXX XXX', type: 'phone-pad' },
              { label: 'Password', value: password, onChange: setPassword, placeholder: 'Min 6 characters', type: 'default', secure: true },
            ].map((f) => (
              <View key={f.label} style={styles.inputGroup}>
                <Text style={styles.label}>{f.label}</Text>
                <TextInput
                  style={styles.input}
                  placeholder={f.placeholder}
                  placeholderTextColor={Colors.textMuted}
                  value={f.value}
                  onChangeText={f.onChange}
                  keyboardType={f.type as any}
                  autoCapitalize={f.type === 'default' ? 'words' : 'none'}
                  secureTextEntry={(f as any).secure}
                />
              </View>
            ))}
            <TouchableOpacity
              style={[styles.nextBtn, (!name || !email || !phone || !password) && styles.btnDisabled]}
              onPress={() => {
                if (!name || !email || !phone || !password) { Alert.alert('Please fill all fields'); return; }
                setStep(2);
              }}
              disabled={!name || !email || !phone || !password}
            >
              <Text style={styles.nextBtnText}>Continue →</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.form}>
            <Text style={styles.sectionTitle}>Vehicle Information</Text>
            <Text style={styles.sectionDesc}>We need to verify your vehicle for safety purposes.</Text>

            <Text style={styles.label}>Vehicle Type</Text>
            <View style={styles.vehicleGrid}>
              {VEHICLE_TYPES.map((v) => (
                <TouchableOpacity
                  key={v}
                  style={[styles.vehicleChip, vehicleType === v && styles.vehicleChipActive]}
                  onPress={() => setVehicleType(v)}
                >
                  <Text style={styles.vehicleIcon}>
                    {v === 'Motorcycle' ? '🏍️' : v === 'Car' ? '🚗' : v === 'Van/SUV' ? '🚐' : '🚛'}
                  </Text>
                  <Text style={[styles.vehicleLabel, vehicleType === v && styles.vehicleLabelActive]}>{v}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>License Plate Number</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. LT-1234-A"
                placeholderTextColor={Colors.textMuted}
                value={vehiclePlate}
                onChangeText={setVehiclePlate}
                autoCapitalize="characters"
              />
            </View>

            <View style={styles.kycInfo}>
              <Text style={styles.kycTitle}>📋 Documents Required</Text>
              <Text style={styles.kycItem}>• Valid Driver's License</Text>
              <Text style={styles.kycItem}>• Vehicle Registration Card</Text>
              <Text style={styles.kycItem}>• National ID Card</Text>
              <Text style={styles.kycNote}>Our team will contact you to verify these documents.</Text>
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
  sectionDesc: { ...Fonts.regular, fontSize: 13, color: Colors.textSecondary },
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
  kycNote: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted, marginTop: 4 },
  nextBtn: {
    backgroundColor: Colors.primary, borderRadius: BorderRadius.xl,
    paddingVertical: 18, alignItems: 'center', marginTop: 8,
  },
  btnDisabled: { opacity: 0.6 },
  nextBtnText: { ...Fonts.bold, color: Colors.white, fontSize: 16 },
});
