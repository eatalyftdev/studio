'use client';

import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { useRole } from '@/lib/subdomainContext';
import { safeRedirectTarget } from '@/lib/auth/password';
import { supabase } from '@/lib/supabase/client';
import { sendPasswordReset } from '@/services/auth.service';
import { useLogin } from '@/hooks/useLogin';
import { RoleAuthShell, ROLE_AUTH_CONFIG, AuthInput, AuthButton, contrastOnTheme } from './RoleAuthShell';
import { Mail, Lock, Eye, EyeOff, ArrowLeft, CheckCircle } from 'lucide-react';

// Maps portal roleKey → which Firebase roles are allowed to sign in here
const PORTAL_ALLOWED_ROLES: Record<string, string[]> = {
  admin:          ['superadmin', 'admin', 'accountant'],
  dispatch:       ['dispatch', 'superadmin'],
  vendor:         ['vendor'],
  driver:         ['driver'],
  agent:          ['agent'],
  influencer:     ['influencer', 'creator'],
  creator:        ['creator', 'influencer'],
  sub_agent:      ['sub_agent'],
  handyman:       ['handyman'],
  nanny:          ['nanny'],
  hotel:          ['hotel', 'hotel_manager'],
  agency:         ['agency', 'agency_manager'],
  station:        ['sub_agent'],
  realtor:        ['realtor', 'owner'],
  ledger:         ['ledger', 'accountant'],
  user:           ['customer', 'user'],   // 'user' = old accounts pre-normalisation
  customer:       ['customer', 'user'],
  shop:           ['shop'],
}

export function SubdomainLogin({ roleKey: roleKeyProp, title, subtitle, heroImage, heroImageAlt }: {
  /** Explicit portal role. Wins over URL-derived context so a page can never
      render another role's copy (previously: first paint used the 'user'
      default until SubdomainProvider hydrated, flashing customer text on
      agency/vendor logins). */
  roleKey?: string;
  /** Form heading/subheading overrides (RoleAuthShell title/subtitle). */
  title?: string;
  subtitle?: string;
  /** Local hero photo for the branding panel (next/image, with alt). */
  heroImage?: string;
  heroImageAlt?: string;
} = {}) {
  const roleCtx = useRole();

  const roleKey = roleKeyProp ?? roleCtx?.key ?? 'user';
  const config  = ROLE_AUTH_CONFIG[roleKey] ?? ROLE_AUTH_CONFIG['user'];

  const allowedRoles = PORTAL_ALLOWED_ROLES[roleKey] ?? [];
  // Middleware appends ?redirect=<path> when bouncing unauthenticated users
  // to login — honour it so deep-links survive auth (validated, same-origin).
  // (Parent login pages render inside <Suspense>, satisfying useSearchParams.)
  const searchParams = useSearchParams();
  const redirectTo = safeRedirectTarget(searchParams?.get('redirect'));
  const { login, loading, error: loginError, setError: setLoginError } = useLogin({ allowedRoles, redirectTo });

  // Local form state
  const [identifier,   setIdentifier]   = useState('');
  const [password,     setPassword]     = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error,        setError]        = useState('');

  // Keep shared hook error in sync with local error display
  useEffect(() => {
    if (loginError) setError(loginError);
  }, [loginError]);

  // Forgot-password state
  const [showReset,    setShowReset]    = useState(false);
  const [resetEmail,   setResetEmail]   = useState('');
  const [resetSent,    setResetSent]    = useState(false);
  const [resetError,   setResetError]   = useState('');
  const [resetLoading, setResetLoading] = useState(false);

  // Fix 6: clear legacy / mismatched Supabase tokens on load
  useEffect(() => {
    const legacyKeys = ['supabase.auth.token', 'sb-access-token', 'sb-refresh-token']
    legacyKeys.forEach(key => {
      try { localStorage.removeItem(key) } catch {}
      try { sessionStorage.removeItem(key) } catch {}
    })
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!identifier || !password) {
      setError('Please fill in all fields.')
      return
    }
    setError('')
    setLoginError(null)
    // useLogin handles all auth logic, role gates, and navigation
    await login(identifier, password)
  }

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!resetEmail) { setResetError('Please enter your email address.'); return; }
    setResetLoading(true)
    setResetError('')

    const { error } = await sendPasswordReset(resetEmail)
    setResetLoading(false)

    if (error) {
      setResetError(error)
    } else {
      setResetSent(true)
    }
  }

  return (
    <RoleAuthShell role={roleKey} type="login" title={title} subtitle={subtitle} heroImage={heroImage} heroImageAlt={heroImageAlt}>
      {!showReset ? (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Email Address</label>
            <AuthInput
              type="email"
              icon={Mail}
              placeholder="name@example.com"
              value={identifier}
              onChange={e => setIdentifier(e.target.value)}
              required
              autoComplete="email"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Password</label>
              <button
                type="button"
                onClick={() => { setShowReset(true); setResetEmail(identifier); setResetError(''); setResetSent(false); }}
                className="text-xs text-gray-400 hover:text-gray-300 transition-colors"
              >
                Forgot password?
              </button>
            </div>
            <div className="relative">
              <AuthInput
                type={showPassword ? 'text' : 'password'}
                icon={Lock}
                placeholder="••••••••"
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword(v => !v)}
                aria-label="Show or hide password"
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-300 transition-colors"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3">
              <p className="text-red-400 text-sm">{error}</p>
            </div>
          )}

          <div className="pt-1">
            <AuthButton loading={loading} color={config.color}>
              Sign in to {config.label}
            </AuthButton>
          </div>

          {config.signupEnabled && (
            <p className="text-center text-gray-400 text-sm pt-2">
              Don&apos;t have an account?{' '}
              <a href={config.signupPath} className="font-semibold hover:underline transition-colors" style={{ color: contrastOnTheme(config.color) }}>
                Create one →
              </a>
            </p>
          )}
        </form>
      ) : (
        <div className="space-y-4">
          {!resetSent ? (
            <form onSubmit={handlePasswordReset} className="space-y-4">
              <div>
                <button
                  type="button"
                  onClick={() => setShowReset(false)}
                  className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-gray-300 transition-colors mb-4"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back to login
                </button>
                <p className="text-sm text-gray-400 mb-4">
                  Enter your email and we&apos;ll send you a link to reset your password.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Email Address</label>
                <AuthInput
                  type="email"
                  icon={Mail}
                  placeholder="name@example.com"
                  value={resetEmail}
                  onChange={e => setResetEmail(e.target.value)}
                  required
                  autoComplete="email"
                />
              </div>

              {resetError && (
                <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3">
                  <p className="text-red-400 text-sm">{resetError}</p>
                </div>
              )}

              <AuthButton loading={resetLoading} color={config.color}>
                Send Reset Link
              </AuthButton>
            </form>
          ) : (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => setShowReset(false)}
                className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-gray-300 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to login
              </button>
              <div className="rounded-xl bg-green-500/10 border border-green-500/30 px-4 py-5 flex items-start gap-3">
                <CheckCircle className="w-5 h-5 text-green-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-green-400 text-sm font-semibold">Reset link sent!</p>
                  <p className="text-gray-400 text-xs mt-1">
                    Check <span className="font-semibold text-gray-300">{resetEmail}</span> for a password reset link. Check your spam folder if it doesn&apos;t arrive within a minute.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </RoleAuthShell>
  )
}
