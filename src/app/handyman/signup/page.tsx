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
import { User, Mail, Phone, Lock, MapPin, Eye, EyeOff, Wrench } from 'lucide-react';
import Link from 'next/link';

const schema = z.object({
  firstName:    z.string().min(1, 'First name required'),
  lastName:     z.string().min(1, 'Last name required'),
  email:        z.string().email('Valid email required'),
  phoneNumber:  z.string().min(9, 'Valid phone required'),
  city:         z.string().min(2, 'City required'),
  specialty:    z.string().min(1, 'Select a specialty'),
  ratePerHour:  z.coerce.number().min(500, 'Min ₣500/hr'),
  password:     z.string().min(8, 'Min 8 characters').regex(/[A-Z]/, 'Include uppercase').regex(/[0-9]/, 'Include a number'),
});

type FormValues = z.infer<typeof schema>;

const SPECIALTIES = [
  'Plumbing', 'Electrical Work', 'Painting', 'Carpentry', 'Tiling',
  'AC Repair', 'General Repairs', 'Welding', 'Masonry', 'Cleaning',
];

export default function HandymanSignupPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [showPw,  setShowPw]  = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { city: 'Douala', ratePerHour: 2000 },
  });

  const onSubmit = async (data: FormValues) => {
    setLoading(true);
    try {
      const res = await fetch('/api/auth/signup', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role:           'handyman',
          full_name:      `${data.firstName} ${data.lastName}`,
          email:          data.email,
          phone:          data.phoneNumber,
          password:       data.password,
          services:       data.specialty,
          experience_yrs: 0,
          rate_per_hour:  data.ratePerHour,
          city:           data.city,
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
        toast({ title: 'Welcome!', description: 'Your handyman profile is ready.' });
        window.location.href = '/handyman/dashboard';
        return;
      }
    } catch {}
    toast({ title: 'Account Created!', description: 'Please confirm your email then sign in.' });
    router.push('/handyman/login');
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Signup Failed', description: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <RoleAuthShell role="handyman" type="signup">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">First Name</label>
            <AuthInput icon={User} placeholder="First name" error={errors.firstName?.message} {...register('firstName')} />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Last Name</label>
            <AuthInput placeholder="Last name" error={errors.lastName?.message} {...register('lastName')} />
          </div>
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

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Specialty</label>
            <AuthSelect error={errors.specialty?.message} {...register('specialty')}>
              <option value="">Select specialty...</option>
              {SPECIALTIES.map(s => <option key={s} value={s}>{s}</option>)}
            </AuthSelect>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">City</label>
            <AuthInput icon={MapPin} placeholder="Douala" error={errors.city?.message} {...register('city')} />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Hourly Rate (XAF)</label>
          <AuthInput type="number" placeholder="e.g. 2000" error={errors.ratePerHour?.message} {...register('ratePerHour')} />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Password</label>
          <div className="relative">
            <AuthInput showPasswordRequirements icon={Lock} type={showPw ? 'text' : 'password'} placeholder="Min 8 characters" error={errors.password?.message} {...register('password')} />
            <button type="button" onClick={() => setShowPw(v => !v)} aria-label="Show or hide password" className="absolute right-3.5 top-3 text-gray-500">
              {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <AuthButton loading={loading} color="#eab308" type="submit" className="text-gray-950">Create Handyman Account</AuthButton>

        <p className="text-center text-gray-500 text-xs">
          Already registered?{' '}
          <Link href="/handyman/login" className="text-yellow-400 hover:underline">Sign in →</Link>
        </p>
      </form>
    </RoleAuthShell>
  );
}
