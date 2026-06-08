'use client';

import React, { useState, useEffect } from 'react';
import { useRole } from '@/lib/subdomainContext';
import { supabase } from '@/lib/supabase/client';
import { sendPasswordReset } from '@/services/auth.service';
import { useRouter, useSearchParams } from 'next/navigation';
import { RoleAuthShell, ROLE_AUTH_CONFIG, AuthInput, AuthButton } from './RoleAuthShell';
import { Mail, Lock, Eye, EyeOff, ArrowLeft, CheckCircle } from 'lucide-react';

// Role → dashboard (must match middleware.ts)
const ROLE_DASHBOARD: Record<string, string> = {
  superadmin:   '/admin/dashboard',
  admin:        '/admin/dashboard',
  accountant:   '/ledger/dashboard',
  dispatch:     '/dispatch/dashboard',
  agency_owner: '/agency/dashboard',
  sub_agent:    '/station/dashboard',
  influencer:   '/creator/dashboard',
  creator:      '/creator/dashboard',
  driver:       '/driver/dashboard',
  agent:        '/agent/dashboard',
  handyman:     '/handyman/dashboard',
  nanny:        '/nanny/dashboard',
  maid:         '/nanny/dashboard',
  hotel:        '/hotel/dashboard',
  vendor:       '/vendor/dashboard',
  customer:     '/user/dashboard',
}

// Portal key → which roles are allowed to sign in here
const PORTAL_ALLOWED_ROLES: Record<string, string[]> = {
  admin:    ['admin', 'superadmin', 'accountant', 'dispatch'],
  ledger:   ['accountant', 'admin', 'superadmin'],
  dispatch: ['dispatch', 'admin', 'superadmin'],
  driver:   ['driver'],
  agent:    ['agent'],
  vendor:   ['vendor'],
  hotel:    ['hotel'],
  handyman: ['handyman'],
  nanny:    ['nanny', 'maid'],
  agency:   ['agency_owner', 'sub_agent'],
  station:  ['sub_agent', 'agency_owner'],
  creator:  ['creator', 'influencer'],
  user:     ['customer'],
}

export function SubdomainLogin() {
  const roleCtx  = useRole();
  const router   = useRouter();
  const params   = useSearchParams();

  const roleKey  = roleCtx?.key ?? 'user';
  const config   = ROLE_AUTH_CONFIG[roleKey] ?? ROLE_AUTH_CONFIG['user'];

  // Login form state
  const [identifier,   setIdentifier]   = useState('');
  const [password,     setPassword]     = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error,        setError]        = useState('');
  const [loading,      setLoading]      = useState(false);

  // Forgot-password state
  const [showReset,    setShowReset]    = useState(false);
  const [resetEmail,   setResetEmail]   = useState('');
  const [resetSent,    setResetSent]    = useState(false);
  const [resetError,   setResetError]   = useState('');
  const [resetLoading, setResetLoading] = useState(false);

  // Fix 6: clear legacy / mismatched Supabase tokens on load
  useEffect(() => {
    const legacyKeys = [
      'supabase.auth.token',
      'sb-access-token',
      'sb-refresh-token',
    ]
    legacyKeys.forEach(key => {
      try { localStorage.removeItem(key) } catch {}
      try { sessionStorage.removeItem(key) } catch {}
    })
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!identifier || !password) { setError('Please fill in all fields.'); return; }
    setLoading(true)
    setError('')

    try {
      // Step 1 — Sign in with Supabase.
      // createBrowserClient (from @supabase/ssr) writes the session to
      // the sb-mwrqparialiqdfgxiave-auth-token cookie automatically.
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: identifier,
        password,
      })

      if (authError) {
        setError(
          authError.message.includes('Invalid login')
            ? 'Invalid email or password.'
            : authError.message
        )
        setLoading(false)
        return
      }

      if (!authData.session) {
        setError('Login failed — no session returned. Please try again.')
        setLoading(false)
        return
      }

      // Step 2 — Read role from the JWT app_metadata (no DB round-trip).
      const role          = (authData.session.user.app_metadata?.role as string | undefined) ?? 'customer'
      const mustChangePw  = authData.session.user.app_metadata?.must_change_password === true
      const accountStatus = (authData.session.user.app_metadata?.status as string | undefined) ?? 'active'

      // Step 3 — Portal role gate (prevent wrong-role login).
      const allowed = PORTAL_ALLOWED_ROLES[roleKey] ?? []
      if (allowed.length > 0 && !allowed.includes(role)) {
        setError(
          `This account is for ${role}s. Please sign in at the correct portal.`
        )
        await supabase.auth.signOut()
        setLoading(false)
        return
      }

      // Step 4 — Account status gates.
      if (accountStatus === 'suspended') {
        setError('Your account has been suspended. Please contact support.')
        await supabase.auth.signOut()
        setLoading(false)
        return
      }

      if (accountStatus === 'pending' && !['admin', 'superadmin'].includes(role)) {
        // Full reload so middleware picks up the cookie and routes to /auth/pending
        window.location.href = '/auth/pending'
        return
      }

      // Step 5 — must_change_password gate.
      if (mustChangePw) {
        window.location.href = '/admin/change-password'
        return
      }

      // Step 6 — Determine destination.
      // Fix 4: validate the ?next= param to prevent open-redirect loops.
      const rawNext = params.get('next') ?? ''
      const safeNext =
        rawNext.startsWith('/') &&
        !rawNext.startsWith('/auth') &&
        !rawNext.includes('/login') &&
        !rawNext.includes('/signup')
          ? rawNext
          : null

      const dest = safeNext ?? ROLE_DASHBOARD[role] ?? '/user/dashboard'

      // Step 7 — Hard navigate so the server middleware sees the new cookie.
      // window.location.href triggers a full page load; the Supabase cookie
      // (already written by createBrowserClient) is sent with the request,
      // and the middleware validates it correctly. No redirect loop.
      window.location.href = dest

    } catch (err: any) {
      setError(err.message || 'Login failed. Please try again.')
      setLoading(false)
    }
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
    <RoleAuthShell role={roleKey} type="login">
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
                className="text-xs text-gray-500 hover:text-gray-300 transition-colors"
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
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300 transition-colors"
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
            <p className="text-center text-gray-500 text-sm pt-2">
              Don&apos;t have an account?{' '}
              <a href={config.signupPath} className="font-semibold hover:underline transition-colors" style={{ color: config.color }}>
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
                  className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-300 transition-colors mb-4"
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
                className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-300 transition-colors"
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
