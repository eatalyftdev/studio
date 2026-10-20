'use client';

/**
 * Driver Multi-Step Sign-Up — /driver/signup
 * Steps: 1 Personal Info → 2 Vehicle Info → 3 Documents → 4 Banking → 5 Review
 *
 * Writes to Firestore `drivers/{uid}` and creates Firebase Auth + session cookie.
 * All file uploads go to Supabase `driver-docs` bucket (photos to `avatars`).
 * Stores relative paths only — never full URLs.
 */

import React, { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  User, Car, FileText, CreditCard, CheckCircle2, ChevronRight,
  ChevronLeft, Upload, Camera, Eye, EyeOff, Loader2,
  AlertTriangle, ShieldCheck, Clock, ArrowLeft,
} from 'lucide-react';
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { firebaseAuth } from '@/lib/firebase/client';
import { useFirestore } from '@/firebase';
import { setSessionFromIdToken } from '@/lib/session-client';
import { getPostSignupDestination } from '@/lib/route-policy';
import { uploadFile } from '@/lib/supabase/storage';
import { cn } from '@/lib/utils';

// ─────────────────────────── types ─────────────────────────────────────────

type Step = 1 | 2 | 3 | 4 | 5;

interface PersonalInfo {
  fullName: string;
  phone: string;
  email: string;
  password: string;
  dob: string;
  gender: 'male' | 'female' | 'other' | '';
  nationalIdNumber: string;
  profilePhoto: File | null;
}

interface VehicleInfo {
  vehicleType: 'car' | 'bike' | 'truck' | 'van' | '';
  vehicleMake: string;
  vehicleModel: string;
  vehicleYear: string;
  vehiclePlateNumber: string;
  vehiclePhoto: File | null;
}

interface Documents {
  nationalIdFront: File | null;
  nationalIdBack: File | null;
  driverLicenseNumber: string;
  driverLicense: File | null;
  vehicleInsurance: File | null;
  vehicleRegistration: File | null;
  gpsConsent: boolean;
}

interface Banking {
  bankName: string;
  accountName: string;
  accountNumber: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
}

const VEHICLE_TYPES = [
  { id: 'car',   label: 'Car',   emoji: '🚗' },
  { id: 'bike',  label: 'Bike',  emoji: '🏍️' },
  { id: 'truck', label: 'Truck', emoji: '🚛' },
  { id: 'van',   label: 'Van',   emoji: '🚐' },
] as const;

const CAMEROON_BANKS = [
  'Afriland First Bank', 'BGFIBANK', 'CCA Bank', 'Ecobank', 'BICEC',
  'NFC Bank', 'SCB Cameroun', 'UBA Cameroun', 'Société Générale',
  'Atlantic Bank', 'CBCA', 'Citibank', 'Express Union', 'CamPost',
];

const STEP_CONFIG: { icon: React.ElementType; label: string }[] = [
  { icon: User,         label: 'Personal' },
  { icon: Car,          label: 'Vehicle'  },
  { icon: FileText,     label: 'Docs'     },
  { icon: CreditCard,   label: 'Banking'  },
  { icon: CheckCircle2, label: 'Review'   },
];

// ─────────────────────────── main component ────────────────────────────────

