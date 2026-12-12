import { requestBiometricCameraPermission } from '@components/ui/FintechPermissions';
import { useEffect, useState } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import * as LocalAuthentication from 'expo-local-authentication';
import * as Haptics from 'expo-haptics';
import { signOut } from 'firebase/auth';
import { auth } from '@shared/firebase';
import { useAuthStore } from '@shared/store';
import { Skeleton } from '@shared/components';
import { EataTokens } from '@theme/tokens';
import { TopToastBanner, type ToastNotice } from '@components/ui/TopToastBanner';

const PIN_STORAGE_KEY = 'eatalyft_safe_pin_v1';
const BIOMETRIC_ENABLED_KEY = 'eatalyft_biometric_enabled_v1';

export default function FintechProfileScreen() {
  const router = useRouter();
  const authState = useAuthStore() as any;
  const user = authState?.user;
  const profile = authState?.profile ?? user;
  const loading = Boolean(authState?.loading);
  const [hasPin, setHasPin] = useState(false);
  const [bioEnabled, setBioEnabled] = useState(false);
  const [bioSupported, setBioSupported] = useState(false);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  useEffect(() => {
    (async () => {
      const pin = await SecureStore.getItemAsync(PIN_STORAGE_KEY).catch(() => null);
      const bio = await SecureStore.getItemAsync(BIOMETRIC_ENABLED_KEY).catch(() => null);
      const hw = await LocalAuthentication.hasHardwareAsync().catch(() => false);
      const enrolled = await LocalAuthentication.isEnrolledAsync().catch(() => false);
      setHasPin(Boolean(pin));
      setBioEnabled(bio === 'true');
      setBioSupported(Boolean(hw && enrolled));
    })();
  }, []);

  const toggleBiometric = async (next: boolean) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (next) {
      if (!bioSupported) {
        setToast({
          id: String(Date.now()),
          title: 'Biometrics Unavailable',
          body: 'Enroll Face ID or Fingerprint in your device settings first.',
          tone: 'error',
        });
        return;
      }
      const camOk = await requestBiometricCameraPermission();
      if (!camOk) { setToast({ id: String(Date.now()), title: 'Camera Permission Needed', body: 'Allow camera access to activate Face / Biometric lock.', tone: 'error' }); return; }
      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: Platform.OS === 'ios' ? 'Confirm Face ID / Touch ID' : 'Confirm Fingerprint Lock',
      }).catch(() => ({ success: false }));
      if (!res.success) return;
      await SecureStore.setItemAsync(BIOMETRIC_ENABLED_KEY, 'true').catch(() => {});
      setBioEnabled(true);
      setToast({
        id: String(Date.now()),
        title: 'Biometric Lock Active',
        body: 'Your account will lock automatically when leaving the app.',
        tone: 'success',
      });
    } else {
      await SecureStore.deleteItemAsync(BIOMETRIC_ENABLED_KEY).catch(() => {});
      setBioEnabled(false);
      setToast({
        id: String(Date.now()),
        title: 'Biometric Lock Disabled',
        tone: 'info',
      });
    }
  };

  const handleSignOut = async () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    await signOut(auth).catch(() => {});
    router.replace('/(auth)');
  };

  const displayName = profile?.displayName || user?.displayName || 'EataLyft Explorer';
  const email = profile?.email || user?.email || 'No email linked';
  const memberId = (profile as any)?.memberId || 'EU001';
  const kycStatus = ((profile as any)?.kycStatus || 'unverified').toUpperCase();
  const initials = displayName
    .split(' ')
    .map((p: string) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <View style={styles.root}>
      <TopToastBanner notice={toast} onDismiss={() => setToast(null)} />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Fintech Identity Header Card */}
        <LinearGradient
          colors={['#2B0609', '#141416', '#0E0E10']}
          style={styles.heroCard}
        >
          {loading ? (
            <View style={{ gap: 12 }}>
              <Skeleton width={64} height={64} radius={32} />
              <Skeleton width={180} height={22} />
              <Skeleton width={130} height={16} />
            </View>
          ) : (
            <>
              <View style={styles.heroTop}>
                <LinearGradient
                  colors={[EataTokens.colors.primary, EataTokens.colors.primaryDark]}
                  style={styles.avatarCircle}
                >
                  <Text style={styles.avatarInitials}>{initials || 'EL'}</Text>
                </LinearGradient>

                <View style={styles.memberPill}>
                  <Text style={styles.memberPillText}>ID: {memberId}</Text>
                </View>
              </View>

              <Text style={styles.name}>{displayName}</Text>
              <Text style={styles.email}>{email}</Text>

              <View style={styles.badgeRow}>
                <TouchableOpacity
                  style={[
                    styles.kycBadge,
                    kycStatus === 'VERIFIED' ? styles.kycVerified : styles.kycPending,
                  ]}
                  onPress={() => router.push('/verification' as any)}
                >
                  <Ionicons
                    name={kycStatus === 'VERIFIED' ? 'shield-checkmark' : 'alert-circle'}
                    size={14}
                    color={kycStatus === 'VERIFIED' ? '#10B981' : '#FCA5A5'}
                  />
                  <Text style={styles.kycText}>KYC: {kycStatus}</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.quickPill}
                  onPress={() => router.push('/contacts' as any)}
                >
                  <Ionicons name="people-outline" size={14} color="#FFF" />
                  <Text style={styles.quickPillText}>Contacts</Text>
                </TouchableOpacity>
              </View>
            </>
          )}
        </LinearGradient>

        {/* Security & App Lock Section */}
        <Text style={styles.sectionLabel}>SECURITY & APP LOCK</Text>
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.row}
            onPress={() => router.push('/signup/pin' as any)}
          >
            <View style={styles.rowIcon}>
              <Ionicons name="keypad-outline" size={18} color={EataTokens.colors.primary} />
            </View>
            <View style={styles.rowCopy}>
              <Text style={styles.rowTitle}>4-Digit Safe PIN</Text>
              <Text style={styles.rowSub}>
                {hasPin ? 'Active • Protects wallet & app entry' : 'Set up a 4-digit Safe PIN'}
              </Text>
            </View>
            <View style={[styles.statusTag, hasPin && styles.statusTagActive]}>
              <Text style={styles.statusTagText}>{hasPin ? 'ON' : 'SET'}</Text>
            </View>
          </TouchableOpacity>

          <View style={styles.divider} />

          <View style={styles.row}>
            <View style={styles.rowIcon}>
              <Ionicons
                name={Platform.OS === 'ios' ? 'scan-outline' : 'finger-print-outline'}
                size={18}
                color={EataTokens.colors.primary}
              />
            </View>
            <View style={styles.rowCopy}>
              <Text style={styles.rowTitle}>
                {Platform.OS === 'ios' ? 'Face ID / Touch ID Lock' : 'Fingerprint App Lock'}
              </Text>
              <Text style={styles.rowSub}>
                Require biometric verification on app reopen
              </Text>
            </View>
            <Switch
              value={bioEnabled}
              onValueChange={toggleBiometric}
              trackColor={{ false: '#27272A', true: EataTokens.colors.primary }}
              thumbColor="#FFFFFF"
            />
          </View>
        </View>

        {/* Fintech & Account Actions */}
        <Text style={styles.sectionLabel}>ACCOUNT & FINTECH</Text>
        <View style={styles.card}>
          <TouchableOpacity style={styles.row} onPress={() => router.push('/activity' as any)}>
            <View style={styles.rowIcon}>
              <Ionicons name="receipt-outline" size={18} color="#FFFFFF" />
            </View>
            <View style={styles.rowCopy}>
              <Text style={styles.rowTitle}>Wallet Activity & Statements</Text>
              <Text style={styles.rowSub}>View transfers, eSIMs, bus & bill receipts</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={EataTokens.colors.textMuted} />
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity style={styles.row} onPress={() => router.push('/verification' as any)}>
            <View style={styles.rowIcon}>
              <Ionicons name="id-card-outline" size={18} color="#FFFFFF" />
            </View>
            <View style={styles.rowCopy}>
              <Text style={styles.rowTitle}>Identity Verification (KYC)</Text>
              <Text style={styles.rowSub}>Unlock higher international transfer limits</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={EataTokens.colors.textMuted} />
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity style={styles.row} onPress={() => router.push('/account/currency' as any)}>
            <View style={styles.rowIcon}>
              <Ionicons name="globe-outline" size={18} color="#FFFFFF" />
            </View>
            <View style={styles.rowCopy}>
              <Text style={styles.rowTitle}>Primary Display Currency</Text>
              <Text style={styles.rowSub}>XAF, USD, EUR, NGN</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={EataTokens.colors.textMuted} />
          </TouchableOpacity>
        </View>

        {/* Sign Out */}
        <TouchableOpacity style={styles.logoutBtn} onPress={handleSignOut} activeOpacity={0.85}>
          <Ionicons name="log-out-outline" size={18} color={EataTokens.colors.error} />
          <Text style={styles.logoutText}>Sign Out of EataLyft</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: EataTokens.colors.bg,
  },
  scroll: {
    paddingHorizontal: 20,
    paddingTop: 58,
    paddingBottom: 40,
    gap: 16,
  },
  heroCard: {
    borderRadius: EataTokens.radius.xl,
    borderWidth: 1,
    borderColor: EataTokens.colors.primaryBorder,
    padding: 20,
    gap: 8,
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  avatarCircle: {
    width: 62,
    height: 62,
    borderRadius: 31,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '900',
  },
  memberPill: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: EataTokens.radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  memberPillText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  name: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '900',
  },
  email: {
    color: EataTokens.colors.textSecondary,
    fontSize: 13,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  kycBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: EataTokens.radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
  },
  kycVerified: {
    backgroundColor: EataTokens.colors.successSoft,
    borderColor: 'rgba(16, 185, 129, 0.4)',
  },
  kycPending: {
    backgroundColor: EataTokens.colors.primarySoft,
    borderColor: EataTokens.colors.primaryBorder,
  },
  kycText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  quickPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: EataTokens.radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  quickPillText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  sectionLabel: {
    color: EataTokens.colors.textMuted,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.3,
    marginTop: 4,
  },
  card: {
    backgroundColor: EataTokens.colors.surface,
    borderRadius: EataTokens.radius.lg,
    borderWidth: 1,
    borderColor: EataTokens.colors.border,
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    gap: 12,
  },
  rowIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: EataTokens.colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowCopy: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  rowSub: {
    color: EataTokens.colors.textSecondary,
    fontSize: 12,
  },
  statusTag: {
    backgroundColor: EataTokens.colors.surfaceElevated,
    borderRadius: EataTokens.radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusTagActive: {
    backgroundColor: EataTokens.colors.primarySoft,
  },
  statusTagText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  divider: {
    height: 1,
    backgroundColor: EataTokens.colors.border,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: EataTokens.colors.errorSoft,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
    borderRadius: EataTokens.radius.pill,
    paddingVertical: 15,
    marginTop: 6,
  },
  logoutText: {
    color: '#FCA5A5',
    fontSize: 14,
    fontWeight: '800',
  },
});