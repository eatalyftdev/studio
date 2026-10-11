'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  getIdToken,
} from 'firebase/auth';
import { firebaseAuth } from '@/lib/firebase/client';
import { Mail, Lock, Eye, EyeOff, Shield, Loader2 } from 'lucide-react';
import LoadingSpinner from '@/components/loading-spinner';

const ADMIN_ROLES = new Set([
  'admin', 'superadmin', 'super_admin', 'superAdmin', 'accountant', 'support',
]);

const ADMIN_DASHBOARD = '/admin/dashboard';

function AdminLoginForm() {
  const router       = useRouter();
  const searchParams = useSearchParams();
  const redirectTo   = searchParams.get('redirect') ?? ADMIN_DASHBOARD;

  const [email,        setEmail]        = useState('');
  const [password,     setPassword]     = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading,      setLoading]      = useState(false);
  const [error,        setError]        = useState('');

  useEffect(() => {
    const keys = ['supabase.auth.token', 'sb-access-token', 'sb-refresh-token'];
    keys.forEach(k => {
      try { localStorage.removeItem(k); } catch {}
      try { sessionStorage.removeItem(k); } catch {}
    });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) { setError('Please fill in all fields.'); return; }
    setError('');
    setLoading(true);

    try {
      const credential = await signInWithEmailAndPassword(
        firebaseAuth,
        email.trim().toLowerCase(),
        password,
      );

      const idToken = await getIdToken(credential.user, true);

const res = await fetch('/api/auth/session', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ idToken, role: 'admin' }),
      });

      if (!res.ok) {
        await firebaseSignOut(firebaseAuth);
        const body = await res.json().catch(() => ({}));
        setError(body.detail || 'Session creation failed — please try again.');
        return;
      }

      const { role, mustChangePassword } = await res.json();

      if (!ADMIN_ROLES.has(role)) {
        await firebaseSignOut(firebaseAuth);
        await fetch('/api/auth/session', { method: 'DELETE' });
        setError('Access denied — this portal is for administrators only.');
        return;
      }

      if (mustChangePassword) {
        router.replace('/admin/change-password');
        return;
      }

      // Honour the ?redirect= param but never redirect outside the admin panel
      const destination = redirectTo.startsWith('/admin') ? redirectTo : ADMIN_DASHBOARD;
      router.replace(destination);
    } catch (err: any) {
      const code = err?.code as string | undefined;
      setError(
        code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found'
          ? 'Incorrect email or password.'
          : code === 'auth/too-many-requests'
          ? 'Too many attempts — please try again later.'
          : code === 'auth/user-disabled'
          ? 'Account suspended — contact support.'
          : code === 'auth/network-request-failed'
          ? 'Network error — check your connection.'
          : 'Login failed — please try again.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0E1A] flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-8">
          <div className="size-16 bg-[#00D4FF]/10 border border-[#00D4FF]/20 rounded-2xl flex items-center justify-center mb-4 shadow-lg shadow-[#00D4FF]/10">
            <Shield className="size-8 text-[#00D4FF]" />
          </div>
          <h1 className="text-2xl font-black tracking-tighter text-white uppercase">
            Admin Portal
          </h1>
          <p className="text-xs text-gray-400 mt-1 font-medium uppercase tracking-widest">
            EataLyft Horizon — Restricted Access
          </p>
        </div>

        <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-8 shadow-2xl backdrop-blur-sm">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
                Email Address
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-gray-400" />
                <input
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="admin@eatalyft.cm"
                  required
                  autoComplete="email"
                  className="w-full bg-white/5 border border-white/10 text-white placeholder-gray-600 rounded-xl pl-10 pr-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#00D4FF]/40 focus:border-[#00D4FF]/40 transition-all"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-gray-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  autoComplete="current-password"
                  className="w-full bg-white/5 border border-white/10 text-white placeholder-gray-600 rounded-xl pl-10 pr-11 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#00D4FF]/40 focus:border-[#00D4FF]/40 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  aria-label="Show or hide password"
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-300 transition-colors"
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3">
                <p className="text-red-400 text-sm">{error}</p>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#00D4FF] hover:bg-[#00D4FF]/90 disabled:opacity-50 disabled:cursor-not-allowed text-black font-bold rounded-xl py-3.5 text-sm transition-all flex items-center justify-center gap-2 shadow-lg shadow-[#00D4FF]/20 mt-2"
            >
              {loading ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Authenticating…
                </>
              ) : (
                'Sign in to Admin Console'
              )}
            </button>
          </form>
        </div>

        <p className="text-center text-[11px] text-gray-400 mt-6 uppercase tracking-widest">
          Authorised personnel only
        </p>
      </div>
    </div>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <AdminLoginForm />
    </Suspense>
  );
}
