'use client';

import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { useRole } from '@/lib/subdomainContext';
import { safeRedirectTarget } from '@/lib/auth/password';
import { sendPasswordReset } from '@/services/auth.service';
import { useLogin } from '@/hooks/useLogin';
import { useTranslation } from '@/lib/i18n';
import { RoleAuthShell, ROLE_AUTH_CONFIG, AuthInput, AuthButton } from './RoleAuthShell';
import { Mail, Lock, Eye, EyeOff, ArrowLeft, CheckCircle2 } from 'lucide-react';

const PORTAL_ALLOWED_ROLES: Record<string, string[]> = {
  admin: ['superadmin', 'admin', 'accountant'],
  dispatch: ['dispatch', 'superadmin'],
  vendor: ['vendor'],
  driver: ['driver'],
  agent: ['agent'],
  influencer: ['influencer', 'creator'],
  creator: ['creator', 'influencer'],
  sub_agent: ['sub_agent'],
  handyman: ['handyman'],
  nanny: ['nanny'],
  hotel: ['hotel', 'hotel_manager'],
  agency: ['agency', 'agency_manager'],
  station: ['sub_agent'],
  realtor: ['realtor', 'owner'],
  ledger: ['ledger', 'accountant'],
  user: ['customer', 'user'],
  customer: ['customer', 'user'],
  shop: ['shop'],
};

