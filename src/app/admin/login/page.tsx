'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { signInWithEmailAndPassword, signOut as firebaseSignOut, getIdToken } from 'firebase/auth';
import { firebaseAuth } from '@/lib/firebase/client';
import { Mail, Lock, Eye, EyeOff } from 'lucide-react';
import LoadingSpinner from '@/components/loading-spinner';
import { RoleAuthShell, AuthInput, AuthButton } from '@/components/auth/RoleAuthShell';
import { useTranslation } from '@/lib/i18n';

const ADMIN_ROLES = new Set(['admin', 'superadmin', 'super_admin', 'superAdmin', 'accountant', 'support']);
const ADMIN_DASHBOARD = '/admin/dashboard';

function AdminLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = searchParams.get('redirect') ?? ADMIN_DASHBOARD;
  const { language } = useTranslation();
  const isFr = language === 'fr';
  const copy = isFr
    ? {
        title: 'Console administrateur',
        subtitle: 'Accès réservé aux administrateurs EataLyft autorisés.',
        email: 'Adresse e-mail',
        password: 'Mot de passe',
        passwordPlaceholder: 'Saisissez votre mot de passe',
        submit: 'Se connecter à la console',
        note: 'Personnel autorisé uniquement',
        show: 'Afficher le mot de passe',
        hide: 'Masquer le mot de passe',
        fill: 'Veuillez remplir tous les champs.',
        session: 'La session n’a pas pu être créée. Réessayez.',
        denied: 'Accès refusé. Ce portail est réservé aux administrateurs.',
        invalid: 'E-mail ou mot de passe incorrect.',
        tooMany: 'Trop de tentatives. Réessayez plus tard.',
        disabled: 'Compte suspendu. Contactez le support.',
        network: 'Erreur réseau. Vérifiez votre connexion.',
        failed: 'Connexion impossible. Réessayez.',
      }
    : {
        title: 'Admin console',
        subtitle: 'Restricted access for authorised EataLyft administrators.',
        email: 'Email address',
        password: 'Password',
        passwordPlaceholder: 'Enter your password',
        submit: 'Sign in to admin console',
        note: 'Authorised personnel only',
        show: 'Show password',
        hide: 'Hide password',
        fill: 'Please fill in all fields.',
        session: 'Session creation failed. Please try again.',
        denied: 'Access denied. This portal is for administrators only.',
        invalid: 'Incorrect email or password.',
        tooMany: 'Too many attempts. Please try again later.',
        disabled: 'Account suspended. Contact support.',
        network: 'Network error. Check your connection.',
        failed: 'Login failed. Please try again.',
      };

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const keys = ['supabase.auth.token', 'sb-access-token', 'sb-refresh-token'];
    keys.forEach((key) => {
      try { localStorage.removeItem(key); } catch {}
      try { sessionStorage.removeItem(key); } catch {}
    });
  }, []);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!email || !password) {
      setError(copy.fill);
      return;
    }
    setError('');
    setLoading(true);

    try {
      const credential = await signInWithEmailAndPassword(firebaseAuth, email.trim().toLowerCase(), password);
      const idToken = await getIdToken(credential.user, true);

      let sessionErrorMsg = '';
      const res = await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken, role: 'admin' }),
      });

      if (!res.ok) {
        await firebaseSignOut(firebaseAuth);
        const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        console.error('[admin/login] /api/auth/session failed:', res.status, body);
        throw new Error(String(body?.message || body?.error || 'Session creation failed. Please try again.'));
      }
      if (!res.ok) {
        console.error('[admin/login] /api/auth/session error:', res.status, body);
        throw new Error(String(body?.message || body?.error || 'Session creation failed. Please try again.'));
      }
        sessionErrorMsg = String(body?.message || body?.error || '');
        if (!res.ok) console.error('[admin/login] /api/auth/session failed:', res.status, body);
        setError(body.detail || copy.session);
        return;
      }

      const { role, mustChangePassword } = await res.json();

      if (!ADMIN_ROLES.has(role)) {
        await firebaseSignOut(firebaseAuth);
        await fetch('/api/auth/session', { method: 'DELETE' });
        setError(copy.denied);
        return;
      }

      if (mustChangePassword) {
        router.replace('/admin/change-password');
        return;
      }

      const destination = redirectTo.startsWith('/admin') && !redirectTo.startsWith('//') ? redirectTo : ADMIN_DASHBOARD;
      router.replace(destination);
    } catch (err: any) {
      const code = err?.code as string | undefined;
      setError(
        code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found'
          ? copy.invalid
          : code === 'auth/too-many-requests'
          ? copy.tooMany
          : code === 'auth/user-disabled'
          ? copy.disabled
          : code === 'auth/network-request-failed'
          ? copy.network
          : copy.failed,
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <RoleAuthShell
      role="admin"
      type="login"
      title={copy.title}
      subtitle={copy.subtitle}
    >
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <div className="space-y-1.5">
          <label htmlFor="admin-email" className="text-sm font-medium text-foreground">{copy.email}</label>
          <AuthInput
            id="admin-email"
            type="email"
            icon={Mail}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="admin@eatalyft.cm"
            autoComplete="email"
            inputMode="email"
            required
            disabled={loading}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="admin-password" className="text-sm font-medium text-foreground">{copy.password}</label>
          <div className="relative">
            <AuthInput
              id="admin-password"
              type={showPassword ? 'text' : 'password'}
              icon={Lock}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={copy.passwordPlaceholder}
              autoComplete="current-password"
              required
              disabled={loading}
              className="pe-11"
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

        {error && (
          <div role="alert" aria-live="polite" className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3">
            <p className="text-sm text-destructive">{error}</p>
          </div>
        )}

        <AuthButton type="submit" loading={loading}>
          {copy.submit}
        </AuthButton>

        <p className="text-center text-xs text-muted-foreground">{copy.note}</p>
      </form>
    </RoleAuthShell>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <AdminLoginForm />
    </Suspense>
  );
}