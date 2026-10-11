'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { signInWithEmailAndPassword, getIdToken } from 'firebase/auth';
import { firebaseAuth } from '@/lib/firebase/client';
import { useToast } from '@/hooks/use-toast';
import { RoleAuthShell, AuthInput, AuthButton } from '@/components/auth/RoleAuthShell';
import { User, Store, Mail, Phone, Lock, MapPin, Eye, EyeOff, ShoppingBag } from 'lucide-react';
import Link from 'next/link';

const schema = z.object({
  ownerName:   z.string().min(3, 'Owner name required'),
  shopName:    z.string().min(2, 'Shop name required'),
  email:       z.string().email('Valid email required'),
  phoneNumber: z.string().min(9, 'Valid phone required'),
  city:        z.string().min(2, 'City required'),
  address:     z.string().min(5, 'Address required'),
  shopType:    z.string().min(1, 'Select shop type'),
  password:    z.string().min(8, 'Min 8 characters').regex(/[A-Z]/, 'Include uppercase').regex(/[0-9]/, 'Include a number'),
});

type FormValues = z.infer<typeof schema>;

const SHOP_TYPES = ['Fashion', 'Electronics', 'Grocery', 'Pharmacy', 'Beauty', 'Home Decor', 'Books', 'Other'];

export default function ShopSignupPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [showPw, setShowPw] = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { shopType: 'Fashion', city: 'Douala' },
  });

  const onSubmit = async (data: FormValues) => {
    setLoading(true);
    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role:        'shop',
          full_name:   data.ownerName,
          email:       data.email,
          phone:       data.phoneNumber,
          password:    data.password,
          shop_name:   data.shopName,
          shop_type:   data.shopType,
          address:     data.address,
          city:        data.city,
        }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Signup failed');

      try {
        const userCred = await signInWithEmailAndPassword(firebaseAuth, data.email, data.password);
        const idToken = await getIdToken(userCred.user, true);
        await fetch('/api/auth/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
        });
      } catch (_) {}

      toast({ title: 'Shop created!', description: `Welcome, ${data.ownerName}. Your shop is pending review.` });
      router.replace('/shop/dashboard');
    } catch (err: any) {
      toast({ title: 'Signup failed', description: err.message, variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <RoleAuthShell role="shop" type="signup">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2 sm:col-span-1">
            <AuthInput
              icon={User}
              placeholder="Owner full name"
              error={errors.ownerName?.message}
              {...register('ownerName')}
            />
          </div>
          <div className="col-span-2 sm:col-span-1">
            <AuthInput
              icon={Store}
              placeholder="Shop name"
              error={errors.shopName?.message}
              {...register('shopName')}
            />
          </div>
        </div>

        <AuthInput
          icon={Mail}
          type="email"
          placeholder="shop@example.com"
          error={errors.email?.message}
          {...register('email')}
        />

        <AuthInput
          icon={Phone}
          type="tel"
          placeholder="+237 6XX XXX XXX"
          error={errors.phoneNumber?.message}
          {...register('phoneNumber')}
        />

        {/* Shop type select styled to match RoleAuthShell */}
        <div className="space-y-1.5">
          <div className="relative">
            <ShoppingBag className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 pointer-events-none z-10" />
            <select
              {...register('shopType')}
              aria-label="Shop type"
              className="w-full h-12 rounded-xl border bg-gray-900/60 text-white text-sm pl-10 pr-4 transition-all outline-none appearance-none focus:border-gray-500 focus:ring-2 focus:ring-white/10 border-gray-700/60"
            >
              {SHOP_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          {errors.shopType && <p className="text-red-400 text-xs ml-1">{errors.shopType.message}</p>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <AuthInput
              icon={MapPin}
              placeholder="City (e.g. Douala)"
              error={errors.city?.message}
              {...register('city')}
            />
          </div>
          <div>
            <AuthInput
              icon={MapPin}
              placeholder="Street address"
              error={errors.address?.message}
              {...register('address')}
            />
          </div>
        </div>

        <div className="relative">
          <AuthInput
            showPasswordRequirements
            icon={Lock}
            type={showPw ? 'text' : 'password'}
            placeholder="Min 8 chars, 1 uppercase, 1 number"
            error={errors.password?.message}
            {...register('password')}
          />
          <button
            type="button"
            onClick={() => setShowPw(v => !v)}
            aria-label="Show or hide password"
            className="absolute right-4 top-3 text-gray-500 hover:text-white z-10"
          >
            {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>

        <AuthButton loading={loading}>Open My Shop</AuthButton>

        <p className="text-center text-sm text-gray-500">
          Already have a shop?{' '}
          <Link href="/shop/login" className="font-bold text-primary hover:underline">
            Sign in
          </Link>
        </p>
      </form>
    </RoleAuthShell>
  );
}
