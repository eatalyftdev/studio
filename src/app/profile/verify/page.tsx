'use client';

/**
 * KYC Verification — 4-step form.
 * Step 1: Personal info  → Step 2: ID type & number → Step 3: Upload docs → Step 4: Review & Submit
 */

import React, { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useMemoFirebase, useDoc } from '@/firebase';
import { doc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { uploadFile } from '@/lib/supabase/storage';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import {
  ChevronLeft, ChevronRight, Upload, CheckCircle2,
  User, CreditCard, Camera, Eye,
} from 'lucide-react';
import { cn } from '@/lib/utils';

type IdType = 'national_id' | 'passport' | 'drivers_license';
type KycStatus = 'pending' | 'approved' | 'rejected' | 'unverified';

interface KycDoc {
  status?: KycStatus;
  rejectionReason?: string | null;
}

interface FormState {
  fullName: string;
  dob: string;
  idType: IdType;
  idNumber: string;
  idFront: File | null;
  idBack: File | null;
  selfie: File | null;
}

const STEPS = ['Personal Info', 'ID Details', 'Upload Docs', 'Review'];
const ID_TYPES: { value: IdType; label: string }[] = [
  { value: 'national_id', label: 'National ID Card' },
  { value: 'passport', label: 'Passport' },
  { value: 'drivers_license', label: "Driver's License" },
];

function FileUploadBox({
  label, file, onFile, accept = 'image/*,.pdf',
}: { label: string; file: File | null; onFile: (f: File) => void; accept?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div
      onClick={() => ref.current?.click()}
      className={cn(
        'flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-6 cursor-pointer transition-colors',
        file ? 'border-emerald-500 bg-emerald-500/5' : 'border-border hover:border-primary/40 bg-secondary/30',
      )}
    >
      <input ref={ref} type="file" accept={accept} className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) onFile(f); }} />
      {file ? (
        <>
          <CheckCircle2 size={28} className="text-emerald-500" />
          <p className="text-xs font-semibold text-emerald-600 text-center truncate max-w-[160px]">{file.name}</p>
        </>
      ) : (
        <>
          <Upload size={24} className="text-muted-foreground" />
          <p className="text-xs text-muted-foreground text-center">{label}</p>
        </>
      )}
    </div>
  );
}

