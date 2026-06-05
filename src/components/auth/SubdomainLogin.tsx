'use client';

import React, { useState } from 'react';
import { useRole } from '@/lib/subdomainContext';
import { supabase } from '@/lib/supabase/client';
import { sendPasswordReset } from '@/services/auth.service';
import { useRouter, useSearchParams } from 'next/navigation';
import { RoleAuthShell, ROLE_AUTH_CONFIG, AuthInput, AuthButton } from './RoleAuthShell';
import { Mail, Lock, Eye, EyeOff, ArrowLeft, CheckCircle } from 'lucide-react';

export function SubdomainLogin() {
  const roleCtx  = useRole();
  const router   = useRouter();
  const params   = useSearchParams();
  const next     = params.get('next');

  const roleKey  = roleCtx?.key ?? 'user';
  const config   = ROLE_AUTH_CONFIG[roleKey] ?? ROLE_AUTH_CONFIG['user'];

  // Login form state
  const [identifier,   setIdentifier]   = useState('');
  const [password,     setPassword]     = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error,        setError]        = useState('');
  const [loading,      setLoading]      = useState(false);

  // Forgot-password state
  const [showReset,   setShowReset]   = useState(false);
  const [resetEmail,  setResetEmail]  = useState('');
  const [resetSent,   setResetSent]   = useState(false);
  const [resetError,  setResetError]  = useState('');
  const [resetLoading,setResetLoading]= useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier || !password) { setError('Please fill in all fields.'); return; }
    setLoading(true);
    setError('');

    try {
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: identifier,
        password,
      });
      if (authError) throw authError;

      const idToken = authData.session?.access_token ?? '';
      const res = await fetch('/api/auth/session', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ idToken, intendedRole: roleKey }),
      });

      const resData = await res.json();
      if (!res.ok) {
        setError(resData.detail || resData.error || 'Login failed. Please check your credentials.');
        await supabase.auth.signOut();
        return;
      }

      const redirectUrl = next ? decodeURIComponent(next) : resData.redirect;
      window.location.href = redirectUrl;
    } catch (err: any) {
      setError(err.message?.includes('Invalid login') ? 'Invalid email or password.' : (err.message || 'Login failed.'));
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetEmail) { setResetError('Please enter your email address.'); return; }
    setResetLoading(true);
    setResetError('');

    const { error } = await sendPasswordReset(resetEmail);
    setResetLoading(false);

    if (error) {
      setResetError(error);
    } else {
      setResetSent(true);
    }
  };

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
  );
}
