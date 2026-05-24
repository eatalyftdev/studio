'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { supabase } from '@/lib/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { RoleAuthShell, AuthInput, AuthButton } from '@/components/auth/RoleAuthShell';
import { User, Mail, Phone, Lock, Eye, EyeOff } from 'lucide-react';
import Link from 'next/link';

const schema = z.object({
  firstName:    z.string().min(1, 'First name is required'),
  lastName:     z.string().min(1, 'Last name is required'),
  email:        z.string().email('Please enter a valid email.'),
  phoneNumber:  z.string().min(9, 'Enter a valid phone number'),
  password:     z.string().min(8, 'Min 8 characters').regex(/[A-Z]/, 'Include an uppercase letter').regex(/[0-9]/, 'Include a number'),
  confirmPassword: z.string(),
}).refine(d => d.password === d.confirmPassword, { message: "Passwords don't match", path: ['confirmPassword'] });

type FormValues = z.infer<typeof schema>;

export default function UserSignupPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [showPw,  setShowPw]  = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
  });

  const onSubmit = async (data: FormValues) => {
    setLoading(true);
    try {
      const res = await fetch('/api/auth/signup', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role:      'user',
          full_name: `${data.firstName} ${data.lastName}`,
          email:     data.email,
          phone:     data.phoneNumber,
          password:  data.password,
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
          body: JSON.stringify({ idToken: authData.session.access_token, intendedRole: 'user' }),
        });
        if (sessionRes.ok) {
          const sd = await sessionRes.json();
          toast({ title: 'Welcome to EataLyft!', description: 'Your account is ready.' });
          window.location.href = sd.redirect || '/user/dashboard';
          return;
        }
      }

      toast({ title: 'Account Created!', description: 'Please check your email to confirm your account.' });
      router.push('/auth/pending');
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Signup Failed', description: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <RoleAuthShell role="user" type="signup">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">First Name</label>
            <AuthInput icon={User} placeholder="John" error={errors.firstName?.message} {...register('firstName')} />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Last Name</label>
            <AuthInput placeholder="Doe" error={errors.lastName?.message} {...register('lastName')} />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Email</label>
          <AuthInput icon={Mail} type="email" placeholder="name@example.com" error={errors.email?.message} {...register('email')} />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Phone Number</label>
          <AuthInput icon={Phone} type="tel" placeholder="+237 6XX XXX XXX" error={errors.phoneNumber?.message} {...register('phoneNumber')} />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Password</label>
          <div className="relative">
            <AuthInput icon={Lock} type={showPw ? 'text' : 'password'} placeholder="Min 8 characters" error={errors.password?.message} {...register('password')} />
            <button type="button" onClick={() => setShowPw(v => !v)} className="absolute right-3.5 top-3 text-gray-500 hover:text-gray-300">
              {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Confirm Password</label>
          <AuthInput icon={Lock} type="password" placeholder="Repeat password" error={errors.confirmPassword?.message} {...register('confirmPassword')} />
        </div>

        <div className="pt-1">
          <AuthButton loading={loading} color="#ef4444" type="submit">Create Customer Account</AuthButton>
        </div>

        <p className="text-center text-gray-500 text-xs pt-1">
          By signing up you agree to our{' '}
          <Link href="/terms" className="text-gray-400 hover:text-white transition-colors">Terms of Service</Link>
          {' '}and{' '}
          <Link href="/privacy" className="text-gray-400 hover:text-white transition-colors">Privacy Policy</Link>.
        </p>
      </form>
    </RoleAuthShell>
  );
}
