'use client';

import React, { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { signInWithEmailAndPassword, signOut as firebaseSignOut, getIdToken } from 'firebase/auth';
import { firebaseAuth } from '@/lib/firebase/client';
import { getDashboardForRole, type EatalyftRole } from '@/lib/auth/role-config';
import { useTranslation } from '@/lib/i18n';
import { Eye, EyeOff, Mail, Lock } from 'lucide-react';
import { RoleAuthShell, AuthInput, AuthButton } from './RoleAuthShell';

export interface LoginFormProps {
  role: EatalyftRole;
  title?: string;
  logoSrc?: string;
  accentColor?: string;
}

const FIREBASE_ERROR_MAP: Record<string, string> = {
  'auth/user-not-found': 'No account found with this email.',
  'auth/wrong-password': 'Incorrect password.',
  'auth/invalid-credential': 'Invalid email or password.',
  'auth/too-many-requests': 'Too many attempts. Please try again later.',
  'auth/user-disabled': 'This account has been suspended. Contact support.',
  'auth/network-request-failed': 'Network error — check your connection.',
  'auth/invalid-email': 'Please enter a valid email address.',
};

function mapFirebaseError(code: string | undefined): string {
  return FIREBASE_ERROR_MAP[code ?? ''] ?? 'Login failed. Please try again.';
}

export default function LoginForm({ role, title }: LoginFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { language } = useTranslation();
  const isFr = language === 'fr';
  const redirectTo = searchParams?.get('redirect') ?? null;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const copy = isFr
    ? {
        email: 'Adresse e-mail',
        emailPlaceholder: 'nom@exemple.com',
        password: 'Mot de passe',
        passwordPlaceholder: 'Votre mot de passe',
        forgot: 'Mot de passe oublié ?',
        signIn: 'Se connecter',
        fillAll: 'Veuillez remplir tous les champs.',
        showPassword: 'Afficher ou masquer le mot de passe',
        mismatch: 'Ce compte est enregistré avec un autre rôle. Utilisez le portail correspondant.',
      }
    : {
        email: 'Email address',
        emailPlaceholder: 'name@example.com',
        password: 'Password',
        passwordPlaceholder: 'Your password',
        forgot: 'Forgot password?',
        signIn: 'Sign in',
        fillAll: 'Please fill in all fields.',
        showPassword: 'Show or hide password',
        mismatch: 'This account belongs to a different portal. Use the correct login page.',
      };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!email.trim() || !password) {
      setError(copy.fillAll);
      return;
    }
    setError('');
    setLoading(true);

    try {
      const credential = await signInWithEmailAndPassword(firebaseAuth, email.trim().toLowerCase(), password);
      const idToken = await getIdToken(credential.user, true);

      const sessionRes = await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });

      if (!sessionRes.ok) {
        await firebaseSignOut(firebaseAuth);
        const body = await sessionRes.json().catch(() => ({}));
        setError(body.detail ?? 'Session creation failed. Please try again.');
        return;
      }

      const { role: sessionRole } = await sessionRes.json();
      const adminRoles = ['admin', 'superadmin', 'super_admin', 'accountant', 'support'];
      const sessionIsAdmin = adminRoles.includes(sessionRole ?? '');
      const expectedIsAdmin = adminRoles.includes(role);

      if (sessionRole !== role && !(sessionIsAdmin && expectedIsAdmin)) {
        await firebaseSignOut(firebaseAuth);
        await fetch('/api/auth/session', { method: 'DELETE' });
        setError(copy.mismatch);
        return;
      }

      const dashboard = getDashboardForRole(sessionRole ?? role);
      const destination =
        redirectTo && redirectTo.startsWith('/') && !redirectTo.startsWith('//') ? redirectTo : dashboard;
      router.replace(destination);
    } catch (err: any) {
      setError(mapFirebaseError(err?.code));
    } finally {
      setLoading(false);
    }
  };

  return (
    <RoleAuthShell role={role} type="login" title={title}>
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="space-y-1.5">
          <label htmlFor="login-email" className="text-sm font-medium text-foreground">
            {copy.email}
          </label>
          <AuthInput
            id="login-email"
            type="email"
            icon={Mail}
            placeholder={copy.emailPlaceholder}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            inputMode="email"
            required
            disabled={loading}
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="login-password" className="text-sm font-medium text-foreground">
              {copy.password}
            </label>
            <a
              href="/forgot-password"
              className="text-xs font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
            >
              {copy.forgot}
            </a>
          </div>
          <div className="relative">
            <AuthInput
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              icon={Lock}
              placeholder={copy.passwordPlaceholder}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              required
              disabled={loading}
              className="pe-11"
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={copy.showPassword}
              aria-pressed={showPassword}
              className="absolute end-3.5 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {showPassword ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
            </button>
          </div>
        </div>

        {error && (
          <div role="alert" aria-live="polite" className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3">
            <p className="text-sm text-destructive">{error}</p>
          </div>
        )}

        <AuthButton type="submit" loading={loading}>
          {copy.signIn}
        </AuthButton>
      </form>
    </RoleAuthShell>
  );
}
