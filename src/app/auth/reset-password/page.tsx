'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { confirmPasswordReset, sendPasswordResetEmail } from 'firebase/auth';
import { firebaseAuth } from '@/lib/firebase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

function ResetPasswordForm() {
  const [password, setPassword] = useState('');
  const [confirm,  setConfirm]  = useState('');
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState('');
  const [success,  setSuccess]  = useState('');
  const router  = useRouter();
  const params  = useSearchParams();

  const oobCode = params.get('oobCode');
  const mode    = params.get('mode');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (password.length < 8) { setError('Password must be at least 8 characters.'); return; }
    if (password !== confirm)  { setError('Passwords do not match.'); return; }

    setLoading(true);
    try {
      if (oobCode && mode === 'resetPassword') {
        await confirmPasswordReset(firebaseAuth, oobCode, password);
        setSuccess('Password updated! Redirecting to login…');
        setTimeout(() => router.replace('/login'), 2000);
      } else {
        setError('Invalid or expired reset link. Please request a new one.');
      }
    } catch (err: any) {
      const code = err?.code ?? '';
      setError(
        code === 'auth/expired-action-code'   ? 'This link has expired. Please request a new password reset.' :
        code === 'auth/invalid-action-code'   ? 'Invalid reset link. Please request a new one.' :
        code === 'auth/weak-password'         ? 'Password must be at least 6 characters.' :
        err?.message || 'Failed to reset password. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }

  if (!oobCode || mode !== 'resetPassword') {
    return <RequestResetForm />;
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 dark:bg-gray-950 p-4">
      <Card className="w-full max-w-md shadow-lg">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 text-3xl">🔑</div>
          <CardTitle className="text-2xl font-bold">Set Your Password</CardTitle>
          <CardDescription>Choose a strong password to secure your EataLyft account.</CardDescription>
        </CardHeader>
        <CardContent>
          {success ? (
            <p className="text-green-600 text-sm text-center">{success}</p>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">New Password</label>
                <Input type="password" minLength={8} required placeholder="Min 8 characters"
                  value={password} onChange={e => setPassword(e.target.value)} disabled={loading} />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Confirm Password</label>
                <Input type="password" minLength={8} required placeholder="Repeat your password"
                  value={confirm} onChange={e => setConfirm(e.target.value)} disabled={loading} />
              </div>
              {error && <p className="text-sm text-red-600 bg-red-50 dark:bg-red-950 p-2 rounded">{error}</p>}
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? 'Saving…' : 'Set Password & Sign In'}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function RequestResetForm() {
  const [email,   setEmail]   = useState('');
  const [loading, setLoading] = useState(false);
  const [sent,    setSent]    = useState(false);
  const [error,   setError]   = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await sendPasswordResetEmail(firebaseAuth, email.trim().toLowerCase(), {
        url: `${window.location.origin}/auth/reset-password`,
        handleCodeInApp: false,
      });
      setSent(true);
    } catch (err: any) {
      setError(err?.message || 'Failed to send reset email.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 dark:bg-gray-950 p-4">
      <Card className="w-full max-w-md shadow-lg">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 text-3xl">📧</div>
          <CardTitle className="text-2xl font-bold">Reset Password</CardTitle>
          <CardDescription>Enter your email to receive a reset link.</CardDescription>
        </CardHeader>
        <CardContent>
          {sent ? (
            <p className="text-green-600 text-sm text-center">
              Reset email sent! Check your inbox and click the link to set a new password.
            </p>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <Input type="email" required placeholder="your@email.com"
                value={email} onChange={e => setEmail(e.target.value)} disabled={loading} />
              {error && <p className="text-sm text-red-600 p-2 bg-red-50 rounded">{error}</p>}
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? 'Sending…' : 'Send Reset Link'}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={
      <div className="flex min-h-screen items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-red-600 border-t-transparent rounded-full" />
      </div>
    }>
      <ResetPasswordForm />
    </Suspense>
  );
}