export function SubdomainLogin({
  roleKey: roleKeyProp,
  title,
  subtitle,
  heroImage,
  heroImageAlt,
}: {
  roleKey?: string;
  title?: string;
  subtitle?: string;
  heroImage?: string;
  heroImageAlt?: string;
} = {}) {
  const roleCtx = useRole();
  const { language } = useTranslation();
  const isFr = language === 'fr';

  const roleKey = roleKeyProp ?? roleCtx?.key ?? 'user';
  const config = ROLE_AUTH_CONFIG[roleKey] ?? ROLE_AUTH_CONFIG.user;
  const allowedRoles = PORTAL_ALLOWED_ROLES[roleKey] ?? [];

  const searchParams = useSearchParams();
  const redirectTo = safeRedirectTarget(searchParams?.get('redirect'));
  const { login, loading, error: loginError, setError: setLoginError } = useLogin({
    allowedRoles,
    redirectTo,
  });

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (loginError) setError(loginError);
  }, [loginError]);

  const [showReset, setShowReset] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetLoading, setResetLoading] = useState(false);

  useEffect(() => {
    const legacyKeys = ['supabase.auth.token', 'sb-access-token', 'sb-refresh-token'];
    legacyKeys.forEach((key) => {
      try {
        localStorage.removeItem(key);
      } catch {}
      try {
        sessionStorage.removeItem(key);
      } catch {}
    });
  }, []);

  const copy = isFr
    ? {
        email: 'Adresse e-mail',
        emailPlaceholder: 'nom@exemple.com',
        password: 'Mot de passe',
        passwordPlaceholder: 'Votre mot de passe',
        forgot: 'Mot de passe oublié ?',
        signIn: 'Se connecter',
        signInTo: `Se connecter à ${config.label}`,
        fillAll: 'Veuillez remplir tous les champs.',
        resetTitle: 'Réinitialiser votre mot de passe',
        resetSubtitle: 'Saisissez votre adresse e-mail et nous vous enverrons un lien sécurisé.',
        resetEmail: 'Adresse e-mail',
        resetSend: 'Envoyer le lien',
        resetSentTitle: 'Lien envoyé',
        resetSentBody: 'Consultez votre boîte de réception. Pensez à vérifier les courriers indésirables.',
        resetEmpty: 'Saisissez votre adresse e-mail.',
        back: 'Retour à la connexion',
        showPassword: 'Afficher ou masquer le mot de passe',
      }
    : {
        email: 'Email address',
        emailPlaceholder: 'name@example.com',
        password: 'Password',
        passwordPlaceholder: 'Your password',
        forgot: 'Forgot password?',
        signIn: 'Sign in',
        signInTo: `Sign in to ${config.label}`,
        fillAll: 'Please fill in all fields.',
        resetTitle: 'Reset your password',
        resetSubtitle: 'Enter your email and we will send you a secure reset link.',
        resetEmail: 'Email address',
        resetSend: 'Send reset link',
        resetSentTitle: 'Reset link sent',
        resetSentBody: 'Check your inbox. If it does not arrive within a minute, look in your spam folder.',
        resetEmpty: 'Please enter your email address.',
        back: 'Back to sign in',
        showPassword: 'Show or hide password',
      };
  const resetLabels = isFr
    ? { title: 'Réinitialiser votre mot de passe', subtitle: 'Saisissez votre adresse e-mail et nous vous enverrons un lien sécurisé.' }
    : { title: 'Reset your password', subtitle: 'Enter your email and we will send you a secure reset link.' };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!identifier || !password) {
      setError(copy.fillAll);
      return;
    }
    setError('');
    setLoginError(null);
    await login(identifier, password);
  };

  const handlePasswordReset = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!resetEmail) {
      setResetError(copy.resetEmpty);
      return;
    }
    setResetLoading(true);
    setResetError('');

    const { error: resetFailure } = await sendPasswordReset(resetEmail);
    setResetLoading(false);

    if (resetFailure) {
      setResetError(resetFailure);
    } else {
      setResetSent(true);
    }
  };

  return (
    <RoleAuthShell
      role={roleKey}
      type="login"
      title={showReset ? resetLabels.title : title}
      subtitle={showReset ? resetLabels.subtitle : subtitle}
      heroImage={heroImage}
      heroImageAlt={heroImageAlt}
    >
      {!showReset ? (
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
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
              required
              autoComplete="email"
              inputMode="email"
              disabled={loading}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="login-password" className="text-sm font-medium text-foreground">
                {copy.password}
              </label>
              <button
                type="button"
                onClick={() => {
                  setShowReset(true);
                  setResetEmail(identifier);
                  setResetError('');
                  setResetSent(false);
                }}
                className="text-xs font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
              >
                {copy.forgot}
              </button>
            </div>
            <div className="relative">
              <AuthInput
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                icon={Lock}
                placeholder={copy.passwordPlaceholder}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                autoComplete="current-password"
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
            {copy.signInTo}
          </AuthButton>
        </form>
      ) : (
        <div className="space-y-5">
          {!resetSent ? (
            <form onSubmit={handlePasswordReset} className="space-y-5">
              <button
                type="button"
                onClick={() => setShowReset(false)}
                className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                {copy.back}
              </button>

              <div className="space-y-1.5">
                <label htmlFor="reset-email" className="text-sm font-medium text-foreground">
                  {copy.resetEmail}
                </label>
                <AuthInput
                  id="reset-email"
                  type="email"
                  icon={Mail}
                  placeholder={copy.emailPlaceholder}
                  value={resetEmail}
                  onChange={(event) => setResetEmail(event.target.value)}
                  required
                  autoComplete="email"
                  inputMode="email"
                  disabled={resetLoading}
                />
              </div>

              {resetError && (
                <div role="alert" aria-live="polite" className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3">
                  <p className="text-sm text-destructive">{resetError}</p>
                </div>
              )}

              <AuthButton type="submit" loading={resetLoading}>
                {copy.resetSend}
              </AuthButton>
            </form>
          ) : (
            <div className="space-y-5">
              <button
                type="button"
                onClick={() => setShowReset(false)}
                className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                {copy.back}
              </button>

              <div role="status" className="flex items-start gap-3 rounded-xl border border-success/30 bg-success/10 px-4 py-5">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-foreground">{copy.resetSentTitle}</p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    {copy.resetSentBody}{' '}
                    <span className="font-medium text-foreground">{resetEmail}</span>
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </RoleAuthShell>
  );
}
