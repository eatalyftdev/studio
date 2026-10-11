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
import { User, Building, Mail, Phone, Lock, MapPin, Eye, EyeOff } from 'lucide-react';
import Link from 'next/link';

const schema = z.object({
  ownerName:    z.string().min(3, 'Owner name required'),
  businessName: z.string().min(2, 'Business name required'),
  email:        z.string().email('Valid email required'),
  phoneNumber:  z.string().min(9, 'Valid phone required'),
  city:         z.string().min(2, 'City required'),
  address:      z.string().min(5, 'Address required'),
  businessType: z.string().min(1, 'Select business type'),
  password:     z.string().min(8, 'Min 8 characters').regex(/[A-Z]/, 'Include uppercase').regex(/[0-9]/, 'Include a number'),
});

type FormValues = z.infer<typeof schema>;

export default function VendorSignupPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [showPw,  setShowPw]  = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { businessType: 'restaurant', city: 'Douala' },
  });

  const onSubmit = async (data: FormValues) => {
    setLoading(true);
    try {
      const res = await fetch('/api/auth/signup', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role:          'vendor',
          full_name:     data.ownerName,
          email:         data.email,
          phone:         data.phoneNumber,
          password:      data.password,
          business_name: data.businessName,
          business_type: data.businessType,
          address:       data.address,
          city:          data.city,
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
        toast({ title: 'Business Registered!', description: 'Set up your menu to start receiving orders.' });
        window.location.href = '/vendor/dashboard';
        return;
      }
    } catch {}
    toast({ title: 'Account Created!', description: 'Please confirm your email then sign in.' });
    router.push('/vendor/login');
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Signup Failed', description: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <RoleAuthShell role="vendor" type="signup">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Owner Name</label>
            <AuthInput icon={User} placeholder="Your full name" error={errors.ownerName?.message} {...register('ownerName')} />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Business Name</label>
            <AuthInput icon={Building} placeholder="Restaurant / Shop name" error={errors.businessName?.message} {...register('businessName')} />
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
            <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Business Type</label>
            <AuthSelect error={errors.businessType?.message} {...register('businessType')}>
              <option value="restaurant">Restaurant</option>
              <option value="fast_food">Fast Food</option>
              <option value="bakery">Bakery</option>
              <option value="grocery">Grocery / Shop</option>
              <option value="pharmacy">Pharmacy</option>
              <option value="other">Other</option>
            </AuthSelect>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">City</label>
            <AuthInput icon={MapPin} placeholder="Douala" error={errors.city?.message} {...register('city')} />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Business Address</label>
          <AuthInput icon={MapPin} placeholder="Street, Neighborhood" error={errors.address?.message} {...register('address')} />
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

        <AuthButton loading={loading} color="#22c55e" type="submit">Register My Business</AuthButton>

        <p className="text-center text-gray-500 text-xs">
          Already registered?{' '}
          <Link href="/vendor/login" className="text-green-400 hover:underline">Sign in →</Link>
        </p>
      </form>
    </RoleAuthShell>
  );
}
