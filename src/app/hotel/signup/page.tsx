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
  const { language } = useTranslation();
  const fr = language === 'fr';
  const copy = fr
    ? {
        managerName: 'Nom du responsable', managerPlaceholder: 'Votre nom complet',
        hotelName: 'Nom de l’hôtel / établissement', hotelPlaceholder: 'Grand Hôtel Douala',
        email: 'E-mail', phone: 'Téléphone', category: 'Catégorie', totalRooms: 'Nombre de chambres',
        city: 'Ville', address: 'Adresse', addressPlaceholder: 'Rue, quartier',
        password: 'Mot de passe', passwordPlaceholder: '8 caractères minimum',
        submit: 'Enregistrer mon établissement', show: 'Afficher ou masquer le mot de passe',
        categories: ['Budget (1★)', 'Économique (2★)', 'Standard (3★)', 'Supérieur (4★)', 'Luxe (5★)', 'Maison d’hôtes', 'Appartement meublé'],
      }
    : {
        managerName: 'Manager Name', managerPlaceholder: 'Your full name',
        hotelName: 'Hotel / Property Name', hotelPlaceholder: 'Grand Hotel Douala',
        email: 'Email', phone: 'Phone', category: 'Category', totalRooms: 'Total Rooms',
        city: 'City', address: 'Address', addressPlaceholder: 'Street, Neighborhood',
        password: 'Password', passwordPlaceholder: 'Min 8 characters',
        submit: 'Register My Property', show: 'Show or hide password',
        categories: ['Budget (1★)', 'Economy (2★)', 'Standard (3★)', 'Superior (4★)', 'Luxury (5★)', 'Guesthouse', 'Serviced Apartment'],
      };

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
        const completion = await completeSignup(fbCred.user, result.role ?? 'hotel', result.status);
        if (completion.ok) {
          toast({ title: 'Hotel Registered!', description: 'Welcome to EataLyft Hospitality.' });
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
    <RoleAuthShell role="hotel" type="signup">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">{copy.managerName}</label>
            <AuthInput icon={User} placeholder={copy.managerPlaceholder} error={errors.managerName?.message} {...register('managerName')} />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">{copy.hotelName}</label>
            <AuthInput icon={Building} placeholder={copy.hotelPlaceholder} error={errors.hotelName?.message} {...register('hotelName')} />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">{copy.email}</label>
            <AuthInput icon={Mail} type="email" placeholder="hotel@email.com" error={errors.email?.message} {...register('email')} />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">{copy.phone}</label>
            <AuthInput icon={Phone} type="tel" placeholder="+237 6XX XXX XXX" error={errors.phoneNumber?.message} {...register('phoneNumber')} />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">{copy.category}</label>
            <AuthSelect error={errors.hotelCategory?.message} {...register('hotelCategory')}>
              {copy.categories.map((label, index) => (
                <option key={label} value={['budget', '2_star', '3_star', '4_star', '5_star', 'guesthouse', 'apartment'][index]}>{label}</option>
              ))}
            </AuthSelect>
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">{copy.totalRooms}</label>
            <AuthInput icon={BedDouble} type="number" placeholder="10" error={errors.totalRooms?.message} {...register('totalRooms')} />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">{copy.city}</label>
            <AuthInput icon={MapPin} placeholder="Douala" error={errors.city?.message} {...register('city')} />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">{copy.address}</label>
            <AuthInput placeholder={copy.addressPlaceholder} error={errors.address?.message} {...register('address')} />
          </div>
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

        <AuthButton loading={loading} color="#a855f7" type="submit">{copy.submit}</AuthButton>
      </form>
    </RoleAuthShell>
  );
}
