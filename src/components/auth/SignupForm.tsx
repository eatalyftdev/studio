'use client';

/**
 * Generic role-aware signup form.
 * Handles account creation, auto sign-in, and dashboard redirect.
 * Extra role-specific fields are injected via the `extraFields` prop.
 */

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  signInWithEmailAndPassword,
  getIdToken,
} from 'firebase/auth';
import { firebaseAuth } from '@/lib/firebase/client';
import { ROLE_CONFIG, getDashboardForRole, type EatalyftRole } from '@/lib/auth/role-config';
import { Eye, EyeOff, Mail, Lock, User, Phone, Loader2, ArrowRight } from 'lucide-react';

export interface SignupFormProps {
  role: EatalyftRole;
  title?: string;
  accentColor?: string;
  extraFields?: React.ReactNode;
  extraData?: Record<string, unknown>;
}

function PasswordStrength({ password }: { password: string }) {
  if (!password) return null;
  let score = 0;
  if (password.length >= 8) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;
  const colors = ['#ef4444', '#f97316', '#eab308', '#22c55e'];
  const labels = ['Weak', 'Fair', 'Good', 'Strong'];
  return (
    <div className="mt-2">
      <div className="flex gap-1 h-1">
        {[1, 2, 3, 4].map(i => (
          <div
            key={i}
            className="flex-1 rounded-full transition-all"
            style={{ backgroundColor: i <= score ? colors[score - 1] : '#333' }}
          />
        ))}
      </div>
      {score > 0 && (
        <p className="text-xs mt-1" style={{ color: colors[score - 1] }}>{labels[score - 1]}</p>
      )}
    </div>
  );
}

