'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { doc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';

import { generatePublicIdClient } from '@/lib/public-id-client';
import { useFirestore } from '@/firebase';
import { firebaseAuth } from '@/lib/firebase/client';
import { completeSignup } from '@/lib/session-client';
import { useTranslation } from '@/lib/i18n';
import { useToast } from '@/hooks/use-toast';
import { RoleAuthShell, AuthInput, AuthButton } from '@/components/auth/RoleAuthShell';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Building, Phone, Mail, Lock, Users, MapPin, Eye, EyeOff, ShieldCheck } from 'lucide-react';

const CITIES = [
  'Douala', 'Yaoundé', 'Bamenda', 'Bafoussam', 'Garoua', 'Maroua',
  'Ngaoundéré', 'Bertoua', 'Ebolowa', 'Buea', 'Kribi', 'Limbe',
  'Dschang', 'Foumban', 'Kousseri', 'Edéa', 'Kumbo', 'Nkongsamba', 'Tiko', 'Mbalmayo',
];

const formSchema = z.object({
  agencyName: z.string().min(2, 'Agency name is required'),
  managerName: z.string().min(3, 'Manager name is required'),
  email: z.string().email('Please enter a valid email.'),
  phoneNumber: z.string().min(9, 'Valid phone number is required'),
  headOffice: z.string().min(5, 'Head office location is required'),
  country: z.string().min(1, 'Country is required'),
  cities: z.array(z.string()).min(1, 'Select at least one operating city'),
  fleet: z.object({
    bus75: z.coerce.number().min(0).default(0),
    bus65: z.coerce.number().min(0).default(0),
    bus50: z.coerce.number().min(0).default(0),
    bus30: z.coerce.number().min(0).default(0),
    bus18: z.coerce.number().min(0).default(0),
  }),
  password: z.string()
    .min(8, 'Password must be at least 8 characters.')
    .regex(/[a-z]/, 'Include a lowercase letter.')
    .regex(/[A-Z]/, 'Include an uppercase letter.')
    .regex(/[0-9]/, 'Include a number.'),
});

type AgencyFormValue = z.infer<typeof formSchema>;

const FLEET_TYPES = ['bus75', 'bus65', 'bus50', 'bus30', 'bus18'] as const;
const FLEET_LABELS: Record<(typeof FLEET_TYPES)[number], string> = {
  bus75: '75 seats',
  bus65: '65 seats',
  bus50: '50 seats',
  bus30: '30 seats',
  bus18: '18 seats',
};