export default function DriverSignupPage() {
  const router    = useRouter();
  const firestore = useFirestore();

  const [step,       setStep]       = useState<Step>(1);
  const [submitting, setSubmitting] = useState(false);
  const [error,      setError]      = useState('');

  const [personal, setPersonal] = useState<PersonalInfo>({
    fullName: '', phone: '', email: '', password: '', dob: '', gender: '',
    nationalIdNumber: '', profilePhoto: null,
  });
  const [vehicle, setVehicle] = useState<VehicleInfo>({
    vehicleType: '', vehicleMake: '', vehicleModel: '', vehicleYear: '',
    vehiclePlateNumber: '', vehiclePhoto: null,
  });
  const [docs, setDocs] = useState<Documents>({
    nationalIdFront: null, nationalIdBack: null, driverLicenseNumber: '',
    driverLicense: null, vehicleInsurance: null, vehicleRegistration: null,
    gpsConsent: false,
  });
  const [banking, setBanking] = useState<Banking>({
    bankName: '', accountName: '', accountNumber: '',
    emergencyContactName: '', emergencyContactPhone: '',
  });
  const [showPassword, setShowPassword] = useState(false);

  const next = () => setStep(s => Math.min(5, s + 1) as Step);
  const back = () => setStep(s => Math.max(1, s - 1) as Step);

  const handleSubmit = async () => {
    setSubmitting(true);
    setError('');
    try {
      // 1. Create Firebase Auth user
      const cred = await createUserWithEmailAndPassword(firebaseAuth, personal.email, personal.password);
      const uid  = cred.user.uid;
      await updateProfile(cred.user, { displayName: personal.fullName });

      // 2. Upload files to Supabase (relative paths stored, never full URLs)
      const upload = async (bucket: 'avatars' | 'driver-docs', file: File | null, path: string) => {
        if (!file) return null;
        return uploadFile(bucket, path, file, file.type);
      };

      const [
        profilePhotoPath, vehiclePhotoPath, nationalIdFrontPath,
        nationalIdBackPath, driverLicensePath, vehicleInsurancePath,
        vehicleRegistrationPath,
      ] = await Promise.all([
        upload('avatars',     personal.profilePhoto,     `${uid}/photo.jpg`),
        upload('driver-docs', vehicle.vehiclePhoto,      `${uid}/vehicle.jpg`),
        upload('driver-docs', docs.nationalIdFront,      `${uid}/id-front.jpg`),
        upload('driver-docs', docs.nationalIdBack,       `${uid}/id-back.jpg`),
        upload('driver-docs', docs.driverLicense,        `${uid}/license.pdf`),
        upload('driver-docs', docs.vehicleInsurance,     `${uid}/insurance.pdf`),
        upload('driver-docs', docs.vehicleRegistration,  `${uid}/registration.pdf`),
      ]);

      // 3. Write Firestore driver doc
      if (firestore) {
        await setDoc(doc(firestore, 'drivers', uid), {
          uid,
          fullName:             personal.fullName,
          phone:                personal.phone.startsWith('+') ? personal.phone : `+237${personal.phone.replace(/\D/g, '')}`,
          email:                personal.email,
          dob:                  personal.dob,
          gender:               personal.gender,
          nationalIdNumber:     personal.nationalIdNumber,
          profilePhotoPath,
          nationalIdFrontPath,
          nationalIdBackPath,
          vehicleType:          vehicle.vehicleType,
          vehicleMake:          vehicle.vehicleMake,
          vehicleModel:         vehicle.vehicleModel,
          vehicleYear:          vehicle.vehicleYear,
          vehiclePlateNumber:   vehicle.vehiclePlateNumber,
          vehiclePhotoPath,
          driverLicenseNumber:  docs.driverLicenseNumber,
          driverLicensePath,
          vehicleInsurancePath,
          vehicleRegistrationPath,
          bankName:             banking.bankName,
          accountName:          banking.accountName,
          accountNumber:        banking.accountNumber,
          emergencyContactName: banking.emergencyContactName,
          emergencyContactPhone: banking.emergencyContactPhone,
          gpsConsent:           docs.gpsConsent,
          status:               'pending',
          kycStatus:            'unverified',
          isVerified:           false,
          role:                 'driver',
          createdAt:            serverTimestamp(),
        });

      }

      // 4. Mint the session with the role resolved server-side, then use the
      // central destination. A driver never leaves signup on a login page.
      const idToken = await cred.user.getIdToken(true);
      const sessionOk = await setSessionFromIdToken(idToken, 'driver');
      if (!sessionOk) {
        setError('Your application was saved, but we could not start your session. Please sign in.');
        setSubmitting(false);
        return;
      }

      router.replace(getPostSignupDestination('driver', 'pending'));
    } catch (e: any) {
      setError(e.message || 'Sign-up failed. Please try again.');
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0b0b0d] text-[#f4f4f5] font-body">
      <div className="mx-auto flex min-h-screen max-w-2xl items-center px-6 py-16">
        <div className="w-full rounded-[2rem] border border-white/10 bg-white/[0.03] p-8 shadow-2xl md:p-12">
          <Link href="/" className="inline-flex items-center gap-2 text-sm text-white/60 transition-colors hover:text-white"><ArrowLeft size={16} />Back to EataLyft</Link>
          <div className="mt-12 grid size-16 place-items-center rounded-2xl bg-[#c05a41]/15 text-[#d06a4f]"><Clock size={28} /></div>
          <p className="mt-8 font-mono text-[10px] uppercase tracking-[0.22em] text-[#d06a4f]">Partner registration update</p>
          <h1 className="mt-4 text-4xl font-semibold leading-tight tracking-tighter md:text-6xl">Driver registration is paused.</h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/60">EataLyft is currently focusing on bus booking, hotel stays, handyman services, nanny and care, Agent fulfillment, and EataPay. The driver and rider network is not accepting new registrations while the operating model is being redesigned.</p>
          <div className="mt-8 grid gap-3 sm:grid-cols-2">
            <Link href="/agent/signup" className="rounded-full bg-[#c05a41] px-5 py-3 text-center text-sm font-medium text-white transition-colors hover:bg-[#d06a4f]">Become an Agent</Link>
            <Link href="/services" className="rounded-full border border-white/10 px-5 py-3 text-center text-sm font-medium text-white transition-colors hover:bg-white/5">Explore active services</Link>
          </div>
          <p className="mt-8 font-mono text-[10px] uppercase tracking-[0.16em] text-white/35">Legacy driver records remain preserved. No new GPS-based dispatch enrolment is opened from this page.</p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background text-foreground font-body">
      {/* Header */}
      <div className="sticky top-0 z-20 bg-background/95 backdrop-blur border-b border-border/30"
        style={{ paddingTop: 'env(safe-area-inset-top, 0)' }}>
        <div className="max-w-lg mx-auto px-5 py-4 flex items-center justify-between">
          <Link href="/" className="text-primary text-xl font-black tracking-tighter">EataLyft</Link>
          <span className="text-xs font-bold text-muted-foreground">Driver Sign-Up</span>
        </div>
      </div>

      {/* Step progress bar */}
      <div className="max-w-lg mx-auto px-5 pt-6">
        <div className="flex items-center gap-1 mb-8">
          {STEP_CONFIG.map((s, i) => {
            const num  = (i + 1) as Step;
            const Icon = s.icon;
            const done   = step > num;
            const active = step === num;
            return (
              <React.Fragment key={num}>
                <div className="flex flex-col items-center gap-1">
                  <div className={cn(
                    'size-9 rounded-xl flex items-center justify-center transition-all',
                    done   ? 'bg-emerald-500 text-white' :
                    active ? 'bg-primary text-white shadow-lg shadow-primary/30' :
                             'bg-secondary text-muted-foreground',
                  )}>
                    {done ? <CheckCircle2 size={16} /> : <Icon size={16} />}
                  </div>
                  <span className={cn(
                    'text-[9px] font-black uppercase tracking-widest',
                    active ? 'text-primary' : done ? 'text-emerald-500' : 'text-muted-foreground/50',
                  )}>{s.label}</span>
                </div>
                {i < 4 && (
                  <div className={cn('flex-1 h-0.5 rounded-full mb-4', done ? 'bg-emerald-500' : 'bg-border/50')} />
                )}
              </React.Fragment>
            );
          })}
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center gap-2 text-red-600 text-sm">
            <AlertTriangle size={15} /> {error}
          </div>
        )}

        {/* Step panels */}
        <div className="space-y-4 pb-32">
          {step === 1 && <StepPersonal data={personal} onChange={setPersonal} showPw={showPassword} togglePw={() => setShowPassword(v => !v)} />}
          {step === 2 && <StepVehicle  data={vehicle}  onChange={setVehicle} />}
          {step === 3 && <StepDocuments data={docs}    onChange={setDocs} />}
          {step === 4 && <StepBanking  data={banking}  onChange={setBanking} />}
          {step === 5 && <StepReview   personal={personal} vehicle={vehicle} docs={docs} banking={banking} />}
        </div>
      </div>

      {/* Fixed bottom navigation */}
      <div className="fixed bottom-0 left-0 right-0 bg-background/95 backdrop-blur border-t border-border/30 px-5 py-4"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0) + 1rem)' }}>
        <div className="max-w-lg mx-auto flex gap-3">
          {step > 1 && (
            <button onClick={back} disabled={submitting}
              className="flex-1 h-12 rounded-2xl border border-border text-sm font-black flex items-center justify-center gap-2 active:scale-[0.98] transition-transform">
              <ChevronLeft size={16} /> Back
            </button>
          )}
          {step < 5 ? (
            <button onClick={next}
              className="flex-1 h-12 rounded-2xl bg-primary text-white text-sm font-black flex items-center justify-center gap-2 shadow-lg shadow-primary/25 active:scale-[0.98] transition-transform">
              Continue <ChevronRight size={16} />
            </button>
          ) : (
            <button onClick={handleSubmit} disabled={submitting}
              className="flex-1 h-12 rounded-2xl bg-emerald-600 text-white text-sm font-black flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/25 disabled:opacity-60 active:scale-[0.98] transition-transform">
              {submitting
                ? <><Loader2 size={16} className="animate-spin" /> Creating Account…</>
                : <><ShieldCheck size={16} /> Submit Application</>}
            </button>
          )}
        </div>
        {step === 1 && (
          <p className="text-center text-xs text-muted-foreground mt-3">
            Already a driver?{' '}
            <Link href="/driver/login" className="text-primary font-black">Sign in</Link>
          </p>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────── Step 1: Personal Info ─────────────────────────

function StepPersonal({ data, onChange, showPw, togglePw }: {
  data: PersonalInfo;
  onChange: (d: PersonalInfo) => void;
  showPw: boolean;
  togglePw: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);

  const set = (k: keyof PersonalInfo, v: any) => onChange({ ...data, [k]: v });

  const handlePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    set('profilePhoto', f);
    setPreview(URL.createObjectURL(f));
  };

  return (
    <div className="space-y-4">
      <SectionTitle>Personal Information</SectionTitle>

      <div className="flex flex-col items-center gap-3 py-4">
        <button type="button" onClick={() => fileRef.current?.click()}
          className="size-24 rounded-3xl border-2 border-dashed border-primary/40 bg-primary/5 flex flex-col items-center justify-center gap-1 hover:border-primary transition-colors overflow-hidden">
          {preview
            ? <img src={preview} alt="Profile" className="size-full object-cover" />
            : <><Camera size={22} className="text-primary/60" /><span className="text-[10px] font-black text-primary/60 uppercase tracking-wider">Add Photo</span></>}
        </button>
        <input ref={fileRef} type="file" className="sr-only" accept="image/*" onChange={handlePhoto} />
        <p className="text-[11px] text-muted-foreground">Profile photo (optional)</p>
      </div>

      <Field label="Full Name *">
        <input value={data.fullName} onChange={e => set('fullName', e.target.value)}
          placeholder="Jean-Baptiste Nkeng" className={inputCls} />
      </Field>

      <Field label="Phone Number *">
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-muted-foreground">+237</span>
          <input value={data.phone} onChange={e => set('phone', e.target.value)}
            placeholder="677 000 000" className={cn(inputCls, 'pl-14')} type="tel" />
        </div>
      </Field>

      <Field label="Email Address *">
        <input value={data.email} onChange={e => set('email', e.target.value)}
          placeholder="driver@example.com" className={inputCls} type="email" />
      </Field>

      <Field label="Password *">
        <div className="relative">
          <input value={data.password} onChange={e => set('password', e.target.value)}
            type={showPw ? 'text' : 'password'} placeholder="Min. 8 characters"
            className={cn(inputCls, 'pr-10')} />
          <button type="button" onClick={togglePw}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">
            {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        </div>
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Date of Birth *">
          <input value={data.dob} onChange={e => set('dob', e.target.value)}
            type="date" className={inputCls} />
        </Field>
        <Field label="Gender *">
          <select value={data.gender} onChange={e => set('gender', e.target.value as any)} className={inputCls}>
            <option value="">Select…</option>
            <option value="male">Male</option>
            <option value="female">Female</option>
            <option value="other">Other</option>
          </select>
        </Field>
      </div>

      <Field label="National ID Number *">
        <input value={data.nationalIdNumber} onChange={e => set('nationalIdNumber', e.target.value)}
          placeholder="CMR-000-000-000" className={inputCls} />
      </Field>
    </div>
  );
}

// ─────────────────────────── Step 2: Vehicle Info ──────────────────────────

function StepVehicle({ data, onChange }: { data: VehicleInfo; onChange: (d: VehicleInfo) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const set = (k: keyof VehicleInfo, v: any) => onChange({ ...data, [k]: v });

  const handlePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    set('vehiclePhoto', f);
    setPreview(URL.createObjectURL(f));
  };

  return (
    <div className="space-y-4">
      <SectionTitle>Vehicle Information</SectionTitle>

      <div>
        <label className={labelCls}>Vehicle Type *</label>
        <div className="grid grid-cols-4 gap-2 mt-1.5">
          {VEHICLE_TYPES.map(v => (
            <button key={v.id} type="button" onClick={() => set('vehicleType', v.id)}
              className={cn(
                'flex flex-col items-center gap-1.5 p-3 rounded-2xl border-2 transition-all',
                data.vehicleType === v.id
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-border/50 bg-card text-muted-foreground hover:border-primary/40',
              )}>
              <span className="text-2xl">{v.emoji}</span>
              <span className="text-[10px] font-black uppercase tracking-wider">{v.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Make *">
          <input value={data.vehicleMake} onChange={e => set('vehicleMake', e.target.value)} placeholder="Toyota" className={inputCls} />
        </Field>
        <Field label="Model *">
          <input value={data.vehicleModel} onChange={e => set('vehicleModel', e.target.value)} placeholder="Camry" className={inputCls} />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Year *">
          <input value={data.vehicleYear} onChange={e => set('vehicleYear', e.target.value)} placeholder="2020" className={inputCls} type="number" />
        </Field>
        <Field label="Plate Number *">
          <input value={data.vehiclePlateNumber} onChange={e => set('vehiclePlateNumber', e.target.value)} placeholder="LT-001-CML" className={inputCls} />
        </Field>
      </div>

      <Field label="Vehicle Photo">
        <button type="button" onClick={() => fileRef.current?.click()}
          className="w-full h-32 rounded-2xl border-2 border-dashed border-border/50 bg-secondary/30 hover:border-primary/40 transition-colors flex items-center justify-center overflow-hidden">
          {preview
            ? <img src={preview} alt="Vehicle" className="size-full object-cover rounded-2xl" />
            : <div className="flex flex-col items-center gap-2 text-muted-foreground">
                <Upload size={20} /><span className="text-xs font-bold">Upload vehicle photo</span>
              </div>}
        </button>
        <input ref={fileRef} type="file" className="sr-only" accept="image/*" onChange={handlePhoto} />
      </Field>
    </div>
  );
}

// ─────────────────────────── Step 3: Documents ─────────────────────────────

function StepDocuments({ data, onChange }: { data: Documents; onChange: (d: Documents) => void }) {
  const set = (k: keyof Documents, v: any) => onChange({ ...data, [k]: v });

  return (
    <div className="space-y-5">
      <SectionTitle>Documents & Verification</SectionTitle>

      <div className="grid grid-cols-2 gap-3">
        <UploadField label="National ID (Front) *" value={data.nationalIdFront}
          onChange={f => set('nationalIdFront', f)} accept="image/*,application/pdf" />
        <UploadField label="National ID (Back) *"  value={data.nationalIdBack}
          onChange={f => set('nationalIdBack', f)}  accept="image/*,application/pdf" />
      </div>

      <Field label="Driver's License Number *">
        <input value={data.driverLicenseNumber} onChange={e => set('driverLicenseNumber', e.target.value)}
          placeholder="B-00000000" className={inputCls} />
      </Field>

      <UploadField label="Driver's License (photo/PDF) *" value={data.driverLicense}
        onChange={f => set('driverLicense', f)} accept="image/*,application/pdf" />
      <UploadField label="Vehicle Insurance *" value={data.vehicleInsurance}
        onChange={f => set('vehicleInsurance', f)} accept="image/*,application/pdf" />
      <UploadField label="Vehicle Registration *" value={data.vehicleRegistration}
        onChange={f => set('vehicleRegistration', f)} accept="image/*,application/pdf" />

      <div className="flex items-start gap-3 p-4 rounded-2xl bg-secondary/40 border border-border/50">
        <input id="gps" type="checkbox" checked={data.gpsConsent}
          onChange={e => set('gpsConsent', e.target.checked)}
          className="mt-0.5 size-4 rounded accent-primary cursor-pointer" />
        <label htmlFor="gps" className="text-xs text-muted-foreground leading-relaxed cursor-pointer">
          <span className="font-black text-foreground block mb-0.5">GPS Tracking Consent *</span>
          I consent to EataLyft tracking my real-time location while I am on duty.
          This is required to be matched with customers and to ensure safety compliance.
        </label>
      </div>
    </div>
  );
}

// ─────────────────────────── Step 4: Banking ───────────────────────────────

function StepBanking({ data, onChange }: { data: Banking; onChange: (d: Banking) => void }) {
  const set = (k: keyof Banking, v: string) => onChange({ ...data, [k]: v });

  return (
    <div className="space-y-4">
      <SectionTitle>Banking & Emergency Contact</SectionTitle>
      <p className="text-xs text-muted-foreground -mt-2">Your earnings will be paid to this bank account.</p>

      <Field label="Bank Name *">
        <select value={data.bankName} onChange={e => set('bankName', e.target.value)} className={inputCls}>
          <option value="">Select your bank…</option>
          {CAMEROON_BANKS.map(b => <option key={b} value={b}>{b}</option>)}
        </select>
      </Field>
      <Field label="Account Holder Name *">
        <input value={data.accountName} onChange={e => set('accountName', e.target.value)}
          placeholder="Full name as on account" className={inputCls} />
      </Field>
      <Field label="Account Number *">
        <input value={data.accountNumber} onChange={e => set('accountNumber', e.target.value)}
          placeholder="0000-0000-0000" className={inputCls} />
      </Field>

      <div className="pt-2 border-t border-border/30">
        <SectionTitle>Emergency Contact</SectionTitle>
      </div>
      <Field label="Name *">
        <input value={data.emergencyContactName} onChange={e => set('emergencyContactName', e.target.value)}
          placeholder="Contact full name" className={inputCls} />
      </Field>
      <Field label="Phone *">
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-muted-foreground">+237</span>
          <input value={data.emergencyContactPhone} onChange={e => set('emergencyContactPhone', e.target.value)}
            placeholder="677 000 000" className={cn(inputCls, 'pl-14')} type="tel" />
        </div>
      </Field>
    </div>
  );
}

// ─────────────────────────── Step 5: Review ────────────────────────────────

function StepReview({ personal, vehicle, docs, banking }: {
  personal: PersonalInfo; vehicle: VehicleInfo; docs: Documents; banking: Banking;
}) {
  return (
    <div className="space-y-4">
      <SectionTitle>Review Your Application</SectionTitle>
      <p className="text-xs text-muted-foreground -mt-2">
        Please review your details before submitting. Your application is reviewed within 24–48 hours.
      </p>

      <ReviewCard title="Personal">
        <ReviewRow label="Name"        value={personal.fullName} />
        <ReviewRow label="Phone"       value={`+237 ${personal.phone}`} />
        <ReviewRow label="Email"       value={personal.email} />
        <ReviewRow label="DOB"         value={personal.dob} />
        <ReviewRow label="Gender"      value={personal.gender} />
        <ReviewRow label="National ID" value={personal.nationalIdNumber} />
        <ReviewRow label="Profile Photo" value={personal.profilePhoto ? '✓ Attached' : '—'} />
      </ReviewCard>

      <ReviewCard title="Vehicle">
        <ReviewRow label="Type"        value={vehicle.vehicleType.toUpperCase()} />
        <ReviewRow label="Make / Model" value={`${vehicle.vehicleMake} ${vehicle.vehicleModel} (${vehicle.vehicleYear})`} />
        <ReviewRow label="Plate"       value={vehicle.vehiclePlateNumber} />
        <ReviewRow label="Vehicle Photo" value={vehicle.vehiclePhoto ? '✓ Attached' : '—'} />
      </ReviewCard>

      <ReviewCard title="Documents">
        <ReviewRow label="License #"   value={docs.driverLicenseNumber} />
        <ReviewRow label="ID Front"    value={docs.nationalIdFront    ? '✓ Attached' : '—'} />
        <ReviewRow label="ID Back"     value={docs.nationalIdBack     ? '✓ Attached' : '—'} />
        <ReviewRow label="License"     value={docs.driverLicense      ? '✓ Attached' : '—'} />
        <ReviewRow label="Insurance"   value={docs.vehicleInsurance   ? '✓ Attached' : '—'} />
        <ReviewRow label="Registration" value={docs.vehicleRegistration ? '✓ Attached' : '—'} />
        <ReviewRow label="GPS Consent" value={docs.gpsConsent ? '✓ Agreed' : '✗ Not agreed'} />
      </ReviewCard>

      <ReviewCard title="Banking">
        <ReviewRow label="Bank"        value={banking.bankName} />
        <ReviewRow label="Account Name" value={banking.accountName} />
        <ReviewRow label="Account #"   value={banking.accountNumber} />
        <ReviewRow label="Emergency"   value={`${banking.emergencyContactName} (+237 ${banking.emergencyContactPhone})`} />
      </ReviewCard>

      <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 text-xs">
        <p className="font-black mb-1">⚠ What happens next?</p>
        <p>Our team reviews your application within 24–48 hours. You'll receive an SMS once approved and your dashboard will be activated.</p>
      </div>
    </div>
  );
}

// ─────────────────────────── Shared sub-components ─────────────────────────

const inputCls = 'w-full h-11 rounded-xl border border-border/60 bg-card px-3.5 text-sm font-medium placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary/60 transition-colors';
const labelCls = 'text-[10px] font-black uppercase tracking-widest text-muted-foreground';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className={cn(labelCls, 'block mb-1.5')}>{label}</label>
      {children}
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="text-lg font-black tracking-tight">{children}</h2>;
}

function UploadField({ label, value, onChange, accept }: {
  label: string; value: File | null; onChange: (f: File) => void; accept: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <Field label={label}>
      <button type="button" onClick={() => ref.current?.click()}
        className={cn(
          'w-full h-11 rounded-xl border-2 border-dashed flex items-center justify-center gap-2 text-xs font-bold transition-colors',
          value
            ? 'border-emerald-500/50 bg-emerald-500/5 text-emerald-600'
            : 'border-border/50 bg-secondary/30 text-muted-foreground hover:border-primary/40',
        )}>
        {value
          ? <><CheckCircle2 size={14} /> {value.name.length > 24 ? value.name.slice(0, 24) + '…' : value.name}</>
          : <><Upload size={14} /> Upload file</>}
      </button>
      <input ref={ref} type="file" className="sr-only" accept={accept}
        onChange={e => { const f = e.target.files?.[0]; if (f) onChange(f); }} />
    </Field>
  );
}

function ReviewCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-border/50 bg-card overflow-hidden">
      <div className="px-4 py-2.5 bg-secondary/40 border-b border-border/30">
        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{title}</p>
      </div>
      <div className="px-4 py-3 space-y-2">{children}</div>
    </div>
  );
}

function ReviewRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-xs text-muted-foreground shrink-0">{label}</span>
      <span className="text-xs font-bold text-right truncate max-w-[60%]">{value || '—'}</span>
    </div>
  );
}
