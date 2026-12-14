/**
 * EataLyft Customer App — Identity Verification Screen
 * Based on Verifications.png from Fintech App UI Kit (Community)
 * Multi-step KYC flow: Personal Info → Document Upload → Selfie → Review
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  Animated,
  Easing,
  Platform,
  Alert,
  Image,
  Keyboard,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { EataTokens } from '@theme/tokens';
import { HapticButton } from '@shared/components/HapticButton';
import { Skeleton } from '@shared/components/Skeleton';
import { Card } from '@components/stitch';
import { api, ApiError } from '@shared/api';
import * as ExpoLinking from 'expo-linking';
import { FintechInput, ErrorBanner, triggerErrorFeedback, triggerTapFeedback } from '@components/ui/FintechFeedback';

type VerificationStep = 'personal' | 'document' | 'selfie' | 'review' | 'complete';

const STEPS: { id: VerificationStep; title: string; subtitle: string; icon: string }[] = [
  { id: 'personal', title: 'Personal Info', subtitle: 'Enter your details', icon: '👤' },
  { id: 'document', title: 'ID Document', subtitle: 'Upload government ID', icon: '📄' },
  { id: 'selfie', title: 'Selfie', subtitle: 'Take a live photo', icon: '📸' },
  { id: 'review', title: 'Review', subtitle: 'Confirm & submit', icon: '✅' },
  { id: 'complete', title: 'Complete', subtitle: 'Verification submitted', icon: '🎉' },
];

const DOCUMENT_TYPES = ['national_id', 'passport', 'drivers_license'] as const;

type DiditStatus = 'Approved' | 'Declined' | 'In Review';

interface DiditSessionResponse {
  sessionId: string;
  url: string;
  status: DiditStatus;
  uid: string;
  createdAt: number;
}

interface DiditStatusResponse {
  sessionId: string;
  status: DiditStatus;
  uid?: string;
  createdAt?: number;
}

function mapDiditStatus(status: DiditStatus): 'VERIFIED' | 'REJECTED' | 'IN_REVIEW' {
  switch (status) {
    case 'Approved':
      return 'VERIFIED';
    case 'Declined':
      return 'REJECTED';
    case 'In Review':
      return 'IN_REVIEW';
  }
}

function openBrowser(url: string): Promise<{ type: string }> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports, global-require
    const WB = require('expo-web-browser') as {
      openBrowserAsync: (u: string) => Promise<{ type: string }>;
    };
    if (WB?.openBrowserAsync) return WB.openBrowserAsync(url);
  } catch {
    // module missing — system browser fallback
  }
  return ExpoLinking.openURL(url).then(() => ({ type: 'opened' }));
}

export default function VerificationScreen() {
  const router = useRouter();
  const [currentStep, setCurrentStep] = useState<VerificationStep>('personal');
  const [stepIndex, setStepIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [personalData, setPersonalData] = useState({
    firstName: '',
    lastName: '',
    dateOfBirth: '',
    nationality: 'Cameroon',
    address: '',
    city: '',
    idType: 'national_id' as const,
    idNumber: '',
  });
  const [documentFront, setDocumentFront] = useState<string | null>(null);
  const [documentBack, setDocumentBack] = useState<string | null>(null);
  const [selfie, setSelfie] = useState<string | null>(null);
  const [reviewConfirmed, setReviewConfirmed] = useState(false);
  const [diditSessionId, setDiditSessionId] = useState<string | null>(null);
  const [diditStatus, setDiditStatus] = useState<'VERIFIED' | 'REJECTED' | 'IN_REVIEW' | null>(null);
  const [diditLoading, setDiditLoading] = useState(false);
  const [diditWorking, setDiditWorking] = useState(false);
  const diditPolling = useRef(false);

  const progressAnim = useRef(new Animated.Value(0)).current;
  const stepAnim = useRef(new Animated.Value(0)).current;

  const updateProgress = useCallback((index: number) => {
    Animated.timing(progressAnim, {
      toValue: (index + 1) / (STEPS.length - 1),
      duration: 400,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, []);

  useEffect(() => {
    updateProgress(stepIndex);
    stepAnim.setValue(0);
    Animated.timing(stepAnim, {
      toValue: 1,
      duration: 300,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [stepIndex, updateProgress]);

  const goToStep = (index: number) => {
    if (index < 0 || index >= STEPS.length - 1) return;
    triggerTapFeedback();
    if (index > stepIndex) {
      // Validate current step before moving forward
      if (!validateCurrentStep()) {
        triggerErrorFeedback();
        return;
      }
    }
    setStepIndex(index);
  };

  const nextStep = () => goToStep(stepIndex + 1);
  const prevStep = () => goToStep(stepIndex - 1);

  const validateCurrentStep = (): boolean => {
    const step = STEPS[stepIndex].id;
    const newErrors: Record<string, string> = {};

    if (step === 'personal') {
      if (!personalData.firstName.trim()) newErrors.firstName = 'First name is required';
      if (!personalData.lastName.trim()) newErrors.lastName = 'Last name is required';
      if (!personalData.dateOfBirth) newErrors.dateOfBirth = 'Date of birth is required';
      if (!personalData.address.trim()) newErrors.address = 'Address is required';
      if (!personalData.city.trim()) newErrors.city = 'City is required';
      if (!personalData.idNumber.trim()) newErrors.idNumber = 'ID number is required';
    } else if (step === 'document') {
      if (!documentFront) newErrors.documentFront = 'Front of ID is required';
      if (!documentBack) newErrors.documentBack = 'Back of ID is required';
    } else if (step === 'selfie') {
      if (!selfie) newErrors.selfie = 'Selfie is required';
    } else if (step === 'review') {
      if (!reviewConfirmed) newErrors.review = 'Please confirm the information is correct';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validateCurrentStep()) {
      triggerErrorFeedback();
      return;
    }
    triggerTapFeedback();
    setSubmitting(true);

    const step = STEPS[stepIndex].id;
    if (step === 'review') {
      // Hand off to Didit sandbox KYC; the Didit portal completes identity proofing.
      setSubmitting(false);
      await launchDidit(false);
      return;
    }

    try {
      setStepIndex(stepIndex + 1);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e: any) {
      triggerErrorFeedback();
      Alert.alert('Submission Failed', e.message || 'Please try again');
    } finally {
      setSubmitting(false);
    }
  };

  const loadDidit = useCallback(async () => {
    if (!diditSessionId) {
      setDiditLoading(false);
      return;
    }
    try {
      const res = await api.get<DiditStatusResponse>(`/api/kyc/didit/status?sessionId=${encodeURIComponent(diditSessionId)}`);
      setDiditStatus(mapDiditStatus(res.status));
    } catch {
      // offline — keep last status
    } finally {
      setDiditLoading(false);
    }
  }, [diditSessionId]);

  useEffect(() => {
    loadDidit().catch(() => setDiditLoading(false));
  }, [loadDidit]);

  // Deep-link return: eatalyft://kyc/return → poll server truth to terminal.
  useEffect(() => {
    const sub = ExpoLinking.addEventListener('url', ({ url }) => {
      if (!url.startsWith('eatalyft://kyc/return') || diditPolling.current) return;
      diditPolling.current = true;
      setDiditLoading(true);
      loadDidit()
        .catch(() => {})
        .finally(() => {
          diditPolling.current = false;
          setDiditLoading(false);
        });
    });
    return () => sub.remove();
  }, [loadDidit]);

  const launchDidit = async (retry: boolean) => {
    setDiditWorking(true);
    try {
      const body: { kind?: string } = {};
      const res = await api.post<DiditSessionResponse>('/api/kyc/didit/session', body);
      setDiditSessionId(res.sessionId);
      if (!res.url) throw new Error('No verification URL returned.');
      await openBrowser(res.url);
      await loadDidit();
    } catch (e: unknown) {
      triggerErrorFeedback();
      Alert.alert('Error', e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Could not start verification.');
    } finally {
      setDiditWorking(false);
    }
  };

  const pickDocument = async (side: 'front' | 'back') => {
    triggerTapFeedback();
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['image/jpeg', 'image/png', 'application/pdf'],
        copyToCacheDirectory: true,
      });
      if (!result.canceled && result.assets[0]) {
        if (side === 'front') setDocumentFront(result.assets[0].uri);
        else setDocumentBack(result.assets[0].uri);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
    } catch (e) {
      Alert.alert('Error', 'Failed to pick document');
    }
  };

  const takeSelfie = async () => {
    triggerTapFeedback();
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Required', 'Camera access is required for selfie verification');
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        setSelfie(result.assets[0].uri);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      }
    } catch (e) {
      Alert.alert('Error', 'Failed to take selfie');
    }
  };

  const renderStepIndicator = () => (
    <View style={styles.stepIndicator}>
      {STEPS.map((step, i) => (
        <View key={step.id} style={styles.stepItem}>
          <Animated.View
            style={[
              styles.stepCircle,
              i <= stepIndex && styles.stepCircleActive,
              i === stepIndex && styles.stepCircleCurrent,
            ]}
          >
            {i < stepIndex ? (
              <Text style={styles.stepCheck}>✓</Text>
            ) : (
              <Text style={styles.stepNumber}>{i + 1}</Text>
            )}
          </Animated.View>
          {i < STEPS.length - 1 && (
            <Animated.View
              style={[
                styles.stepLine,
                i < stepIndex && styles.stepLineActive,
              ]}
            />
          )}
        </View>
      ))}
    </View>
  );

  const renderProgressBar = () => (
    <View style={styles.progressBar}>
      <Animated.View
        style={[
          styles.progressFill,
          { width: progressAnim },
        ]}
      />
    </View>
  );

  const renderPersonalStep = () => (
    <ScrollView style={styles.stepContent} showsVerticalScrollIndicator={false}>
      <ErrorBanner message={errors.general} />

      <View style={styles.fieldGroup}>
        <Text style={styles.sectionLabel}>PERSONAL INFORMATION</Text>

        <View style={styles.row}>
          <FintechInput
            label="First Name"
            value={personalData.firstName}
            onChangeText={(val: string) => setPersonalData(prev => ({ ...prev, firstName: val }))}
            hasError={!!errors.firstName}
            errorMessage={errors.firstName}
            placeholder="John"
            autoCapitalize="words"
          />
          <FintechInput
            label="Last Name"
            value={personalData.lastName}
            onChangeText={(val: string) => setPersonalData(prev => ({ ...prev, lastName: val }))}
            hasError={!!errors.lastName}
            errorMessage={errors.lastName}
            placeholder="Doe"
            autoCapitalize="words"
          />
        </View>

        <FintechInput
          label="Date of Birth"
          value={personalData.dateOfBirth}
          onChangeText={(val: string) => setPersonalData(prev => ({ ...prev, dateOfBirth: val }))}
          hasError={!!errors.dateOfBirth}
          errorMessage={errors.dateOfBirth}
          placeholder="DD/MM/YYYY"
          keyboardType="numeric"
          maxLength={10}
        />

        <FintechInput
          label="Nationality"
          value={personalData.nationality}
          onChangeText={(val: string) => setPersonalData(prev => ({ ...prev, nationality: val }))}
          placeholder="Cameroon"
          autoCapitalize="words"
        />

        <FintechInput
          label="Address"
          value={personalData.address}
          onChangeText={(val: string) => setPersonalData(prev => ({ ...prev, address: val }))}
          hasError={!!errors.address}
          errorMessage={errors.address}
          placeholder="Street, Quarter"
          autoCapitalize="words"
        />

        <FintechInput
          label="City"
          value={personalData.city}
          onChangeText={(val: string) => setPersonalData(prev => ({ ...prev, city: val }))}
          hasError={!!errors.city}
          errorMessage={errors.city}
          placeholder="Douala"
          autoCapitalize="words"
        />

        <View style={styles.fieldGroup}>
          <Text style={styles.sectionLabel}>ID DOCUMENT</Text>
          <FintechInput
            label="ID Type"
            value={personalData.idType}
            onChangeText={(val: string) => setPersonalData(prev => ({ ...prev, idType: val as any }))}
            placeholder="Select document type"
            rightElement={
              <TouchableOpacity style={styles.dropdownBtn}>
                <Text style={{ fontSize: 16 }}>▼</Text>
              </TouchableOpacity>
            }
          />
          <FintechInput
            label="ID Number"
            value={personalData.idNumber}
            onChangeText={(val: string) => setPersonalData(prev => ({ ...prev, idNumber: val }))}
            hasError={!!errors.idNumber}
            errorMessage={errors.idNumber}
            placeholder="Enter ID number"
            autoCapitalize="characters"
          />
        </View>
      </View>
    </ScrollView>
  );

  const renderDocumentStep = () => (
    <ScrollView style={styles.stepContent} showsVerticalScrollIndicator={false}>
      <ErrorBanner message={errors.general} />

      <View style={styles.fieldGroup}>
        <Text style={styles.sectionLabel}>ID DOCUMENT UPLOAD</Text>
        <Text style={styles.helpText}>
          Upload clear photos of both sides of your {personalData.idType.replace('_', ' ')}.
          Make sure all text is readable.
        </Text>

        <View style={styles.documentUploads}>
          <TouchableOpacity
            style={[
              styles.documentSlot,
              documentFront && styles.documentSlotFilled,
            ]}
            onPress={() => pickDocument('front')}
          >
            {documentFront ? (
              <>
                <Image source={{ uri: documentFront }} style={styles.documentImage} />
                <View style={styles.documentOverlay}>
                  <Text style={styles.documentOverlayText}>Front ✓</Text>
                </View>
              </>
            ) : (
              <>
                <Text style={styles.documentIcon}>📄</Text>
                <Text style={styles.documentText}>Front of ID</Text>
                <Text style={styles.documentSubText}>Tap to upload</Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.documentSlot,
              documentBack && styles.documentSlotFilled,
            ]}
            onPress={() => pickDocument('back')}
          >
            {documentBack ? (
              <>
                <Image source={{ uri: documentBack }} style={styles.documentImage} />
                <View style={styles.documentOverlay}>
                  <Text style={styles.documentOverlayText}>Back ✓</Text>
                </View>
              </>
            ) : (
              <>
                <Text style={styles.documentIcon}>📄</Text>
                <Text style={styles.documentText}>Back of ID</Text>
                <Text style={styles.documentSubText}>Tap to upload</Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        {errors.documentFront && <ErrorBanner message={errors.documentFront} />}
        {errors.documentBack && <ErrorBanner message={errors.documentBack} />}
      </View>
    </ScrollView>
  );

  const renderSelfieStep = () => (
    <ScrollView style={styles.stepContent} showsVerticalScrollIndicator={false}>
      <ErrorBanner message={errors.general} />

      <View style={styles.fieldGroup}>
        <Text style={styles.sectionLabel}>LIVE SELFIE</Text>
        <Text style={styles.helpText}>
          Take a clear selfie in good lighting. Remove glasses and hats.
          Make sure your face is fully visible.
        </Text>

        <TouchableOpacity
          style={[
            styles.selfieSlot,
            selfie && styles.selfieSlotFilled,
          ]}
          onPress={takeSelfie}
        >
          {selfie ? (
            <>
              <Image source={{ uri: selfie }} style={styles.selfieImage} />
              <View style={styles.documentOverlay}>
                <Text style={styles.documentOverlayText}>Retake</Text>
              </View>
            </>
          ) : (
            <>
              <Text style={styles.documentIcon}>📸</Text>
              <Text style={styles.documentText}>Take Selfie</Text>
              <Text style={styles.documentSubText}>Center your face in the frame</Text>
            </>
          )}
        </TouchableOpacity>

        {errors.selfie && <ErrorBanner message={errors.selfie} />}

        <View style={styles.guidelines}>
          <Text style={styles.guidelineTitle}>Guidelines:</Text>
          {[
            'Face the camera directly',
            'Ensure good, even lighting',
            'Remove glasses and hats',
            'Keep a neutral expression',
            'Plain background preferred',
          ].map((g, i) => (
            <Text key={i} style={styles.guidelineItem}>✓ {g}</Text>
          ))}
        </View>
      </View>
    </ScrollView>
  );

  const renderReviewStep = () => (
    <ScrollView style={styles.stepContent} showsVerticalScrollIndicator={false}>
      <ErrorBanner message={errors.general} />

      <View style={styles.fieldGroup}>
        <Text style={styles.sectionLabel}>REVIEW YOUR INFORMATION</Text>

        <View style={styles.reviewSection}>
          <Text style={styles.reviewSectionTitle}>Personal Details</Text>
          <View style={styles.reviewRow}>
            <Text style={styles.reviewLabel}>Full Name</Text>
            <Text style={styles.reviewValue}>{personalData.firstName} {personalData.lastName}</Text>
          </View>
          <View style={styles.reviewRow}>
            <Text style={styles.reviewLabel}>Date of Birth</Text>
            <Text style={styles.reviewValue}>{personalData.dateOfBirth}</Text>
          </View>
          <View style={styles.reviewRow}>
            <Text style={styles.reviewLabel}>Nationality</Text>
            <Text style={styles.reviewValue}>{personalData.nationality}</Text>
          </View>
          <View style={styles.reviewRow}>
            <Text style={styles.reviewLabel}>Address</Text>
            <Text style={styles.reviewValue}>{personalData.address}, {personalData.city}</Text>
          </View>
          <View style={styles.reviewRow}>
            <Text style={styles.reviewLabel}>ID Type</Text>
            <Text style={styles.reviewValue}>{personalData.idType.replace('_', ' ')}</Text>
          </View>
          <View style={styles.reviewRow}>
            <Text style={styles.reviewLabel}>ID Number</Text>
            <Text style={styles.reviewValue}>{personalData.idNumber}</Text>
          </View>
        </View>

        <View style={styles.reviewSection}>
          <Text style={styles.reviewSectionTitle}>Documents</Text>
          <View style={styles.reviewRow}>
            <Text style={styles.reviewLabel}>ID Front</Text>
            <Text style={styles.reviewValue}>{documentFront ? '✓ Uploaded' : '✗ Missing'}</Text>
          </View>
          <View style={styles.reviewRow}>
            <Text style={styles.reviewLabel}>ID Back</Text>
            <Text style={styles.reviewValue}>{documentBack ? '✓ Uploaded' : '✗ Missing'}</Text>
          </View>
          <View style={styles.reviewRow}>
            <Text style={styles.reviewLabel}>Selfie</Text>
            <Text style={styles.reviewValue}>{selfie ? '✓ Uploaded' : '✗ Missing'}</Text>
          </View>
        </View>

        <TouchableOpacity
          style={[
            styles.checkbox,
            reviewConfirmed && styles.checkboxChecked,
          ]}
          onPress={() => { triggerTapFeedback(); setReviewConfirmed(!reviewConfirmed); }}
        >
          <View style={styles.checkboxBox}>
            {reviewConfirmed && <Text style={styles.checkboxCheck}>✓</Text>}
          </View>
          <Text style={styles.checkboxLabel}>
            I confirm all information is accurate and authorize EataLyft to verify my identity
          </Text>
        </TouchableOpacity>

        {errors.review && <ErrorBanner message={errors.review} />}
      </View>
    </ScrollView>
  );

  const renderCompleteStep = () => (
    <View style={[styles.stepContent, styles.completeContent]}>
      <Animated.View
        style={[
          styles.completeIcon,
          { transform: [{ scale: stepAnim }] },
        ]}
      >
        <Text style={{ fontSize: 64 }}>✓</Text>
      </Animated.View>
      <Text style={styles.completeTitle}>Verification Submitted!</Text>
      <Text style={styles.completeSubtitle}>
        Your documents are under review. You'll receive a notification once verified.
        This typically takes 24-48 hours.
      </Text>

      <View style={styles.completeDetails}>
        <View style={styles.detailItem}>
          <Text style={styles.detailLabel}>Reference ID</Text>
          <Text style={styles.detailValue}>KYC-{Date.now().toString().slice(-8)}</Text>
        </View>
        <View style={styles.detailItem}>
          <Text style={styles.detailLabel}>Submitted</Text>
          <Text style={styles.detailValue}>{new Date().toLocaleDateString()}</Text>
        </View>
        <View style={styles.detailItem}>
          <Text style={styles.detailLabel}>Status</Text>
          <Text style={[styles.detailValue, { color: EataTokens.colors.warning }]}>Under Review</Text>
        </View>
      </View>

      <HapticButton
        haptic="heavy"
        style={styles.doneBtn}
        onPress={() => router.replace('/(tabs)' as never)}
      >
        <Text style={styles.doneBtnText}>Done</Text>
      </HapticButton>
    </View>
  );

  const renderStep = () => {
    switch (currentStep) {
      case 'personal': return renderPersonalStep();
      case 'document': return renderDocumentStep();
      case 'selfie': return renderSelfieStep();
      case 'review': return renderReviewStep();
      case 'complete': return renderCompleteStep();
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      {diditStatus === 'VERIFIED' ? (
        <Card variant="default" style={styles.verifiedCard}>
          <View style={styles.verifiedIcon}>✔</View>
          <Text style={styles.verifiedTitle}>Account Verified</Text>
          <Text style={styles.verifiedSub}>
            Your identity has been verified. You can now withdraw earnings and access all features.
          </Text>
          <HapticButton
            haptic="heavy"
            style={styles.verifiedCta}
            onPress={() => router.replace('/(tabs)' as never)}
            accessibilityRole="button"
            accessibilityLabel="Back to dashboard"
          >
            <Text style={styles.verifiedCtaText}>Back to dashboard</Text>
          </HapticButton>
        </Card>
      ) : (
        <>
          {/* ── Header ── */}
          <View style={styles.header}>
            <LinearGradient
              colors={[EataTokens.colors.primary, EataTokens.colors.primaryDark]}
              style={styles.headerGradient}
            >
              <View style={styles.headerContent}>
                <TouchableOpacity onPress={stepIndex > 0 ? prevStep : () => router.back()} style={styles.backBtn}>
                  <Text style={{ fontSize: 20 }}>←</Text>
                </TouchableOpacity>
                <View style={styles.headerCenter}>
                  <Text style={styles.headerTitle}>Identity Verification</Text>
                  <Text style={styles.headerSubtitle}>Step {stepIndex + 1} of {STEPS.length - 1}</Text>
                </View>
                <View style={styles.headerRight} />
              </View>
            </LinearGradient>
          </View>

          {/* ── Progress ── */}
          <View style={styles.progressSection}>
            {renderProgressBar()}
            <View style={styles.progressLabels}>
              {STEPS.slice(0, -1).map((step, i) => (
                <Text
                  key={step.id}
                  style={[
                    styles.progressLabel,
                    i <= stepIndex && styles.progressLabelActive,
                    i === stepIndex && styles.progressLabelCurrent,
                  ]}
                >
                  {step.title}
                </Text>
              ))}
            </View>
          </View>

          {/* ── Step Content ── */}
          <Animated.View
            style={[
              styles.stepContainer,
              { opacity: stepAnim, transform: [{ translateX: stepAnim.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }] },
            ]}
          >
            {renderStep()}
          </Animated.View>

          {/* ── Navigation ── */}
          {currentStep !== 'complete' && (
            <View style={styles.navBar}>
              {stepIndex > 0 && (
                <HapticButton
                  haptic="light"
                  style={styles.navBtnSecondary}
                  onPress={prevStep}
                >
                  <Text style={styles.navBtnText}>Back</Text>
                </HapticButton>
              )}
              <HapticButton
                haptic="heavy"
                style={[
                  styles.navBtnPrimary,
                  submitting && styles.navBtnDisabled,
                ]}
                onPress={stepIndex === STEPS.length - 2 ? handleSubmit : nextStep}
                disabled={submitting || diditWorking}
              >
                {submitting || diditWorking ? (
                  <Text style={styles.navBtnText}>Submitting...</Text>
                ) : stepIndex === STEPS.length - 2 ? (
                  <Text style={styles.navBtnText}>Submit for Review</Text>
                ) : (
                  <Text style={styles.navBtnText}>Continue  ›</Text>
                )}
              </HapticButton>
            </View>
          )}
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  stepIndicator: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, marginBottom: 20 },
  stepItem: { flexDirection: 'row', alignItems: 'center' },
  stepCircle: { width: 30, height: 30, borderRadius: 15, backgroundColor: EataTokens.colors.surface, borderWidth: 1, borderColor: EataTokens.colors.border, alignItems: 'center', justifyContent: 'center' },
  stepCircleActive: { backgroundColor: EataTokens.colors.error, borderColor: EataTokens.colors.error },
  stepCircleCurrent: { borderWidth: 2, borderColor: EataTokens.colors.white },
  stepCheck: { color: EataTokens.colors.white, fontSize: 13, fontWeight: '800' },
  stepNumber: { color: EataTokens.colors.textMuted, fontSize: 13, fontWeight: '700' },
  stepLine: { width: 36, height: 2, backgroundColor: EataTokens.colors.border, marginHorizontal: 6 },
  stepLineActive: { backgroundColor: EataTokens.colors.error },
  container: { flex: 1, backgroundColor: EataTokens.colors.bg },
  header: { marginBottom: EataTokens.spacing.md },
  headerGradient: { paddingTop: EataTokens.spacing.lg, paddingBottom: EataTokens.spacing.md, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  headerContent: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: EataTokens.spacing.lg },
  backBtn: { padding: EataTokens.spacing.sm },
  headerCenter: { flex: 1, alignItems: 'center' },
  headerTitle: { color: EataTokens.colors.white, fontSize: 18, fontWeight: '800' },
  headerSubtitle: { color: 'rgba(255,255,255,0.6)', fontSize: 11, fontWeight: '500', marginTop: 2 },
  headerRight: { width: 44 },

  progressSection: { paddingHorizontal: EataTokens.spacing.lg, marginBottom: EataTokens.spacing.lg },
  progressBar: { height: 4, backgroundColor: EataTokens.colors.surfaceInput, borderRadius: 2, overflow: 'hidden', marginBottom: EataTokens.spacing.sm },
  progressFill: { height: '100%', backgroundColor: EataTokens.colors.primary, borderRadius: 2 },
  progressLabels: { flexDirection: 'row', justifyContent: 'space-between' },
  progressLabel: { color: EataTokens.colors.textMuted, fontSize: 9, fontWeight: '700', textAlign: 'center', flex: 1 },
  progressLabelActive: { color: EataTokens.colors.primary },
  progressLabelCurrent: { fontWeight: '800' },

  stepContainer: { flex: 1, paddingHorizontal: EataTokens.spacing.lg },
  stepContent: { flexGrow: 1, paddingBottom: EataTokens.spacing.xl },

  fieldGroup: { gap: EataTokens.spacing.md },
  sectionLabel: { color: EataTokens.colors.textSecondary, fontSize: 11, fontWeight: '800', letterSpacing: 0.5, textTransform: 'uppercase', marginBottom: EataTokens.spacing.xs },
  helpText: { color: EataTokens.colors.textMuted, fontSize: 12, lineHeight: 18, marginBottom: EataTokens.spacing.md },
  row: { flexDirection: 'row', gap: EataTokens.spacing.md },
  dropdownBtn: { padding: EataTokens.spacing.sm },

  documentUploads: { flexDirection: 'row', gap: EataTokens.spacing.md, marginTop: EataTokens.spacing.sm },
  documentSlot: {
    flex: 1,
    aspectRatio: 3 / 4,
    borderRadius: EataTokens.radius.lg,
    borderWidth: 2,
    borderColor: EataTokens.colors.border,
    borderStyle: 'dashed',
    backgroundColor: EataTokens.colors.surfaceInput,
    alignItems: 'center',
    justifyContent: 'center',
    gap: EataTokens.spacing.sm,
    padding: EataTokens.spacing.md,
  },
  documentSlotFilled: { borderStyle: 'solid', borderColor: EataTokens.colors.primary, backgroundColor: EataTokens.colors.primarySoft },
  documentImage: { width: '100%', height: '100%', borderRadius: EataTokens.radius.md },
  documentOverlay: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: EataTokens.colors.background, paddingVertical: 6, alignItems: 'center' },
  documentOverlayText: { color: EataTokens.colors.white, fontSize: 11, fontWeight: '700' },
  documentIcon: { fontSize: 28 },
  documentText: { color: EataTokens.colors.textSecondary, fontSize: 13, fontWeight: '600' },
  documentSubText: { color: EataTokens.colors.textMuted, fontSize: 11 },

  selfieSlot: {
    aspectRatio: 1,
    borderRadius: EataTokens.radius.lg,
    borderWidth: 2,
    borderColor: EataTokens.colors.border,
    borderStyle: 'dashed',
    backgroundColor: EataTokens.colors.surfaceInput,
    alignItems: 'center',
    justifyContent: 'center',
    gap: EataTokens.spacing.md,
    padding: EataTokens.spacing.lg,
    marginTop: EataTokens.spacing.sm,
  },
  selfieSlotFilled: { borderStyle: 'solid', borderColor: EataTokens.colors.primary, backgroundColor: EataTokens.colors.primarySoft },
  selfieImage: { width: '100%', height: '100%', borderRadius: EataTokens.radius.md },

  guidelines: { marginTop: EataTokens.spacing.lg, padding: EataTokens.spacing.md, backgroundColor: EataTokens.colors.surfaceInput, borderRadius: EataTokens.radius.md, borderWidth: 1, borderColor: EataTokens.colors.border },
  guidelineTitle: { color: EataTokens.colors.textSecondary, fontSize: 12, fontWeight: '700', marginBottom: EataTokens.spacing.xs },
  guidelineItem: { color: EataTokens.colors.textMuted, fontSize: 11, marginBottom: 2 },

  reviewSection: { marginBottom: EataTokens.spacing.lg },
  reviewSectionTitle: { color: EataTokens.colors.textSecondary, fontSize: 12, fontWeight: '800', letterSpacing: 0.5, textTransform: 'uppercase', marginBottom: EataTokens.spacing.md },
  reviewRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: EataTokens.spacing.xs, borderBottomWidth: 1, borderBottomColor: EataTokens.colors.border },
  reviewLabel: { color: EataTokens.colors.textMuted, fontSize: 13 },
  reviewValue: { color: EataTokens.colors.white, fontSize: 13, fontWeight: '600', textAlign: 'right', flex: 1 },

  checkbox: { flexDirection: 'row', alignItems: 'flex-start', gap: EataTokens.spacing.sm, marginTop: EataTokens.spacing.lg, padding: EataTokens.spacing.md, backgroundColor: EataTokens.colors.surfaceInput, borderRadius: EataTokens.radius.md, borderWidth: 1, borderColor: EataTokens.colors.border },
  checkboxChecked: { borderColor: EataTokens.colors.primary, backgroundColor: EataTokens.colors.primarySoft },
  checkboxBox: { width: 20, height: 20, borderRadius: 4, borderWidth: 2, borderColor: EataTokens.colors.border, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  checkboxCheckedBox: { backgroundColor: EataTokens.colors.primary, borderColor: EataTokens.colors.primary },
  checkboxCheck: { color: EataTokens.colors.white, fontSize: 12, fontWeight: '800' },
  checkboxLabel: { color: EataTokens.colors.textSecondary, fontSize: 11, lineHeight: 16, flex: 1 },

  completeContent: { alignItems: 'center', paddingTop: EataTokens.spacing.xl, gap: EataTokens.spacing.lg },
  completeIcon: { width: 100, height: 100, borderRadius: 50, backgroundColor: EataTokens.colors.success + '18', alignItems: 'center', justifyContent: 'center' },
  completeTitle: { color: EataTokens.colors.white, fontSize: 24, fontWeight: '800', textAlign: 'center' },
  completeSubtitle: { color: EataTokens.colors.textMuted, fontSize: 13, textAlign: 'center', lineHeight: 18, paddingHorizontal: EataTokens.spacing.lg },
  completeDetails: { width: '100%', gap: EataTokens.spacing.md, marginTop: EataTokens.spacing.md },
  detailItem: { backgroundColor: EataTokens.colors.surfaceInput, borderRadius: EataTokens.radius.md, padding: EataTokens.spacing.md },
  detailLabel: { color: EataTokens.colors.textMuted, fontSize: 10, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  detailValue: { color: EataTokens.colors.white, fontSize: 14, fontWeight: '700', marginTop: 2 },

  navBar: { flexDirection: 'row', gap: EataTokens.spacing.md, paddingHorizontal: EataTokens.spacing.lg, paddingVertical: EataTokens.spacing.md, borderTopWidth: 1, borderTopColor: EataTokens.colors.border, backgroundColor: EataTokens.colors.surface },
  navBtnSecondary: { flex: 1, paddingVertical: EataTokens.spacing.md, borderRadius: EataTokens.radius.md, backgroundColor: EataTokens.colors.surfaceInput, borderWidth: 1.5, borderColor: EataTokens.colors.border, alignItems: 'center' },
  navBtnPrimary: { flex: 1, paddingVertical: EataTokens.spacing.md, borderRadius: EataTokens.radius.md, backgroundColor: EataTokens.colors.primary, alignItems: 'center' },
  navBtnDisabled: { opacity: 0.7 },
  navBtnText: { color: EataTokens.colors.white, fontSize: 14, fontWeight: '800' },
  navBtnSecondaryText: { color: EataTokens.colors.textSecondary },

  doneBtn: { width: '100%', paddingVertical: EataTokens.spacing.md, borderRadius: EataTokens.radius.xl, backgroundColor: EataTokens.colors.primary, alignItems: 'center', marginTop: EataTokens.spacing.lg },
  doneBtnText: { color: EataTokens.colors.white, fontSize: 15, fontWeight: '800' },

  verifiedCard: { alignItems: 'center' },
  verifiedIcon: { width: 80, height: 80, borderRadius: 40, backgroundColor: `${EataTokens.colors.success}18`, alignItems: 'center', justifyContent: 'center', marginBottom: EataTokens.spacing.md },
  verifiedTitle: { color: EataTokens.colors.white, fontSize: 24, fontWeight: '800', textAlign: 'center', marginBottom: 8 },
  verifiedSub: { color: EataTokens.colors.textMuted, fontSize: 13, textAlign: 'center', lineHeight: 18, marginBottom: 24, paddingHorizontal: 16 },
  verifiedCta: { backgroundColor: EataTokens.colors.primary, borderRadius: EataTokens.radius.lg, minHeight: 52, alignItems: 'center', justifyContent: 'center', width: '100%' },
  verifiedCtaText: { color: EataTokens.colors.white, fontSize: 16, fontWeight: '800' },
});