'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { supabase } from '@/lib/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { RoleAuthShell, AuthInput, AuthButton, AuthSelect } from '@/components/auth/RoleAuthShell';
import { User, Mail, Phone, Lock, MapPin, Eye, EyeOff } from 'lucide-react';
import Link from 'next/link';

const schema = z.object({
  fullName:    z.string().min(3, 'Full name required'),
  email:       z.string().email('Valid email required'),
  phoneNumber: z.string().min(9, 'Valid phone required'),
  city:        z.string().min(2, 'City required'),
  password:    z.string().min(8, 'Min 8 characters').regex(/[A-Z]/, 'Include uppercase').regex(/[0-9]/, 'Include a number'),
  vehicleType: z.string().min(1, 'Select vehicle type'),
});

type FormValues = z.infer<typeof schema>;

export default function AgentSignupPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [showPw,  setShowPw]  = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { vehicleType: 'motorcycle', city: 'Douala' },
  });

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
          city:         data.city,
          vehicle_type: data.vehicleType,
          station:      data.city,
        }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Signup failed');

      const { data: authData, error: signInErr } = await supabase.auth.signInWithPassword({
        email: data.email, password: data.password,
      });
      if (!signInErr && authData.session) {
        const sessionRes = await fetch('/api/auth/session', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken: authData.session.access_token, intendedRole: 'agent' }),
        });
        if (sessionRes.ok) {
          toast({ title: 'Application Submitted!', description: 'Your agent profile is under review.' });
          window.location.href = '/agent/dashboard';
          return;
        }
      }
      toast({ title: 'Account Created!', description: 'Please confirm your email then sign in.' });
      router.push('/agent/login');
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Signup Failed', description: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <RoleAuthShell role="agent" type="signup">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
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

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">City</label>
            <AuthInput icon={MapPin} placeholder="Douala" error={errors.city?.message} {...register('city')} />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Vehicle Type</label>
            <AuthSelect error={errors.vehicleType?.message} {...register('vehicleType')}>
              <option value="motorcycle">Motorcycle</option>
              <option value="bicycle">Bicycle</option>
              <option value="car">Car</option>
              <option value="on_foot">On Foot</option>
            </AuthSelect>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Password</label>
          <div className="relative">
            <AuthInput icon={Lock} type={showPw ? 'text' : 'password'} placeholder="Min 8 characters" error={errors.password?.message} {...register('password')} />
            <button type="button" onClick={() => setShowPw(v => !v)} className="absolute right-3.5 top-3 text-gray-500">
              {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="rounded-xl bg-orange-500/10 border border-orange-500/20 px-4 py-3">
          <p className="text-orange-400 text-xs">Applications are reviewed within 24 hours. You will be notified by SMS when approved.</p>
        </div>

        <AuthButton loading={loading} color="#f97316" type="submit">Submit Agent Application</AuthButton>

        <p className="text-center text-gray-500 text-xs">
          Already registered?{' '}
          <Link href="/agent/login" className="text-orange-400 hover:underline">Sign in →</Link>
        </p>
      </form>
    </RoleAuthShell>
  );
}