export default function AgencySignupPage() {
  const router = useRouter();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const { language } = useTranslation();
  const fr = language === 'fr';
  const copy = fr
    ? {
        agencyName: 'Nom de l’agence', agencyPlaceholder: 'Inter-City Express',
        managerName: 'Nom du responsable', managerPlaceholder: 'Nom légal complet',
        email: 'E-mail professionnel', phone: 'Numéro de téléphone',
        office: 'Siège social', officePlaceholder: 'Rue, quartier, ville',
        cities: 'Villes desservies', selected: 'sélectionnée(s)', fleet: 'Taille de la flotte',
        optional: '(facultatif)', password: 'Mot de passe', passwordPlaceholder: 'Créez un mot de passe fort',
        show: 'Afficher le mot de passe', hide: 'Masquer le mot de passe',
        review: 'Les comptes agence sont vérifiés avant activation. Nous pouvons vous contacter pour confirmer votre flotte et vos villes desservies.',
        submit: 'Créer mon compte agence', seats: 'places',
      }
    : {
        agencyName: 'Agency name', agencyPlaceholder: 'Inter-City Express',
        managerName: 'Manager name', managerPlaceholder: 'Legal full name',
        email: 'Work email', phone: 'Phone number',
        office: 'Head office', officePlaceholder: 'Street, neighbourhood, city',
        cities: 'Operating cities', selected: 'selected', fleet: 'Fleet size',
        optional: '(optional)', password: 'Password', passwordPlaceholder: 'Create a strong password',
        show: 'Show password', hide: 'Hide password',
        review: 'Agency accounts are reviewed before activation. We may contact you to verify your fleet and operating cities.',
        submit: 'Create agency account', seats: 'seats',
      };

  const form = useForm<AgencyFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      agencyName: '',
      managerName: '',
      email: '',
      phoneNumber: '',
      headOffice: '',
      country: 'Cameroon',
      cities: [],
      fleet: { bus75: 0, bus65: 0, bus50: 0, bus30: 0, bus18: 0 },
      password: '',
    },
  });

  const selectedCities = form.watch('cities');
  const errors = form.formState.errors;

  const onSubmit = async (data: AgencyFormValue) => {
    setLoading(true);
    if (!firestore) {
      toast({ variant: 'destructive', title: 'Service unavailable', description: 'Firebase is not initialized.' });
      setLoading(false);
      return;
    }

    try {
      const cred = await createUserWithEmailAndPassword(firebaseAuth, data.email, data.password);
      await updateProfile(cred.user, { displayName: data.managerName });
      const userId = cred.user.uid;

      const [firstName = 'Agency', ...lastNameParts] = data.managerName.split(' ');
      const lastName = lastNameParts.join(' ') || 'Manager';

      const [userPub, walletPub, agencyPub] = await Promise.all([
        generatePublicIdClient(firestore, 'user'),
        generatePublicIdClient(firestore, 'wallet'),
        generatePublicIdClient(firestore, 'agency'),
      ]);

      const batch = writeBatch(firestore);

      batch.set(doc(firestore, 'agency_managers', userId), {
        uid: userId,
        id: userId,
        publicId: userPub,
        role: 'agency_manager',
        active: true,
        firstName,
        lastName,
        email: data.email,
        phoneNumber: data.phoneNumber,
        managedAgencyId: userId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(firestore, 'wallets', userId), {
        uid: userId,
        id: userId,
        publicId: walletPub,
        role: 'agency',
        balance: 0,
        points: 0,
        currency: 'XAF',
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(firestore, 'agencies', userId), {
        id: userId,
        publicId: agencyPub,
        name: data.agencyName,
        managerId: userId,
        email: data.email,
        phoneNumber: data.phoneNumber,
        headOffice: data.headOffice,
        country: data.country,
        operatingCities: data.cities,
        status: 'pending',
        isVerified: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(firestore, 'fleet', userId), {
        id: userId,
        ...data.fleet,
        updatedAt: serverTimestamp(),
      });

      await batch.commit();

      const completion = await completeSignup(cred.user, 'agency', 'pending');
      if (!completion.ok) {
        toast({
          variant: 'destructive',
          title: 'Account created',
          description: 'Your agency was created, but we could not start your session. Please sign in.',
        });
        router.replace('/agency/login');
        return;
      }

      toast({
        title: 'Agency application received',
        description: 'Your transport account is now under review.',
      });
      router.replace(completion.destination);
    } catch (error) {
      toast({ title: 'Error', description: (error as Error).message, variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <RoleAuthShell role="agency" type="signup">
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="agency-name" className="text-sm font-medium text-foreground">{copy.agencyName}</label>
            <AuthInput id="agency-name" icon={Building} placeholder={copy.agencyPlaceholder} error={errors.agencyName?.message} {...form.register('agencyName')} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="manager-name" className="text-sm font-medium text-foreground">{copy.managerName}</label>
            <AuthInput id="manager-name" icon={Users} placeholder={copy.managerPlaceholder} error={errors.managerName?.message} {...form.register('managerName')} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="agency-email" className="text-sm font-medium text-foreground">{copy.email}</label>
            <AuthInput id="agency-email" icon={Mail} type="email" inputMode="email" autoComplete="email" placeholder="fleet@agency.cm" error={errors.email?.message} {...form.register('email')} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="agency-phone" className="text-sm font-medium text-foreground">{copy.phone}</label>
            <AuthInput id="agency-phone" icon={Phone} type="tel" inputMode="tel" autoComplete="tel" placeholder="+237 6XX XXX XXX" error={errors.phoneNumber?.message} {...form.register('phoneNumber')} />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="agency-office" className="text-sm font-medium text-foreground">{copy.office}</label>
          <AuthInput id="agency-office" icon={MapPin} placeholder={copy.officePlaceholder} error={errors.headOffice?.message} {...form.register('headOffice')} />
        </div>

        <fieldset className="rounded-2xl border border-border bg-background/80 p-4">
          <div className="flex items-center justify-between gap-3">
            <legend className="text-sm font-medium text-foreground">{copy.cities}</legend>
            <span className="text-xs text-muted-foreground">{selectedCities.length} {copy.selected}</span>
          </div>
          <ScrollArea className="mt-3 h-40">
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 pe-3">
              {CITIES.map((city) => {
                const checked = selectedCities.includes(city);
                return (
                  <label key={city} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 text-sm text-foreground hover:bg-muted/60">
                    <Checkbox
                      className="min-h-0"
                      checked={checked}
                      onCheckedChange={(next) => {
                        const current = form.getValues('cities');
                        form.setValue(
                          'cities',
                          next ? [...current, city] : current.filter((value) => value !== city),
                          { shouldValidate: true },
                        );
                      }}
                    />
                    {city}
                  </label>
                );
              })}
            </div>
          </ScrollArea>
          {errors.cities?.message && <p className="mt-2 text-xs text-destructive">{errors.cities.message}</p>}
        </fieldset>

        <fieldset className="rounded-2xl border border-border bg-background/80 p-4">
          <legend className="text-sm font-medium text-foreground">{copy.fleet} <span className="font-normal text-muted-foreground">{copy.optional}</span></legend>
          <div className="mt-3 grid grid-cols-5 gap-2">
            {FLEET_TYPES.map((type) => (
              <div key={type} className="space-y-1.5">
                <label htmlFor={`fleet-${type}`} className="block text-center text-[11px] text-muted-foreground">
                  {FLEET_LABELS[type].replace('seats', copy.seats)}
                </label>
                <input
                  id={`fleet-${type}`}
                  type="number"
                  min={0}
                  inputMode="numeric"
                  className="h-11 w-full rounded-lg border border-border bg-background text-center text-sm text-foreground outline-none focus:border-ring focus:ring-2 focus:ring-ring/25"
                  {...form.register(`fleet.${type}` as const)}
                />
              </div>
            ))}
          </div>
        </fieldset>

        <div className="space-y-1.5">
          <label htmlFor="agency-password" className="text-sm font-medium text-foreground">{copy.password}</label>
          <div className="relative">
            <AuthInput
              id="agency-password"
              icon={Lock}
              showPasswordRequirements
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder={copy.passwordPlaceholder}
              error={errors.password?.message}
              className="pe-11"
              {...form.register('password')}
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? copy.hide : copy.show}
              aria-pressed={showPassword}
              className="absolute end-3.5 top-3 text-muted-foreground transition-colors hover:text-foreground"
            >
              {showPassword ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
            </button>
          </div>
        </div>

        <div className="flex items-start gap-3 rounded-2xl border border-border bg-background/80 p-4">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
          <p className="text-xs leading-5 text-muted-foreground">
            {copy.review}
          </p>
        </div>

        <AuthButton type="submit" loading={loading}>
          {copy.submit}
        </AuthButton>
      </form>
    </RoleAuthShell>
  );
}