export default function SignupForm({ role, title, accentColor, extraFields, extraData = {} }: SignupFormProps) {
  const router  = useRouter();
  const config  = ROLE_CONFIG[role];
  const label   = config?.label ?? role;
  const accent  = accentColor ?? '#ef4444';

  const [name,         setName]         = useState('');
  const [email,        setEmail]        = useState('');
  const [phone,        setPhone]        = useState('');
  const [password,     setPassword]     = useState('');
  const [confirm,      setConfirm]      = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading,      setLoading]      = useState(false);
  const [error,        setError]        = useState('');
  const [step,         setStep]         = useState<'form' | 'creating'>('form');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!name.trim())              { setError('Full name is required.');              return; }
    if (!email.trim())             { setError('Email address is required.');          return; }
    if (password.length < 8)      { setError('Password must be at least 8 characters.'); return; }
    if (password !== confirm)     { setError('Passwords do not match.');              return; }

    setLoading(true);

    // 1. Check if email already exists
    try {
      const checkRes = await fetch('/api/auth/check-email', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ email: email.trim().toLowerCase() }),
      });
      if (checkRes.ok) {
        const { exists, role: existingRole } = await checkRes.json();
        if (exists) {
          const loginPath = ROLE_CONFIG[existingRole as EatalyftRole]?.loginPath ?? config?.loginPath ?? '/customer/login';
          setError(`An account with this email already exists. Sign in instead.`);
          setLoading(false);
          return;
        }
      }
    } catch {
      // Non-fatal — proceed with signup
    }

    // 2. Create account
    setStep('creating');
    try {
      const normPhone = phone
        ? (phone.startsWith('+') ? phone : `+237${phone.replace(/\D/g, '')}`)
        : undefined;

      const signupRes = await fetch('/api/auth/signup', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({
          role,
          full_name: name.trim(),
          email:     email.trim().toLowerCase(),
          phone:     normPhone,
          password,
          ...extraData,
        }),
      });

      const signupData = await signupRes.json();
      if (!signupRes.ok) {
        setError(signupData.error ?? 'Account creation failed. Please try again.');
        setStep('form');
        setLoading(false);
        return;
      }

      // 3. Auto sign-in with Firebase
      const credential = await signInWithEmailAndPassword(
        firebaseAuth,
        email.trim().toLowerCase(),
        password,
      );

      // 4. Force token refresh — claims are set during signup, need fresh token
      const freshToken = await getIdToken(credential.user, true);

      // 5. Create session cookie
      await fetch('/api/auth/session', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ idToken: freshToken }),
      });

      // 6. Redirect to dashboard (never back to signup)
      const dashboard = getDashboardForRole(role);
      router.replace(dashboard);
    } catch (err: any) {
      const code = err?.code as string | undefined;
      const msg =
        code === 'auth/email-already-in-use' ? 'An account with this email already exists.' :
        code === 'auth/invalid-email'         ? 'Invalid email address.' :
        code === 'auth/weak-password'         ? 'Password is too weak.' :
        err?.message ?? 'Signup failed. Please try again.';
      setError(msg);
      setStep('form');
      setLoading(false);
    }
  };

  const pageTitle = title ?? `Create ${label} Account`;

  if (step === 'creating') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-950">
        <div className="text-center">
          <Loader2 className="w-10 h-10 animate-spin mx-auto mb-4" style={{ color: accent }} />
          <p className="text-white font-semibold">Creating your account…</p>
          <p className="text-zinc-400 text-sm mt-1">This will only take a moment.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-950 px-4 py-12">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-2xl font-bold text-white tracking-tight">{pageTitle}</h1>
          <p className="text-sm text-zinc-400 mt-1">Join EataLyft as a {label}</p>
        </div>

        <div className="bg-[#111118] border border-white/8 rounded-2xl p-8 shadow-2xl">
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Full Name */}
            <div>
              <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-widest mb-2">Full Name</label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
                <input
                  type="text"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="Your full name"
                  autoComplete="name"
                  required
                  disabled={loading}
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg pl-10 pr-4 py-3 text-white placeholder-zinc-600 text-sm focus:outline-none focus:border-zinc-500 transition disabled:opacity-50"
                />
              </div>
            </div>

            {/* Email */}
            <div>
              <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-widest mb-2">Email</label>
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

            {/* Phone */}
            <div>
              <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-widest mb-2">Phone <span className="text-zinc-600 normal-case font-normal">(optional)</span></label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
                <input
                  type="tel"
                  value={phone}
                  onChange={e => setPhone(e.target.value)}
                  placeholder="+237 6XX XXX XXX"
                  autoComplete="tel"
                  disabled={loading}
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg pl-10 pr-4 py-3 text-white placeholder-zinc-600 text-sm focus:outline-none focus:border-zinc-500 transition disabled:opacity-50"
                />
              </div>
            </div>

            {/* Extra fields (role-specific, injected by caller) */}
            {extraFields}

            {/* Password */}
            <div>
              <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-widest mb-2">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Min 8 characters"
                  autoComplete="new-password"
                  required
                  disabled={loading}
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg pl-10 pr-10 py-3 text-white placeholder-zinc-600 text-sm focus:outline-none focus:border-zinc-500 transition disabled:opacity-50"
                />
                <button type="button" onClick={() => setShowPassword(v => !v)} aria-label="Show or hide password" className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-300 transition" tabIndex={-1}>
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <PasswordStrength password={password} />
            </div>

            {/* Confirm Password */}
            <div>
              <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-widest mb-2">Confirm Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
                <input
                  type="password"
                  value={confirm}
                  onChange={e => setConfirm(e.target.value)}
                  placeholder="Repeat your password"
                  autoComplete="new-password"
                  required
                  disabled={loading}
                  className={`w-full bg-zinc-900 border rounded-lg pl-10 pr-4 py-3 text-white placeholder-zinc-600 text-sm focus:outline-none transition disabled:opacity-50 ${
                    confirm.length > 0 ? (password === confirm ? 'border-green-600' : 'border-red-600') : 'border-zinc-700 focus:border-zinc-500'
                  }`}
                />
              </div>
              {confirm.length > 0 && password !== confirm && (
                <p className="text-xs text-red-400 mt-1">Passwords do not match.</p>
              )}
            </div>

            {/* Error */}
            {error && (
              <div className="bg-red-950/50 border border-red-800/50 rounded-lg px-4 py-3 text-sm text-red-400">
                {error}
                {error.includes('already exists') && config?.loginPath && (
                  <> <Link href={config.loginPath} className="font-semibold hover:opacity-80">Sign in instead →</Link></>
                )}
              </div>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={loading || (confirm.length > 0 && password !== confirm)}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-sm text-white transition disabled:opacity-50 disabled:cursor-not-allowed mt-2"
              style={{ background: loading ? '#555' : accent }}
            >
              {loading ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> Creating Account…</>
              ) : (
                <><span>Create Account</span><ArrowRight className="w-4 h-4" /></>
              )}
            </button>
          </form>

          {/* Login link */}
          {config?.loginPath && (
            <p className="text-center text-sm text-zinc-400 mt-6">
              Already have an account?{' '}
              <Link href={config.loginPath} className="font-semibold hover:text-white transition" style={{ color: accent }}>
                Sign in
              </Link>
            </p>
          )}
        </div>

        <p className="text-center text-xs text-zinc-700 mt-6 uppercase tracking-widest font-bold">
          © {new Date().getFullYear()} EataLyft Technologies
        </p>
      </div>
    </div>
  );
}
