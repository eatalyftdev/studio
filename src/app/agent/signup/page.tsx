'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { completeSignup } from '@/lib/session-client';
import { useTranslation } from '@/lib/i18n';
import { firebaseAuth } from '@/lib/firebase/client';
import { useToast } from '@/hooks/use-toast';
import { RoleAuthShell, AuthInput, AuthButton } from '@/components/auth/RoleAuthShell';
import { User, Mail, Phone, Lock, MapPin, Truck, Eye, EyeOff, ChevronRight, ChevronLeft } from 'lucide-react';

const schema = z.object({
  fullName: z.string().min(3, 'Full name required'),
  email: z.string().email('Valid email required'),
  phoneNumber: z.string().min(9, 'Valid phone required'),
  password: z.string().min(8, 'Min 8 characters').regex(/[A-Z]/, 'Include uppercase').regex(/[0-9]/, 'Include a number'),
  vehicleType: z.string().min(1, 'Select transport type'),
  zone: z.string().min(2, 'Enter your operating zone'),
  city: z.string().min(2, 'City required'),
});

type FormValues = z.infer<typeof schema>;

const VEHICLE_TYPES = [
  { value: 'motorcycle', label: 'Motorcycle' },
  { value: 'bicycle', label: 'Bicycle' },
  { value: 'car', label: 'Car' },
  { value: 'on_foot', label: 'On foot' },
];

