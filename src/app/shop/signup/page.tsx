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
  description: z.string().optional(),
  password:    z.string().min(8, 'Min 8 characters').regex(/[A-Z]/, 'Include uppercase').regex(/[0-9]/, 'Include a number'),
});

type FormValues = z.infer<typeof schema>;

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
          role:          'shop',
          full_name:     data.ownerName,
          email:         data.email,
          phone:         data.phoneNumber,
          password:      data.password,
          shop_name:     data.shopName,
          shop_type:     data.shopType,
          address:       data.address,
          city:          data.city,
          description:   data.description || '',
        }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Signup failed');

      try {
        const userCred = await signInWithEmailAndPassword(firebaseAuth, data.email, data.password);
        const idToken = await getIdToken(userCred.user, true);
        const sessionRes = await fetch('/api/auth/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
        });
        if (!sessionRes.ok) throw new Error('Session error');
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
    <RoleAuthShell role="shop">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <AuthInput
            label="Owner Name"
            icon={<User size={16} />}
            type="text"
            placeholder="John Doe"
            error={errors.ownerName?.message}
            {...register('ownerName')}
          />
          <AuthInput
            label="Shop Name"
            icon={<Store size={16} />}
            type="text"
            placeholder="Esse Boutique"
            error={errors.shopName?.message}
            {...register('shopName')}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <AuthInput
            label="Email"
            icon={<Mail size={16} />}
            type="email"
            placeholder="shop@example.com"
            error={errors.email?.message}
            {...register('email')}
          />
          <AuthInput
            label="Phone"
            icon={<Phone size={16} />}
            type="tel"
            placeholder="+237 6XX XXX XXX"
            error={errors.phoneNumber?.message}
            {...register('phoneNumber')}
          />
        </div>

        <AuthSelect
          label="Shop Type"
          icon={<ShoppingBag size={16} />}
          options={['Fashion', 'Electronics', 'Grocery', 'Pharmacy', 'Beauty', 'Home Decor', 'Books', 'Other']}
          error={errors.shopType?.message}
          {...register('shopType')}
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <AuthInput
            label="City"
            icon={<MapPin size={16} />}
            type="text"
            placeholder="Douala"
            error={errors.city?.message}
            {...register('city')}
          />
          <AuthInput
            label="Address"
            icon={<MapPin size={16} />}
            type="text"
            placeholder="Akwa, Douala"
            error={errors.address?.message}
            {...register('address')}
          />
        </div>

        <div className="relative">
          <AuthInput
            label="Password"
            icon={<Lock size={16} />}
            type={showPw ? 'text' : 'password'}
            placeholder="Min 8 chars, uppercase & number"
            error={errors.password?.message}
            {...register('password')}
          />
          <button
            type="button"
            onClick={() => setShowPw(v => !v)}
            className="absolute right-4 top-9 text-muted-foreground hover:text-foreground"
          >
            {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>

        <AuthButton loading={loading}>Create Shop</AuthButton>

        <p className="text-center text-sm text-muted-foreground">
          Already have a shop?{' '}
          <Link href="/shop/login" className="font-bold text-primary hover:underline">
            Sign in
          </Link>
        </p>
      </form>
    </RoleAuthShell>
  );
}
