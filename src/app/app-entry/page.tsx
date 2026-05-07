'use client';

/**
 * @fileOverview EataLyft Horizon — PWA App Entry Controller
 *
 * This is the `start_url` for the main PWA manifest (/app-entry).
 * Every time the app is launched from the home screen, it lands here first.
 *
 * Flow:
 *  1. Wait for Firebase auth state to settle (isUserLoading → false)
 *  2. If no user         → redirect to /login
 *  3. If user exists     → load Firestore role → redirect to ROLE_DASHBOARD_MAP[role]
 *  4. If role unknown    → redirect to / (customer home, safest fallback)
 *  5. Session expiry is handled by middleware before this page renders
 *
 * Shows a premium fullscreen loading screen during the check.
 */

import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import { useUser, useFirestore } from '@/firebase';
import { getDashboardForRole } from '@/lib/role-routes';

type Phase = 'checking' | 'redirecting' | 'error';

export default function AppEntryPage() {
  const router = useRouter();
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const [phase, setPhase] = useState<Phase>('checking');
  const [statusText, setStatusText] = useState('Verifying session…');
  const didRedirect = useRef(false);

  useEffect(() => {
    if (isUserLoading) return;
    if (didRedirect.current) return;

    async function resolveAndRedirect() {
      didRedirect.current = true;

      if (!user) {
        setStatusText('Redirecting to login…');
        setPhase('redirecting');
        router.replace('/login');
        return;
      }

      setStatusText('Loading your dashboard…');

      let role: string | null = null;

      try {
        const snap = await getDoc(doc(firestore, 'users', user.uid));
        role = snap.exists() ? (snap.data()?.role as string | undefined) ?? null : null;
      } catch {
        role = null;
      }

      const destination = getDashboardForRole(role);

      /* Preserve ?source=pwa so analytics can attribute PWA launches */
      const source = new URLSearchParams(window.location.search).get('source');
      const target = source ? `${destination}?source=${source}` : destination;

      setStatusText('Launching…');
      setPhase('redirecting');
      router.replace(target);
    }

    resolveAndRedirect();
  }, [isUserLoading, user, firestore, router]);

  return (
    <main
      className="fixed inset-0 flex flex-col items-center justify-center bg-[#070707] overflow-hidden"
      aria-live="polite"
      aria-busy={phase === 'checking'}
    >
      {/* Background radial glow */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full bg-[#f20d0d]/5 blur-[120px]" />
      </div>

      <div className="relative flex flex-col items-center gap-8 px-6 text-center">
        {/* Logo mark */}
        <div className="flex items-center justify-center w-20 h-20 rounded-[22px] bg-[#f20d0d] shadow-[0_0_48px_rgba(242,13,13,0.45)]">
          <svg
            viewBox="0 0 40 40"
            fill="none"
            className="w-10 h-10"
            aria-hidden="true"
          >
            <path
              d="M20 4L35 30H5L20 4Z"
              fill="white"
              fillOpacity={0.95}
            />
            <circle cx="20" cy="26" r="4" fill="white" fillOpacity={0.6} />
          </svg>
        </div>

        {/* Wordmark */}
        <div className="flex flex-col items-center gap-1">
          <span className="text-white text-2xl font-bold tracking-tight">
            Eata<span className="text-[#f20d0d]">Lyft</span>
          </span>
          <span className="text-white/40 text-xs font-medium tracking-[0.18em] uppercase">
            Cameroon Super App
          </span>
        </div>

        {/* Animated spinner */}
        <div className="relative w-10 h-10">
          <div className="absolute inset-0 rounded-full border-2 border-white/[0.06]" />
          <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-[#f20d0d] animate-spin" />
        </div>

        {/* Status text */}
        <p
          key={statusText}
          className="text-white/50 text-sm font-medium tracking-wide animate-pulse"
        >
          {statusText}
        </p>
      </div>

      {/* Bottom safe-area spacer */}
      <div className="absolute bottom-0 left-0 right-0 h-[env(safe-area-inset-bottom)]" />
    </main>
  );
}