export default function AgentSignupPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [step, setStep] = useState(1);
  const { language } = useTranslation();
  const fr = language === 'fr';
  const copy = fr
    ? {
        step: 'Étape', of: 'sur', fullName: 'Nom complet', fullNamePlaceholder: 'Votre nom légal',
        email: 'E-mail', phone: 'Téléphone', password: 'Mot de passe',
        passwordPlaceholder: 'Créez un mot de passe fort', show: 'Afficher le mot de passe', hide: 'Masquer le mot de passe',
        continue: 'Continuer', transport: 'Type de transport', city: 'Ville', zone: 'Zone / quartier',
        zonePlaceholder: 'ex. Bonamoussadi', nextTitle: 'Prochaines étapes',
        nextBody: 'Notre équipe examine votre candidature sous 24 à 48 heures. Vous recevrez un e-mail dès son approbation, puis vous pourrez vous connecter et commencer à accepter des livraisons.',
        back: 'Retour', submit: 'Envoyer ma candidature',
        vehicles: [['motorcycle', 'Moto'], ['bicycle', 'Vélo'], ['car', 'Voiture'], ['on_foot', 'À pied']],
      }
    : {
        step: 'Step', of: 'of', fullName: 'Full name', fullNamePlaceholder: 'Your legal name',
        email: 'Email', phone: 'Phone', password: 'Password',
        passwordPlaceholder: 'Create a strong password', show: 'Show password', hide: 'Hide password',
        continue: 'Continue', transport: 'Transport type', city: 'City', zone: 'Zone / neighbourhood',
        zonePlaceholder: 'e.g. Bonamoussadi', nextTitle: 'What happens next',
        nextBody: 'Our team reviews your application within 24–48 hours. You will receive an email once approved, then you can sign in and start accepting deliveries.',
        back: 'Back', submit: 'Submit application',
        vehicles: [['motorcycle', 'Motorcycle'], ['bicycle', 'Bicycle'], ['car', 'Car'], ['on_foot', 'On foot']],
      };

  const { register, handleSubmit, trigger, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { vehicleType: 'motorcycle', city: 'Douala', zone: '' },
  });

  const nextStep = async () => {
    const valid = await trigger(['fullName', 'email', 'phoneNumber', 'password']);
    if (valid) setStep(2);
  };

  const onSubmit = async (data: FormValues) => {
    setLoading(true);
    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: 'agent',
          full_name: data.fullName,
          email: data.email,
          phone: data.phoneNumber,
          password: data.password,
          vehicle_type: data.vehicleType,
          zone: data.zone,
          city: data.city,
          station: data.city,
        }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Signup failed');

      try {
        const fbCred = await signInWithEmailAndPassword(firebaseAuth, data.email, data.password);
        const completion = await completeSignup(fbCred.user, result.role ?? 'agent', result.status);
        if (completion.ok) {
          toast({ title: 'Application submitted', description: 'Your courier profile is under review. We will notify you within 24–48 hours.' });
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
      toast({ variant: 'destructive', title: 'Signup failed', description: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <RoleAuthShell role="agent" type="signup">
      <div className="mb-6 flex items-center gap-2" aria-label={`${copy.step} ${step} ${copy.of} 2`}>
        {[1, 2].map((value) => (
          <React.Fragment key={value}>
            <span
              className={`grid size-7 place-items-center rounded-full border text-xs font-semibold ${
                step >= value
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border text-muted-foreground'
              }`}
            >
              {value}
            </span>
            {value < 2 && <span className={`h-px flex-1 ${step > value ? 'bg-primary' : 'bg-border'}`} />}
          </React.Fragment>
        ))}
        <span className="ms-2 text-xs text-muted-foreground">{copy.step} {step} {copy.of} 2</span>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        {step === 1 ? (
          <>
            <div className="space-y-1.5">
              <label htmlFor="agent-name" className="text-sm font-medium text-foreground">{copy.fullName}</label>
              <AuthInput id="agent-name" icon={User} autoComplete="name" placeholder={copy.fullNamePlaceholder} error={errors.fullName?.message} {...register('fullName')} />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="agent-email" className="text-sm font-medium text-foreground">{copy.email}</label>
                <AuthInput id="agent-email" icon={Mail} type="email" inputMode="email" autoComplete="email" placeholder="name@email.com" error={errors.email?.message} {...register('email')} />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="agent-phone" className="text-sm font-medium text-foreground">{copy.phone}</label>
                <AuthInput id="agent-phone" icon={Phone} type="tel" inputMode="tel" autoComplete="tel" placeholder="+237 6XX XXX XXX" error={errors.phoneNumber?.message} {...register('phoneNumber')} />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="agent-password" className="text-sm font-medium text-foreground">{copy.password}</label>
              <div className="relative">
                <AuthInput
                  id="agent-password"
                  icon={Lock}
                  showPasswordRequirements
                  type={showPw ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder={copy.passwordPlaceholder}
                  error={errors.password?.message}
                  className="pe-11"
                  {...register('password')}
                />
                <button
                  type="button"
                  onClick={() => setShowPw((value) => !value)}
                  aria-label={showPw ? copy.hide : copy.show}
                  aria-pressed={showPw}
                  className="absolute end-3.5 top-3 text-muted-foreground transition-colors hover:text-foreground"
                >
                  {showPw ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
                </button>
              </div>
            </div>

            <AuthButton type="button" onClick={nextStep}>
              {copy.continue}
              <ChevronRight className="size-4" aria-hidden="true" />
            </AuthButton>
          </>
        ) : (
          <>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium text-foreground">{copy.transport}</legend>
              <div className="grid grid-cols-2 gap-2">
                {VEHICLE_TYPES.map(({ value }, index) => (
                  <label
                    key={value}
                    className="flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-background/80 p-3 text-sm text-foreground transition-colors has-[:checked]:border-primary has-[:checked]:bg-primary/5"
                  >
                    <input type="radio" value={value} {...register('vehicleType')} className="sr-only" />
                    {copy.vehicles[index][1]}
                  </label>
                ))}
              </div>
              {errors.vehicleType && <p className="text-xs text-destructive">{errors.vehicleType.message}</p>}
            </fieldset>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="agent-city" className="text-sm font-medium text-foreground">{copy.city}</label>
                <AuthInput id="agent-city" icon={MapPin} placeholder="Douala" error={errors.city?.message} {...register('city')} />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="agent-zone" className="text-sm font-medium text-foreground">{copy.zone}</label>
                <AuthInput id="agent-zone" icon={Truck} placeholder={copy.zonePlaceholder} error={errors.zone?.message} {...register('zone')} />
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-background/80 p-4">
              <p className="text-xs font-medium text-foreground">{copy.nextTitle}</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{copy.nextBody}</p>
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex h-12 items-center gap-1.5 rounded-xl border border-border px-4 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
                {copy.back}
              </button>
              <AuthButton type="submit" loading={loading} className="flex-1">
                {copy.submit}
              </AuthButton>
            </div>
          </>
        )}
      </form>
    </RoleAuthShell>
  );
}
