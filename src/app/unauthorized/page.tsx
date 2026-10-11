'use client';

/**
 * @fileOverview EataLyft Horizon — Unauthorized (403) Page
 *
 * Shown when a user is authenticated but their role does not grant access
 * to the requested panel (e.g. a driver trying to reach /admin).
 */

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import { useUser, useFirestore } from '@/firebase';
import { getDashboardForRole } from '@/lib/route-policy';

export default function UnauthorizedPage() {
  const router = useRouter();
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const [dashboard, setDashboard] = useState<string | null>(null);

  useEffect(() => {
    if (isUserLoading || !user) return;
    (async () => {
      try {
        const snap = await getDoc(doc(firestore, 'users', user.uid));
        const role = snap.exists() ? (snap.data()?.role as string | undefined) ?? null : null;
        setDashboard(getDashboardForRole(role));
      } catch {
        setDashboard('/');
      }
    })();
  }, [user, isUserLoading, firestore]);

  const handleGoHome = () => {
    if (user && dashboard) {
      router.replace(dashboard);
    } else if (!user) {
      router.replace('/login');
    } else {
      router.replace('/');
    }
  };

  return (
    <main className="fixed inset-0 flex flex-col items-center justify-center bg-[#070707] px-6 overflow-hidden">
      {/* Background glow */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] rounded-full bg-[#f20d0d]/5 blur-[100px]" />
      </div>

      <div className="relative flex flex-col items-center gap-8 max-w-sm w-full text-center">
        {/* 403 badge */}
        <div className="flex items-center justify-center w-20 h-20 rounded-[22px] bg-[#f20d0d]/10 border border-[#f20d0d]/20">
          <svg viewBox="0 0 24 24" fill="none" strokeWidth={1.5} stroke="currentColor"
            className="w-9 h-9 text-[#f20d0d]" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round"
              d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z" />
          </svg>
        </div>

        {/* Copy */}
        <div className="flex flex-col gap-3">
          <p className="text-[#f20d0d] text-xs font-bold tracking-[0.2em] uppercase">
            Error 403
          </p>
          <h1 className="text-white text-2xl font-bold tracking-tight">
            Access Denied
          </h1>
          <p className="text-white/50 text-sm leading-relaxed">
            Your account doesn&apos;t have permission to view this panel.
            If this is a mistake, sign in with the correct account or contact support.
          </p>
        </div>

        {/* Divider */}
        <div className="w-full h-px bg-white/[0.06]" />

        {/* Actions */}
        <div className="flex flex-col gap-3 w-full">
          <button
            onClick={handleGoHome}
            className="w-full h-12 rounded-xl bg-[#f20d0d] text-white text-sm font-semibold
                       hover:bg-red-500 active:scale-[0.97] transition-all duration-150
                       shadow-[0_0_24px_rgba(242,13,13,0.25)]"
          >
            {user && dashboard ? 'Go to My Dashboard' : 'Sign In'}
          </button>
          <button
            onClick={() => router.replace('/login')}
            className="w-full h-12 rounded-xl bg-white/[0.04] border border-white/[0.08]
                       text-white/70 text-sm font-medium
                       hover:bg-white/[0.07] active:scale-[0.97] transition-all duration-150"
          >
            Sign In with a Different Account
          </button>
          <button
            onClick={() => router.back()}
            className="text-white/30 text-xs hover:text-white/50 transition-colors py-2"
          >
            ← Go back
          </button>
        </div>
      </div>

      <div className="absolute bottom-0 left-0 right-0 h-[env(safe-area-inset-bottom)]" />
    </main>
  );
}
