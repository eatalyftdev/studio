'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged, updatePassword, getIdToken, signOut } from 'firebase/auth';
import { firebaseAuth } from '@/lib/firebase/client';
import { getDashboard } from '@/lib/auth/config';

function getStrength(pw: string): { score: number; label: string; color: string } {
  let score = 0;
  if (pw.length >= 8)         score++;
  if (/[A-Z]/.test(pw))       score++;
  if (/[0-9]/.test(pw))       score++;
  if (/[!@#$%^&*]/.test(pw))  score++;
  const labels = ['', 'Weak', 'Fair', 'Good', 'Strong'];
  const colors = ['', '#ef4444', '#f97316', '#eab308', '#22c55e'];
  return { score, label: labels[score] || '', color: colors[score] || '#ef4444' };
}

function validate(pw: string): string[] {
  const errs: string[] = [];
  if (pw.length < 8)          errs.push('At least 8 characters');
  if (!/[A-Z]/.test(pw))      errs.push('At least one uppercase letter (A–Z)');
  if (!/[0-9]/.test(pw))      errs.push('At least one number (0–9)');
  if (!/[!@#$%^&*]/.test(pw)) errs.push('At least one special character (!@#$%^&*)');
  return errs;
}

export default function ChangePasswordPage() {
  const router = useRouter();
  const [newPw,     setNewPw]     = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [error,     setError]     = useState('');
  const [loading,   setLoading]   = useState(false);
  const [checking,  setChecking]  = useState(true);

  const strength = getStrength(newPw);
  const rules    = validate(newPw);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(firebaseAuth, async (fbUser) => {
      if (!fbUser) {
        router.replace('/admin/login');
        return;
      }

      try {
        const token  = await getIdToken(fbUser, true);
        const meRes  = await fetch('/api/auth/me');
        const { user } = await meRes.json();

        if (!user) {
          router.replace('/admin/login');
          return;
        }

        if (!user.mustChangePassword) {
          router.replace(getDashboard(user.role ?? 'admin'));
          return;
        }
      } catch {
        router.replace('/admin/login');
        return;
      }

      setChecking(false);
    });
    return () => unsubscribe();
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (rules.length > 0) { setError('Please fix the password requirements listed below.'); return; }
    if (newPw !== confirmPw) { setError('Passwords do not match.'); return; }

    setLoading(true);
    try {
      const fbUser = firebaseAuth.currentUser;
      if (!fbUser) { setError('Session lost. Please log in again.'); setLoading(false); return; }

      await updatePassword(fbUser, newPw);

      const idToken = await getIdToken(fbUser, true);
      const res = await fetch('/api/auth/session', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ idToken }),
      });

      if (!res.ok) { setError('Session refresh failed. Please log in again.'); setLoading(false); return; }

      await fetch('/api/auth/clear-password-flag', { method: 'POST' });

      const { role } = await res.json();
      window.location.href = getDashboard(role ?? 'admin');
    } catch (err: any) {
      const code = err?.code ?? '';
      setError(
        code === 'auth/requires-recent-login'
          ? 'For security, please log out and log back in before changing your password.'
          : err.message || 'Something went wrong. Please try again.'
      );
      setLoading(false);
    }
  };

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0f0f0f]">
        <div className="text-white text-sm opacity-60">Verifying session…</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#0f0f0f] px-4">
      <div className="w-full max-w-md bg-[#1a1a1a] rounded-2xl border border-[#2a2a2a] p-8 shadow-2xl">
        <div className="mb-8 text-center">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-red-600/10 border border-red-600/30 mb-4">
            <svg className="w-6 h-6 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m0 0v2m0-2h2m-2 0H10m2-6V7a4 4 0 10-8 0v4h8z" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-white">Set Your New Password</h1>
          <p className="text-sm text-zinc-400 mt-1">For your security, set a new password before continuing.</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-widest mb-1.5">New Password</label>
            <input
              type="password" value={newPw} onChange={e => setNewPw(e.target.value)}
              placeholder="••••••••" autoComplete="new-password" required
              className="w-full bg-[#111] border border-[#333] rounded-lg px-4 py-3 text-white placeholder-zinc-600 text-sm focus:outline-none focus:border-red-500 transition"
            />
            {newPw.length > 0 && (
              <>
                <div className="mt-2 flex gap-1 h-1">
                  {[1,2,3,4].map(i => (
                    <div key={i} className="flex-1 rounded-full transition-all duration-300"
                      style={{ backgroundColor: i <= strength.score ? strength.color : '#333' }} />
                  ))}
                </div>
                <p className="text-xs mt-1" style={{ color: strength.color }}>{strength.label}</p>
                <ul className="mt-3 space-y-1">
                  {[
                    { text: 'At least 8 characters',           ok: newPw.length >= 8 },
                    { text: 'One uppercase letter (A–Z)',       ok: /[A-Z]/.test(newPw) },
                    { text: 'One number (0–9)',                 ok: /[0-9]/.test(newPw) },
                    { text: 'One special character (!@#$%^&*)', ok: /[!@#$%^&*]/.test(newPw) },
                  ].map(rule => (
                    <li key={rule.text} className="flex items-center gap-2 text-xs">
                      <span className={rule.ok ? 'text-green-400' : 'text-zinc-500'}>{rule.ok ? '✓' : '○'}</span>
                      <span className={rule.ok ? 'text-green-400' : 'text-zinc-500'}>{rule.text}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-widest mb-1.5">Confirm New Password</label>
            <input
              type="password" value={confirmPw} onChange={e => setConfirmPw(e.target.value)}
              placeholder="••••••••" autoComplete="new-password" required
              className={`w-full bg-[#111] border rounded-lg px-4 py-3 text-white placeholder-zinc-600 text-sm focus:outline-none transition ${
                confirmPw.length > 0 ? (newPw === confirmPw ? 'border-green-500' : 'border-red-500') : 'border-[#333] focus:border-red-500'
              }`}
            />
            {confirmPw.length > 0 && newPw !== confirmPw && (
              <p className="text-xs text-red-400 mt-1">Passwords do not match.</p>
            )}
          </div>

          {error && (
            <div className="bg-red-900/20 border border-red-700/40 rounded-lg px-4 py-3 text-sm text-red-400">{error}</div>
          )}

          <button
            type="submit" disabled={loading || rules.length > 0 || newPw !== confirmPw}
            className="w-full bg-red-600 hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold py-3 rounded-lg transition text-sm"
          >
            {loading ? 'Updating password…' : 'Set Password & Continue'}
          </button>
        </form>

        <p className="text-center text-xs text-zinc-600 mt-6">
          You cannot skip this step. Your account is locked until a new password is set.
        </p>
      </div>
    </div>
  );
}
