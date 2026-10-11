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
import { User, Building, Mail, Phone, Lock, MapPin, Eye, EyeOff, BedDouble } from 'lucide-react';
import Link from 'next/link';

const schema = z.object({
  managerName:   z.string().min(3, 'Manager name required'),
  hotelName:     z.string().min(2, 'Hotel name required'),
  email:         z.string().email('Valid email required'),
  phoneNumber:   z.string().min(9, 'Valid phone required'),
  city:          z.string().min(2, 'City required'),
  address:       z.string().min(5, 'Address required'),
  hotelCategory: z.string().min(1, 'Select hotel category'),
  totalRooms:    z.coerce.number().min(1, 'Enter total rooms'),
  password:      z.string().min(8, 'Min 8 characters').regex(/[A-Z]/, 'Include uppercase').regex(/[0-9]/, 'Include a number'),
});

type FormValues = z.infer<typeof schema>;

export default function HotelSignupPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [showPw,  setShowPw]  = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { city: 'Douala', hotelCategory: '3_star', totalRooms: 10 },
  });

  const onSubmit = async (data: FormValues) => {
    setLoading(true);
    try {
      const res = await fetch('/api/auth/signup', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role:           'hotel',
          full_name:      data.managerName,
          email:          data.email,
          phone:          data.phoneNumber,
          password:       data.password,
          hotel_name:     data.hotelName,
          hotel_category: data.hotelCategory,
          total_rooms:    data.totalRooms,
          address:        data.address,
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
        toast({ title: 'Hotel Registered!', description: 'Welcome to EataLyft Hospitality.' });
        window.location.href = '/hotel/dashboard';
        return;
      }
    } catch {}
    toast({ title: 'Account Created!', description: 'Please confirm your email then sign in.' });
    router.push('/hotel/login');
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Signup Failed', description: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <RoleAuthShell role="hotel" type="signup">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Manager Name</label>
            <AuthInput icon={User} placeholder="Your full name" error={errors.managerName?.message} {...register('managerName')} />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Hotel / Property Name</label>
            <AuthInput icon={Building} placeholder="Grand Hotel Douala" error={errors.hotelName?.message} {...register('hotelName')} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Email</label>
            <AuthInput icon={Mail} type="email" placeholder="hotel@email.com" error={errors.email?.message} {...register('email')} />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Phone</label>
            <AuthInput icon={Phone} type="tel" placeholder="+237 6XX XXX XXX" error={errors.phoneNumber?.message} {...register('phoneNumber')} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Category</label>
            <AuthSelect error={errors.hotelCategory?.message} {...register('hotelCategory')}>
              <option value="budget">Budget (1★)</option>
              <option value="2_star">Economy (2★)</option>
              <option value="3_star">Standard (3★)</option>
              <option value="4_star">Superior (4★)</option>
              <option value="5_star">Luxury (5★)</option>
              <option value="guesthouse">Guesthouse</option>
              <option value="apartment">Serviced Apartment</option>
            </AuthSelect>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Total Rooms</label>
            <AuthInput icon={BedDouble} type="number" placeholder="10" error={errors.totalRooms?.message} {...register('totalRooms')} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">City</label>
            <AuthInput icon={MapPin} placeholder="Douala" error={errors.city?.message} {...register('city')} />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Address</label>
            <AuthInput placeholder="Street, Neighborhood" error={errors.address?.message} {...register('address')} />
          </div>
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

        <AuthButton loading={loading} color="#a855f7" type="submit">Register My Property</AuthButton>

        <p className="text-center text-gray-500 text-xs">
          Already registered?{' '}
          <Link href="/hotel/login" className="text-purple-400 hover:underline">Sign in →</Link>
        </p>
      </form>
    </RoleAuthShell>
  );
}
