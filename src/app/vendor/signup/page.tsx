'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { completeSignup } from '@/lib/session-client';
import { useTranslation } from '@/lib/i18n';
import { firebaseAuth } from '@/lib/firebase/client';
import { useToast } from '@/hooks/use-toast';
import { RoleAuthShell, AuthInput, AuthButton, AuthSelect } from '@/components/auth/RoleAuthShell';
import { VENDOR_BUSINESS_TYPES } from '@/lib/auth/role-config';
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
  const { language } = useTranslation();
  const fr = language === 'fr';
  const copy = fr
    ? {
        ownerName: 'Nom du propriétaire', ownerPlaceholder: 'Votre nom complet',
        businessName: 'Nom de l’établissement', businessPlaceholder: 'Restaurant / Boutique',
        email: 'E-mail', phone: 'Téléphone', businessType: 'Type d’activité', city: 'Ville',
        address: 'Adresse', addressPlaceholder: 'Rue, quartier', password: 'Mot de passe',
        passwordPlaceholder: '8 caractères minimum', submit: 'Enregistrer mon établissement',
        show: 'Afficher ou masquer le mot de passe',
      }
    : {
        ownerName: 'Owner Name', ownerPlaceholder: 'Your full name',
        businessName: 'Business Name', businessPlaceholder: 'Restaurant / Shop name',
        email: 'Email', phone: 'Phone', businessType: 'Business Type', city: 'City',
        address: 'Business Address', addressPlaceholder: 'Street, Neighborhood', password: 'Password',
        passwordPlaceholder: 'Min 8 characters', submit: 'Register My Business',
        show: 'Show or hide password',
      };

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
        const completion = await completeSignup(fbCred.user, result.role ?? 'vendor', result.status);
        if (completion.ok) {
          toast({ title: 'Business Registered!', description: 'Set up your menu to start receiving orders.' });
          router.push(completion.destination);
          return;
        }
      } catch {}

      toast({
        variant: 'destructive',
        title: fr ? 'Compte créé' : 'Account created',
        description: fr
          ? 'Votre compte existe, mais la session n’a pas pu démarrer. Réessayez dans un instant.'
          : 'Your account was created, but we could not start your session. Try again in a moment.',
      });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Signup Failed', description: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <RoleAuthShell role="vendor" type="signup">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">{copy.ownerName}</label>
            <AuthInput icon={User} placeholder={copy.ownerPlaceholder} error={errors.ownerName?.message} {...register('ownerName')} />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">{copy.businessName}</label>
            <AuthInput icon={Building} placeholder={copy.businessPlaceholder} error={errors.businessName?.message} {...register('businessName')} />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">{copy.email}</label>
            <AuthInput icon={Mail} type="email" placeholder="name@email.com" error={errors.email?.message} {...register('email')} />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">{copy.phone}</label>
            <AuthInput icon={Phone} type="tel" placeholder="+237 6XX XXX XXX" error={errors.phoneNumber?.message} {...register('phoneNumber')} />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">{copy.businessType}</label>
            <AuthSelect error={errors.businessType?.message} {...register('businessType')}>
              {VENDOR_BUSINESS_TYPES.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </AuthSelect>
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">{copy.city}</label>
            <AuthInput icon={MapPin} placeholder="Douala" error={errors.city?.message} {...register('city')} />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground">{copy.address}</label>
          <AuthInput icon={MapPin} placeholder={copy.addressPlaceholder} error={errors.address?.message} {...register('address')} />
        </div>

        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground">{copy.password}</label>
          <div className="relative">
            <AuthInput showPasswordRequirements icon={Lock} type={showPw ? 'text' : 'password'} placeholder={copy.passwordPlaceholder} error={errors.password?.message} {...register('password')} />
            <button type="button" onClick={() => setShowPw(v => !v)} aria-label={copy.show} className="absolute right-3.5 top-3 text-muted-foreground">
              {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <AuthButton loading={loading} color="#22c55e" type="submit">{copy.submit}</AuthButton>
      </form>
    </RoleAuthShell>
  );
}
