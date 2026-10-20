'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { completeSignup } from '@/lib/session-client';
import { authApiError } from '@/lib/auth/auth-errors';
import { nannySignupSchema, type NannySignupValues } from '@/lib/auth/signup-schemas';
import { useTranslation } from '@/lib/i18n';
import { firebaseAuth } from '@/lib/firebase/client';
import { useToast } from '@/hooks/use-toast';
import { RoleAuthShell, AuthInput, AuthButton, AuthSelect } from '@/components/auth/RoleAuthShell';
import { User, Mail, Phone, Lock, MapPin, Eye, EyeOff } from 'lucide-react';
import Link from 'next/link';

type FormValues = NannySignupValues;

export default function NannySignupPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [showPw,  setShowPw]  = useState(false);
  const { language } = useTranslation();
  const fr = language === 'fr';
  const copy = fr
    ? {
        firstName: 'Prénom', firstNamePlaceholder: 'Prénom', lastName: 'Nom', lastNamePlaceholder: 'Nom',
        email: 'E-mail', phone: 'Téléphone', serviceType: 'Type de service', selectType: 'Choisir un type…',
        city: 'Ville', rate: 'Tarif horaire (FCFA)', ratePlaceholder: 'ex. 1500',
        password: 'Mot de passe', passwordPlaceholder: '8 caractères minimum',
        submit: 'Créer mon compte prestataire', show: 'Afficher ou masquer le mot de passe',
        services: [['nanny', 'Nounou / Garde d’enfants'], ['maid', 'Aide ménagère / Nettoyage'], ['cook', 'Cuisinier(ère) personnel(le)'], ['elderly_care', 'Aide aux personnes âgées'], ['babysitter', 'Baby-sitter']],
      }
    : {
        firstName: 'First Name', firstNamePlaceholder: 'First name', lastName: 'Last Name', lastNamePlaceholder: 'Last name',
        email: 'Email', phone: 'Phone', serviceType: 'Service Type', selectType: 'Select type...',
        city: 'City', rate: 'Hourly Rate (XAF)', ratePlaceholder: 'e.g. 1500',
        password: 'Password', passwordPlaceholder: 'Min 8 characters',
        submit: 'Create Caregiver Account', show: 'Show or hide password',
        services: [['nanny', 'Nanny / Childcare'], ['maid', 'Housemaid / Cleaner'], ['cook', 'Personal Cook'], ['elderly_care', 'Elderly Care'], ['babysitter', 'Babysitter']],
      };

  const schema = useMemo(() => nannySignupSchema(fr), [fr]);
  const { register, handleSubmit, clearErrors, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { city: 'Douala', ratePerHour: 1500 },
  });

  useEffect(() => { clearErrors(); }, [fr, clearErrors]);

  const onSubmit = async (data: FormValues) => {
    setLoading(true);
    try {
      const res = await fetch('/api/auth/signup', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role:          'nanny',
          full_name:     `${data.firstName} ${data.lastName}`,
          email:         data.email,
          phone:         data.phoneNumber,
          password:      data.password,
          service_type:  data.serviceType,
          rate_per_hour: data.ratePerHour,
          city:          data.city,
        }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Signup failed');

      try {
        const fbCred = await signInWithEmailAndPassword(firebaseAuth, data.email, data.password);
        const completion = await completeSignup(fbCred.user, result.role ?? 'nanny', result.status);
        if (completion.ok) {
          toast({ title: 'Welcome!', description: 'Your caregiver profile is ready.' });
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
      toast({ variant: 'destructive', title: fr ? 'Inscription échouée' : 'Signup failed', description: authApiError(err?.message, fr) });
    } finally {
      setLoading(false);
    }
  };

  return (
    <RoleAuthShell role="nanny" type="signup">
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
            <label className="text-sm font-medium text-foreground">{copy.serviceType}</label>
            <AuthSelect error={errors.serviceType?.message} {...register('serviceType')}>
              <option value="">{copy.selectType}</option>
              {copy.services.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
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

        <AuthButton loading={loading} color="#ec4899" type="submit">{copy.submit}</AuthButton>
      </form>
    </RoleAuthShell>
  );
}