export default function KycVerifyPage() {
  const router = useRouter();
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState<FormState>({
    fullName: '', dob: '', idType: 'national_id', idNumber: '',
    idFront: null, idBack: null, selfie: null,
  });

  const kycRef = useMemoFirebase(() => (firestore && user) ? doc(firestore, 'kyc', user.uid) : null, [firestore, user]);
  const { data: kyc, isLoading: kycLoading } = useDoc<KycDoc>(kycRef);

  if (isUserLoading || kycLoading || !user) return <LoadingSpinner />;

  const blocked = kyc?.status === 'pending' || kyc?.status === 'approved';

  const set = (field: keyof FormState, val: any) => setForm(f => ({ ...f, [field]: val }));

  const canAdvance = () => {
    if (step === 0) return form.fullName.trim() && form.dob;
    if (step === 1) return form.idType && form.idNumber.trim();
    if (step === 2) return form.idFront && form.selfie;
    return true;
  };

  const handleSubmit = async () => {
    if (!form.idFront || !form.selfie) return;
    setSubmitting(true);
    try {
      const uid = user.uid;
      const timestamp = Date.now();

      const frontPath = `${uid}/id_front_${timestamp}`;
      const backPath  = form.idBack ? `${uid}/id_back_${timestamp}` : null;
      const selfiePath = `${uid}/selfie_${timestamp}`;

      await uploadFile('kyc-docs', frontPath, form.idFront);
      if (form.idBack && backPath) await uploadFile('kyc-docs', backPath, form.idBack);
      await uploadFile('kyc-docs', selfiePath, form.selfie);

      await setDoc(doc(firestore!, 'kyc', uid), {
        uid, fullName: form.fullName, dob: form.dob,
        idType: form.idType, idNumber: form.idNumber,
        idFrontPath: frontPath, idBackPath: backPath,
        selfieWithIdPath: selfiePath,
        submittedAt: serverTimestamp(),
        status: 'pending',
        reviewedBy: null, reviewedAt: null, rejectionReason: null,
      });

      await updateDoc(doc(firestore!, 'users', uid), { kycStatus: 'pending' });

      toast({ title: 'Submitted!', description: 'Your documents are under review. We\'ll notify you.' });
      router.push('/profile');
    } catch (err: any) {
      toast({ title: 'Upload failed', description: err.message, variant: 'destructive' });
    } finally {
      setSubmitting(false);
    }
  };

  if (blocked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background px-5">
        <div className="text-center space-y-4 max-w-sm">
          {kyc?.status === 'approved' ? (
            <CheckCircle2 size={48} className="mx-auto text-emerald-500" />
          ) : (
            <div className="mx-auto w-12 h-12 rounded-full bg-blue-500/10 flex items-center justify-center">
              <Eye size={24} className="text-blue-500" />
            </div>
          )}
          <h2 className="text-xl font-black">
            {kyc?.status === 'approved' ? 'Already Verified!' : 'Under Review'}
          </h2>
          <p className="text-muted-foreground text-sm">
            {kyc?.status === 'approved'
              ? 'Your account is already verified.'
              : 'Your documents are being reviewed. Please check back later.'}
          </p>
          <Button onClick={() => router.push('/profile')} className="w-full">Back to Profile</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-background/95 backdrop-blur border-b border-border/30 px-4 py-3 flex items-center gap-3">
        <button onClick={() => step === 0 ? router.back() : setStep(s => s - 1)} className="p-1.5 rounded-lg hover:bg-secondary">
          <ChevronLeft size={20} />
        </button>
        <h1 className="font-black text-lg">Verify Account</h1>
      </header>

      {/* Step indicators */}
      <div className="px-5 pt-4 pb-2">
        <div className="flex items-center gap-1">
          {STEPS.map((label, i) => (
            <React.Fragment key={i}>
              <div className={cn(
                'flex items-center justify-center w-7 h-7 rounded-full text-xs font-black transition-colors',
                i <= step ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground',
              )}>{i < step ? <CheckCircle2 size={14} /> : i + 1}</div>
              {i < STEPS.length - 1 && (
                <div className={cn('flex-1 h-0.5 rounded-full transition-colors', i < step ? 'bg-primary' : 'bg-border')} />
              )}
            </React.Fragment>
          ))}
        </div>
        <p className="mt-2 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
          Step {step + 1} — {STEPS[step]}
        </p>
      </div>

      <main className="px-5 py-4 space-y-4 max-w-lg mx-auto">
        {/* Step 0 — Personal Info */}
        {step === 0 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-primary mb-2">
              <User size={18} />
              <span className="font-bold text-sm">Personal Information</span>
            </div>
            <div className="space-y-3">
              <div>
                <Label htmlFor="fullName">Full Legal Name</Label>
                <Input id="fullName" value={form.fullName} onChange={e => set('fullName', e.target.value)}
                  placeholder="As on your ID document" className="mt-1.5" />
              </div>
              <div>
                <Label htmlFor="dob">Date of Birth</Label>
                <Input id="dob" type="date" value={form.dob} onChange={e => set('dob', e.target.value)} className="mt-1.5" />
              </div>
            </div>
          </div>
        )}

        {/* Step 1 — ID Details */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-primary mb-2">
              <CreditCard size={18} />
              <span className="font-bold text-sm">ID Type & Number</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {ID_TYPES.map(t => (
                <button
                  key={t.value}
                  onClick={() => set('idType', t.value)}
                  className={cn(
                    'rounded-xl border-2 p-3 text-xs font-bold text-center transition-colors',
                    form.idType === t.value ? 'border-primary bg-primary/10 text-primary' : 'border-border hover:border-border/80',
                  )}
                >{t.label}</button>
              ))}
            </div>
            <div>
              <Label htmlFor="idNumber">ID Number</Label>
              <Input id="idNumber" value={form.idNumber} onChange={e => set('idNumber', e.target.value)}
                placeholder="Enter your ID number" className="mt-1.5" />
            </div>
          </div>
        )}

        {/* Step 2 — Upload Docs */}
        {step === 2 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-primary mb-2">
              <Camera size={18} />
              <span className="font-bold text-sm">Upload Documents</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <FileUploadBox label="Front of ID (required)" file={form.idFront} onFile={f => set('idFront', f)} />
              <FileUploadBox label="Back of ID (optional)" file={form.idBack} onFile={f => set('idBack', f)} />
            </div>
            <FileUploadBox label="Selfie holding your ID (required)" file={form.selfie} onFile={f => set('selfie', f)} accept="image/*" />
          </div>
        )}

        {/* Step 3 — Review */}
        {step === 3 && (
          <div className="space-y-3">
            <div className="rounded-2xl bg-secondary/40 border border-border/50 p-4 space-y-2 text-sm">
              <Row label="Full Name" value={form.fullName} />
              <Row label="Date of Birth" value={form.dob} />
              <Row label="ID Type" value={ID_TYPES.find(t => t.value === form.idType)?.label ?? form.idType} />
              <Row label="ID Number" value={form.idNumber} />
              <Row label="ID Front" value={form.idFront?.name ?? '—'} />
              <Row label="ID Back" value={form.idBack?.name ?? 'Not provided'} />
              <Row label="Selfie" value={form.selfie?.name ?? '—'} />
            </div>
            <p className="text-xs text-muted-foreground">
              By submitting, you confirm that all information and documents are accurate and belong to you.
              Processing takes 1–3 business days.
            </p>
          </div>
        )}

        {/* Navigation */}
        <div className="flex gap-3 pt-2">
          {step > 0 && (
            <Button variant="outline" onClick={() => setStep(s => s - 1)} className="flex-1">
              <ChevronLeft size={16} className="mr-1" /> Back
            </Button>
          )}
          {step < STEPS.length - 1 ? (
            <Button onClick={() => setStep(s => s + 1)} disabled={!canAdvance()} className="flex-1">
              Next <ChevronRight size={16} className="ml-1" />
            </Button>
          ) : (
            <Button onClick={handleSubmit} disabled={submitting} className="flex-1 bg-emerald-600 hover:bg-emerald-700">
              {submitting ? 'Submitting…' : 'Submit for Review'}
            </Button>
          )}
        </div>
      </main>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <span className="text-muted-foreground font-medium shrink-0">{label}</span>
      <span className="font-semibold text-right break-all">{value}</span>
    </div>
  );
}
