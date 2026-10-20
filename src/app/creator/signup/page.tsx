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
import { RoleAuthShell, AuthInput, AuthSelect, AuthButton } from '@/components/auth/RoleAuthShell';
import { User, Mail, Lock, Eye, EyeOff } from 'lucide-react';

const formSchema = z.object({
  fullName: z.string().min(3, 'Full name is required'),
  email: z.string().email('Please enter a valid email.'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
  handle: z.string().min(2, 'Social handle is required'),
  platform: z.string().min(1, 'Primary platform is required'),
});

type CreatorFormValue = z.infer<typeof formSchema>;

export default function CreatorSignupPage() {
  const router = useRouter();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const { language } = useTranslation();
  const fr = language === 'fr';
  const copy = fr
    ? {
        fullName: 'Nom complet', fullNamePlaceholder: 'Votre nom légal', handle: 'Identifiant social',
        platform: 'Plateforme principale', email: 'Adresse e-mail', password: 'Mot de passe',
        passwordPlaceholder: 'Créez un mot de passe fort', submit: 'Postuler comme créateur',
        show: 'Afficher le mot de passe', hide: 'Masquer le mot de passe',
      }
    : {
        fullName: 'Full name', fullNamePlaceholder: 'Your legal name', handle: 'Social handle',
        platform: 'Primary platform', email: 'Email address', password: 'Password',
        passwordPlaceholder: 'Create a strong password', submit: 'Apply as creator',
        show: 'Show password', hide: 'Hide password',
      };

  const form = useForm<CreatorFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      handle: '',
      platform: 'instagram',
    },
  });

  const errors = form.formState.errors;

  const onSubmit = async (data: CreatorFormValue) => {
    setLoading(true);
    if (!firestore) {
      toast({ variant: 'destructive', title: 'Service unavailable', description: 'Firebase is not initialized.' });
      setLoading(false);
      return;
    }

    try {
      const cred = await createUserWithEmailAndPassword(firebaseAuth, data.email, data.password);
      await updateProfile(cred.user, { displayName: data.fullName });
      const userId = cred.user.uid;

      const [userPub, walletPub, creatorPub] = await Promise.all([
        generatePublicIdClient(firestore, 'user'),
        generatePublicIdClient(firestore, 'wallet'),
        generatePublicIdClient(firestore, 'creator'),
      ]);

      const batch = writeBatch(firestore);

      batch.set(doc(firestore, 'users', userId), {
        uid: userId,
        publicId: userPub,
        role: 'creator',
        active: true,
        fullName: data.fullName,
        email: data.email,
        createdAt: serverTimestamp(),
      });

      batch.set(doc(firestore, 'wallets', userId), {
        uid: userId,
        publicId: walletPub,
        role: 'creator',
        balance: 0,
        currency: 'XAF',
        status: 'active',
        createdAt: serverTimestamp(),
      });

      batch.set(doc(firestore, 'creators', userId), {
        id: userId,
        publicId: creatorPub,
        fullName: data.fullName,
        email: data.email,
        handle: data.handle,
        platform: data.platform,
        status: 'pending_approval',
        createdAt: serverTimestamp(),
      });

      await batch.commit();

      const completion = await completeSignup(cred.user, 'creator', 'pending_approval');
      if (!completion.ok) {
        toast({
          variant: 'destructive',
          title: 'Account created',
          description: 'Your creator profile was created, but we could not start your session. Please sign in.',
        });
        router.replace('/creator/login');
        return;
      }

      toast({ title: 'Application sent', description: 'Your creator application is under review.' });
      router.replace(completion.destination);
    } catch (error) {
      toast({ variant: 'destructive', title: 'Error', description: (error as Error).message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <RoleAuthShell role="creator" type="signup">
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5" noValidate>
        <div className="space-y-1.5">
          <label htmlFor="creator-name" className="text-sm font-medium text-foreground">{copy.fullName}</label>
          <AuthInput id="creator-name" icon={User} autoComplete="name" placeholder={copy.fullNamePlaceholder} error={errors.fullName?.message} {...form.register('fullName')} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="creator-handle" className="text-sm font-medium text-foreground">{copy.handle}</label>
            <AuthInput id="creator-handle" placeholder="@username" error={errors.handle?.message} {...form.register('handle')} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="creator-platform" className="text-sm font-medium text-foreground">{copy.platform}</label>
            <AuthSelect id="creator-platform" error={errors.platform?.message} {...form.register('platform')}>
              <option value="instagram">Instagram</option>
              <option value="youtube">YouTube</option>
              <option value="twitter">X (Twitter)</option>
              <option value="tiktok">TikTok</option>
            </AuthSelect>
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="creator-email" className="text-sm font-medium text-foreground">{copy.email}</label>
          <AuthInput id="creator-email" icon={Mail} type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" error={errors.email?.message} {...form.register('email')} />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="creator-password" className="text-sm font-medium text-foreground">{copy.password}</label>
          <div className="relative">
            <AuthInput
              id="creator-password"
              icon={Lock}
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
              className="absolute end-3.5 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
            >
              {showPassword ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
            </button>
          </div>
        </div>

        <AuthButton type="submit" loading={loading}>
          {copy.submit}
        </AuthButton>
      </form>
    </RoleAuthShell>
  );
}
