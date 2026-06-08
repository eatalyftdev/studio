'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { firebaseAuth } from '@/lib/firebase/client';
import { getDashboard } from '@/lib/auth/config';

export default function PendingPage() {
  const router            = useRouter();
  const [email, setEmail] = useState('');

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(firebaseAuth, async (fbUser) => {
      if (!fbUser) {
        router.replace('/login');
        return;
      }
      setEmail(fbUser.email ?? '');

      const checkStatus = async () => {
        try {
          await fbUser.reload();
          const token = await fbUser.getIdToken(true);
          const meRes = await fetch('/api/auth/me', {
            headers: { Cookie: document.cookie },
          });
          const { user } = await meRes.json();
          if (user?.role && user.role !== 'pending') {
            router.replace(getDashboard(user.role));
          }
        } catch {}
      };

      const interval = setInterval(checkStatus, 8000);
      return () => clearInterval(interval);
    });

    return () => unsubscribeAuth();
  }, [router]);

  const handleSignOut = async () => {
    await signOut(firebaseAuth);
    await fetch('/api/auth/session', { method: 'DELETE' });
    router.replace('/login');
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-lg p-8 text-center space-y-6">
        <div className="mx-auto w-20 h-20 rounded-full bg-amber-50 flex items-center justify-center">
          <svg className="w-10 h-10 text-amber-500 animate-spin" style={{ animationDuration: '3s' }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5}>
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
          </svg>
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-gray-900">Account Under Review</h1>
          <p className="text-gray-500 text-sm leading-relaxed">
            Your account <strong>{email}</strong> is being reviewed by our team. You&apos;ll be automatically
            redirected to your dashboard as soon as it&apos;s approved.
          </p>
        </div>

        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-800 text-left space-y-1">
          <p className="font-semibold">What happens next?</p>
          <ul className="list-disc list-inside space-y-1 text-amber-700">
            <li>Our team reviews your application within 24–48 hours</li>
            <li>You&apos;ll receive an email notification on approval</li>
            <li>This page will automatically redirect you when approved</li>
          </ul>
        </div>

        <div className="flex flex-col gap-3">
          <button
            onClick={() => window.location.reload()}
            className="w-full py-2.5 px-4 bg-red-600 hover:bg-red-700 text-white font-medium rounded-xl transition-colors"
          >
            Refresh Status
          </button>
          <button
            onClick={handleSignOut}
            className="w-full py-2.5 px-4 border border-gray-200 hover:bg-gray-50 text-gray-600 font-medium rounded-xl transition-colors"
          >
            Sign Out
          </button>
        </div>

        <p className="text-xs text-gray-400">
          Need help?{' '}
          <a href="mailto:support@eatalyft.com" className="text-red-600 hover:underline">
            support@eatalyft.com
          </a>
        </p>
      </div>
    </div>
  );
}
