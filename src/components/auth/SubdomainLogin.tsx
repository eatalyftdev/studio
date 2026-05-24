'use client';

import React, { useState } from 'react';
import { useRole } from '@/lib/subdomainContext';
import { supabase } from '@/lib/supabase/client';
import { useRouter, useSearchParams } from 'next/navigation';
import { RoleAuthShell, ROLE_AUTH_CONFIG, AuthInput, AuthButton } from './RoleAuthShell';
import { Mail, Lock, Eye, EyeOff } from 'lucide-react';
import Link from 'next/link';

export function SubdomainLogin() {
  const roleCtx  = useRole();
  const router   = useRouter();
  const params   = useSearchParams();
  const next     = params.get('next');

  const roleKey  = roleCtx?.key ?? 'user';
  const config   = ROLE_AUTH_CONFIG[roleKey] ?? ROLE_AUTH_CONFIG['user'];

  const [identifier,   setIdentifier]   = useState('');
  const [password,     setPassword]     = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error,        setError]        = useState('');
  const [loading,      setLoading]      = useState(false);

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

  return (
    <RoleAuthShell role={roleKey} type="login">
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
            <Link href="/forgot-password" className="text-xs text-gray-500 hover:text-gray-300 transition-colors">
              Forgot password?
            </Link>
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
            <Link href={config.signupPath} className="font-semibold hover:underline transition-colors" style={{ color: config.color }}>
              Create one →
            </Link>
          </p>
        )}
      </form>
    </RoleAuthShell>
  );
}
