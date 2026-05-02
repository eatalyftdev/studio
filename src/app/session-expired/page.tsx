'use client';

/**
 * @fileOverview EataLyft Horizon — Session Expired UX
 *
 * Shown by the edge middleware when a session cookie is present but
 * invalid/expired. Displays a friendly message then redirects the
 * user to their role-specific login page after a short delay.
 *
 * Query params (set by middleware):
 *   ?next=<encoded-path>   — the originally requested path (optional)
 *   ?login=<encoded-path>  — the login page to redirect to (optional)
 */

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';

const REDIRECT_DELAY_MS = 2000;

function SessionExpiredInner() {
  const router = useRouter();
  const params = useSearchParams();
  const [countdown, setCountdown] = useState(2);

  const loginPath = params.get('login') || '/login';

  useEffect(() => {
    /* Countdown ticker */
    const ticker = setInterval(() => {
      setCountdown((c) => Math.max(0, c - 1));
    }, 1000);

    /* Final redirect */
    const timer = setTimeout(() => {
      router.replace(loginPath);
    }, REDIRECT_DELAY_MS);

    return () => {
      clearInterval(ticker);
      clearTimeout(timer);
    };
  }, [loginPath, router]);

  return (
    <main className="fixed inset-0 flex flex-col items-center justify-center bg-[#070707] px-6 overflow-hidden">
      {/* Radial glow */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] rounded-full bg-amber-500/5 blur-[100px]" />
      </div>

      <div className="relative flex flex-col items-center gap-6 max-w-sm text-center">
        {/* Icon */}
        <div className="flex items-center justify-center w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/20">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            strokeWidth={1.5}
            stroke="currentColor"
            className="w-8 h-8 text-amber-400"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z"
            />
          </svg>
        </div>

        {/* Headline */}
        <div className="flex flex-col gap-2">
          <h1 className="text-white text-xl font-bold tracking-tight">
            Session Expired
          </h1>
          <p className="text-white/50 text-sm leading-relaxed">
            Your session has timed out for security. You'll be redirected to sign in again.
          </p>
        </div>

        {/* Progress bar */}
        <div className="w-full max-w-xs">
          <div className="h-1 w-full bg-white/[0.06] rounded-full overflow-hidden">
            <div
              className="h-full bg-amber-400 rounded-full transition-all ease-linear"
              style={{
                width: '100%',
                animation: `shrink ${REDIRECT_DELAY_MS}ms linear forwards`,
              }}
            />
          </div>
        </div>

        {/* Countdown message */}
        <p className="text-white/30 text-xs font-medium tracking-wide">
          Redirecting to login in {countdown}s…
        </p>

        {/* Manual redirect link */}
        <button
          onClick={() => router.replace(loginPath)}
          className="text-[#f20d0d] text-sm font-medium hover:text-red-400 transition-colors underline-offset-4 hover:underline"
        >
          Sign in now
        </button>
      </div>

      {/* Shrink keyframe */}
      <style>{`
        @keyframes shrink {
          from { width: 100%; }
          to   { width: 0%;   }
        }
      `}</style>

      <div className="absolute bottom-0 left-0 right-0 h-[env(safe-area-inset-bottom)]" />
    </main>
  );
}

export default function SessionExpiredPage() {
  return (
    <Suspense>
      <SessionExpiredInner />
    </Suspense>
  );
}
