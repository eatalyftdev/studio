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
  const { language } = useTranslation();
  const fr = language === 'fr';
  const copy = fr
    ? {
        firstName: 'Prénom', firstNamePlaceholder: 'Prénom', lastName: 'Nom', lastNamePlaceholder: 'Nom',
        email: 'E-mail', phone: 'Téléphone', specialty: 'Spécialité', selectSpecialty: 'Choisir une spécialité…',
        city: 'Ville', rate: 'Tarif horaire (FCFA)', ratePlaceholder: 'ex. 2000',
        password: 'Mot de passe', passwordPlaceholder: '8 caractères minimum',
        submit: 'Créer mon compte artisan', show: 'Afficher ou masquer le mot de passe',
        specialties: ['Plomberie', 'Électricité', 'Peinture', 'Menuiserie', 'Carrelage', 'Réparation de climatisation', 'Réparations générales', 'Soudure', 'Maçonnerie', 'Nettoyage'],
      }
    : {
        firstName: 'First Name', firstNamePlaceholder: 'First name', lastName: 'Last Name', lastNamePlaceholder: 'Last name',
        email: 'Email', phone: 'Phone', specialty: 'Specialty', selectSpecialty: 'Select specialty...',
        city: 'City', rate: 'Hourly Rate (XAF)', ratePlaceholder: 'e.g. 2000',
        password: 'Password', passwordPlaceholder: 'Min 8 characters',
        submit: 'Create Handyman Account', show: 'Show or hide password',
        specialties: SPECIALTIES,
      };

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
        const completion = await completeSignup(fbCred.user, result.role ?? 'handyman', result.status);
        if (completion.ok) {
          toast({ title: 'Welcome!', description: 'Your handyman profile is ready.' });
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
    <RoleAuthShell role="handyman" type="signup">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">{copy.firstName}</label>
            <AuthInput icon={User} placeholder={copy.firstNamePlaceholder} error={errors.firstName?.message} {...register('firstName')} />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">{copy.lastName}</label>
            <AuthInput placeholder={copy.lastNamePlaceholder} error={errors.lastName?.message} {...register('lastName')} />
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
            <label className="text-sm font-medium text-foreground">{copy.specialty}</label>
            <AuthSelect error={errors.specialty?.message} {...register('specialty')}>
              <option value="">{copy.selectSpecialty}</option>
              {SPECIALTIES.map((value, index) => <option key={value} value={value}>{copy.specialties[index]}</option>)}
            </AuthSelect>
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">{copy.city}</label>
            <AuthInput icon={MapPin} placeholder="Douala" error={errors.city?.message} {...register('city')} />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground">{copy.rate}</label>
          <AuthInput type="number" placeholder={copy.ratePlaceholder} error={errors.ratePerHour?.message} {...register('ratePerHour')} />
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

        <AuthButton loading={loading} color="#eab308" type="submit" className="text-gray-950">{copy.submit}</AuthButton>
      </form>
    </RoleAuthShell>
  );
}
