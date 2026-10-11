'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { signInWithEmailAndPassword, getIdToken } from 'firebase/auth';
import { firebaseAuth } from '@/lib/firebase/client';
import { useToast } from '@/hooks/use-toast';
import { RoleAuthShell, AuthInput, AuthButton, AuthSelect } from '@/components/auth/RoleAuthShell';
import { User, Mail, Phone, Lock, MapPin, Truck, Eye, EyeOff, ChevronRight, ChevronLeft } from 'lucide-react';
import Link from 'next/link';

const schema = z.object({
  fullName:    z.string().min(3, 'Full name required'),
  email:       z.string().email('Valid email required'),
  phoneNumber: z.string().min(9, 'Valid phone required'),
  password:    z.string().min(8, 'Min 8 characters').regex(/[A-Z]/, 'Include uppercase').regex(/[0-9]/, 'Include a number'),
  vehicleType: z.string().min(1, 'Select transport type'),
  zone:        z.string().min(2, 'Enter your operating zone'),
  city:        z.string().min(2, 'City required'),
});

type FormValues = z.infer<typeof schema>;

const VEHICLE_TYPES = [
  { value: 'motorcycle', label: '🏍️ Motorcycle' },
  { value: 'bicycle',    label: '🚲 Bicycle' },
  { value: 'car',        label: '🚗 Car' },
  { value: 'on_foot',    label: '🚶 On Foot' },
];

export default function AgentSignupPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [showPw,  setShowPw]  = useState(false);
  const [step,    setStep]    = useState(1);

  const { register, handleSubmit, trigger, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { vehicleType: 'motorcycle', city: 'Douala', zone: '' },
  });

  const nextStep = async () => {
    const valid = await trigger(['fullName', 'email', 'phoneNumber', 'password']);
    if (valid) setStep(2);
  };

  const onSubmit = async (data: FormValues) => {
    setLoading(true);
    try {
      const res = await fetch('/api/auth/signup', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role:         'agent',
          full_name:    data.fullName,
          email:        data.email,
          phone:        data.phoneNumber,
          password:     data.password,
          vehicle_type: data.vehicleType,
          zone:         data.zone,
          city:         data.city,
          station:      data.city,
        }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Signup failed');

      try {
        const fbCred = await signInWithEmailAndPassword(firebaseAuth, data.email, data.password);
        const idToken = await getIdToken(fbCred.user, true);
        const sessionRes = await fetch('/api/auth/session', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
        });
        if (sessionRes.ok) {
          toast({ title: 'Application Submitted!', description: 'Your courier profile is under review. You will be notified within 24–48h.' });
          window.location.href = '/agent/pending';
          return;
        }
      } catch {}

      toast({ title: 'Account Created!', description: 'Please sign in once your application is approved.' });
      router.push('/agent/login');
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Signup Failed', description: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <RoleAuthShell role="agent" type="signup">
      {/* Step indicator */}
      <div className="flex items-center gap-2 mb-6">
        {[1, 2].map((s) => (
          <div key={s} className="flex items-center gap-2">
            <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold border transition-colors ${
              step >= s ? 'bg-orange-500 border-orange-500 text-white' : 'border-gray-600 text-gray-500'
            }`}>{s}</div>
            {s < 2 && <div className={`flex-1 h-px w-8 transition-colors ${step > s ? 'bg-orange-500' : 'bg-gray-700'}`} />}
          </div>
        ))}
        <span className="ml-2 text-xs text-gray-500">Step {step} of 2</span>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {step === 1 ? (
          <>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Full Name</label>
              <AuthInput icon={User} placeholder="Your legal name" error={errors.fullName?.message} {...register('fullName')} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Email</label>
                <AuthInput icon={Mail} type="email" placeholder="name@email.com" error={errors.email?.message} {...register('email')} />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Phone</label>
                <AuthInput icon={Phone} type="tel" placeholder="+237 6XX XXX XXX" error={errors.phoneNumber?.message} {...register('phoneNumber')} />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Password</label>
              <div className="relative">
                <AuthInput showPasswordRequirements icon={Lock} type={showPw ? 'text' : 'password'} placeholder="Min 8 characters, include uppercase + number" error={errors.password?.message} {...register('password')} />
                <button type="button" onClick={() => setShowPw(v => !v)} aria-label="Show or hide password" className="absolute right-3.5 top-3 text-gray-500">
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={nextStep}
              className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl font-semibold text-white transition-all"
              style={{ background: 'linear-gradient(135deg, #f97316, #ea580c)' }}
            >
              Continue <ChevronRight className="w-4 h-4" />
            </button>
          </>
        ) : (
          <>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Transport Type</label>
              <div className="grid grid-cols-2 gap-2">
                {VEHICLE_TYPES.map(({ value, label }) => {
                  const inputProps = register('vehicleType');
                  return (
                    <label
                      key={value}
                      className="flex items-center gap-2 p-3 rounded-xl border cursor-pointer transition-colors has-[:checked]:border-orange-500 has-[:checked]:bg-orange-500/10 border-gray-700 bg-gray-800/50 hover:border-gray-500"
                    >
                      <input type="radio" value={value} {...inputProps} className="sr-only" />
                      <span className="text-sm font-medium text-gray-200">{label}</span>
                    </label>
                  );
                })}
              </div>
              {errors.vehicleType && <p className="text-red-400 text-xs">{errors.vehicleType.message}</p>}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">City</label>
                <AuthInput icon={MapPin} placeholder="Douala" error={errors.city?.message} {...register('city')} />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Zone / Neighbourhood</label>
                <AuthInput icon={Truck} placeholder="e.g. Bonamoussadi" error={errors.zone?.message} {...register('zone')} />
              </div>
            </div>

            <div className="rounded-xl bg-orange-500/10 border border-orange-500/20 px-4 py-3 space-y-1.5">
              <p className="text-orange-400 text-xs font-semibold">📋 What happens next</p>
              <p className="text-gray-400 text-xs">• Our team reviews your application within 24–48 hours</p>
              <p className="text-gray-400 text-xs">• You will receive an email once approved</p>
              <p className="text-gray-400 text-xs">• After approval, sign in and start accepting deliveries</p>
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="flex items-center gap-1.5 px-4 py-3.5 rounded-xl border border-gray-700 text-gray-400 text-sm font-medium hover:border-gray-500 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" /> Back
              </button>
              <AuthButton loading={loading} color="#f97316" type="submit" className="flex-1">
                Submit Application
              </AuthButton>
            </div>
          </>
        )}

        <p className="text-center text-gray-500 text-xs pt-1">
          Already registered?{' '}
          <Link href="/agent/login" className="text-orange-400 hover:underline">Sign in →</Link>
        </p>
      </form>
    </RoleAuthShell>
  );
}
