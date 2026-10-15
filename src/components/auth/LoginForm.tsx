'use client';

/**
 * Generic role-aware login form.
 * Handles Firebase sign-in, session cookie creation, and role mismatch detection.
 */

import React, { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  getIdToken,
} from 'firebase/auth';
import { firebaseAuth } from '@/lib/firebase/client';
import { ROLE_CONFIG, getDashboardForRole, type EatalyftRole } from '@/lib/auth/role-config';
import { Eye, EyeOff, Mail, Lock, Loader2, ShieldCheck, ArrowRight } from 'lucide-react';

export interface LoginFormProps {
  role: EatalyftRole;
  title?: string;
  logoSrc?: string;
  accentColor?: string;
}

const FIREBASE_ERROR_MAP: Record<string, string> = {
  'auth/user-not-found':       'No account found with this email.',
  'auth/wrong-password':       'Incorrect password.',
  'auth/invalid-credential':   'Invalid email or password.',
  'auth/too-many-requests':    'Too many attempts. Please try again later.',
  'auth/user-disabled':        'This account has been suspended. Contact support.',
  'auth/network-request-failed': 'Network error — check your connection.',
  'auth/invalid-email':        'Please enter a valid email address.',
};

function mapFirebaseError(code: string | undefined): string {
  return FIREBASE_ERROR_MAP[code ?? ''] ?? 'Login failed. Please try again.';
}

/**
 * Solid-fill accent mapping: white text on a raw accent fails AA for
 * #ef4444 (3.76) and #06b6d4 (2.42). Fills use these darkened stops instead
 * (#DC2626 = 4.83, cyan-700 ~= 5.35); small text/icons keep the raw accent.
 */
const FILL_FIX: Record<string, string> = {
  '#ef4444': '#DC2626',
  '#06b6d4': '#0E7490',
};

export default function LoginForm({ role, title, accentColor }: LoginFormProps) {
  const router       = useRouter();
  const searchParams = useSearchParams();
  const redirectTo   = searchParams?.get('redirect') ?? null;

  const config = ROLE_CONFIG[role];
  const label  = config?.label ?? role;
  const accent = accentColor ?? '#ef4444';

  const [email,        setEmail]        = useState('');
  const [password,     setPassword]     = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading,      setLoading]      = useState(false);
  const [error,        setError]        = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError('Please fill in all fields.');
      return;
    }
    setError('');
    setLoading(true);

    try {
      const credential = await signInWithEmailAndPassword(
        firebaseAuth,
        email.trim().toLowerCase(),
        password,
      );

      const idToken = await getIdToken(credential.user, true);

      const sessionRes = await fetch('/api/auth/session', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ idToken }),
      });

      if (!sessionRes.ok) {
        await firebaseSignOut(firebaseAuth);
        const body = await sessionRes.json().catch(() => ({}));
        setError(body.detail ?? 'Session creation failed. Please try again.');
        return;
      }

      const { role: sessionRole } = await sessionRes.json();

      // Role mismatch: the account exists but belongs to a different portal
      const adminRoles = ['admin', 'superadmin', 'super_admin', 'accountant', 'support'];
      const sessionIsAdmin = adminRoles.includes(sessionRole ?? '');
      const expectedIsAdmin = adminRoles.includes(role);

      if (sessionRole !== role && !(sessionIsAdmin && expectedIsAdmin)) {
        await firebaseSignOut(firebaseAuth);
        await fetch('/api/auth/session', { method: 'DELETE' });
        const correctConfig = ROLE_CONFIG[sessionRole as EatalyftRole];
        const correctPortal = correctConfig?.label ?? sessionRole;
        setError(
          `This account is registered as a "${correctPortal}". Please use the correct login page.`
        );
        return;
      }

      const dashboard = getDashboardForRole(sessionRole ?? role);
      const destination =
        redirectTo && redirectTo.startsWith('/') && !redirectTo.startsWith('//')
          ? redirectTo
          : dashboard;

      router.replace(destination);
    } catch (err: any) {
      setError(mapFirebaseError(err?.code));
    } finally {
      setLoading(false);
    }
  };

  const pageTitle   = title ?? `${label} Login`;
  const signupPath  = config?.signupPath ?? null;

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-950 px-4 py-12">
      <div className="w-full max-w-md">
        {/* Header */}
        <div className="text-center mb-8">
          <div
            className="inline-flex items-center justify-center w-16 h-16 rounded-2xl mb-4 shadow-xl"
            style={{ background: `color-mix(in srgb, ${accent} 20%, #1a1a2e)`, border: `1.5px solid color-mix(in srgb, ${accent} 40%, transparent)` }}
          >
            <ShieldCheck className="w-8 h-8" style={{ color: accent }} />
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">{pageTitle}</h1>
          <p className="text-sm text-zinc-400 mt-1">Sign in to access your portal</p>
        </div>

        {/* Card */}
        <div className="bg-[#111118] border border-white/8 rounded-2xl p-8 shadow-2xl">
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Email */}
            <div>
              <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-widest mb-2">
                Email Address
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
                <input
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  required
                  disabled={loading}
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg pl-10 pr-4 py-3 text-white placeholder-zinc-600 text-sm focus:outline-none focus:border-zinc-500 transition disabled:opacity-50"
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-widest">
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="text-xs text-zinc-400 hover:text-zinc-300 transition"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  required
                  disabled={loading}
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg pl-10 pr-10 py-3 text-white placeholder-zinc-600 text-sm focus:outline-none focus:border-zinc-500 transition disabled:opacity-50"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  aria-label="Show or hide password"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-300 transition"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Error */}
            {error && (
              <div className="bg-red-950/50 border border-red-800/50 rounded-lg px-4 py-3 text-sm text-red-400">
                {error}
              </div>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-sm text-white transition disabled:opacity-50 disabled:cursor-not-allowed"
              style={{ background: loading ? '#555' : (FILL_FIX[accent.toLowerCase()] ?? accent) }}
            >
              {loading ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> Signing in…</>
              ) : (
                <><span>Sign In</span><ArrowRight className="w-4 h-4" /></>
              )}
            </button>
          </form>

          {/* Signup link — only for roles that allow self-signup */}
          {signupPath && (
            <p className="text-center text-sm text-zinc-400 mt-6">
              Don't have an account?{' '}
              <Link href={signupPath} className="font-semibold hover:text-white transition" style={{ color: accent }}>
                Create one
              </Link>
            </p>
          )}
        </div>

        <p className="text-center text-xs text-zinc-400 mt-6 uppercase tracking-widest font-bold">
          © {new Date().getFullYear()} EataLyft Technologies
        </p>
      </div>
    </div>
  );
}
