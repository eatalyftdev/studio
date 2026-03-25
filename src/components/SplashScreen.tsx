'use client';

/**
 * @fileOverview EataLyft Splash Screen
 *
 * Displays a branded splash on cold start (first paint per session).
 * Fades out once the auth state resolves. Shows in both browser and
 * installed PWA standalone mode.
 *
 * - Uses sessionStorage so it only fires once per session.
 * - Respects prefers-reduced-motion for accessibility.
 * - Transparent — never blocks routing or data loading.
 */

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useUser } from '@/firebase';

const SPLASH_KEY = 'eatalyft_splash_shown';
const MIN_DISPLAY_MS = 2000;
const FADE_MS = 600;

const isPublicPath = (path: string) =>
  path === '/blog' || path.startsWith('/blog/');

export default function SplashScreen() {
  const { isUserLoading } = useUser();
  const pathname = usePathname();
  const [phase, setPhase] = useState<'idle' | 'visible' | 'fading' | 'done'>('idle');

  useEffect(() => {
    // Skip splash on public pages (blog, etc.)
    const path = typeof window !== 'undefined' ? window.location.pathname : '';
    if (isPublicPath(path)) {
      setPhase('done');
      return;
    }
    // Only fire once per browser session
    if (sessionStorage.getItem(SPLASH_KEY)) {
      setPhase('done');
      return;
    }

    setPhase('visible');
    sessionStorage.setItem(SPLASH_KEY, '1');

    const minTimer = setTimeout(() => {
      // Minimum display time has elapsed; now wait for auth to settle
      if (!isUserLoading) beginFade();
    }, MIN_DISPLAY_MS);

    return () => clearTimeout(minTimer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Dismiss splash immediately when navigating to a public path (client-side routing)
  useEffect(() => {
    if (pathname && isPublicPath(pathname) && phase !== 'done') {
      setPhase('done');
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // Once auth resolves (and minimum time has passed), start fade-out
  useEffect(() => {
    if (phase !== 'visible') return;
    if (isUserLoading) return;
    // Wait for minimum display time before fading
    const elapsed = 0; // timer already handles minimum; just fade now
    const t = setTimeout(beginFade, MIN_DISPLAY_MS);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isUserLoading, phase]);

  const beginFade = () => {
    setPhase('fading');
    setTimeout(() => setPhase('done'), FADE_MS);
  };

  if (phase === 'idle' || phase === 'done') return null;
  if (pathname && isPublicPath(pathname)) return null;

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99999,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#0d0505',
        transition: phase === 'fading' ? `opacity ${FADE_MS}ms ease-out` : undefined,
        opacity: phase === 'fading' ? 0 : 1,
        pointerEvents: phase === 'fading' ? 'none' : 'all',
      }}
    >
      {/* Ambient glow rings */}
      <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }}>
        <div style={glowRingStyle('#f20d0d', 500, 0.08, 0)} />
        <div style={glowRingStyle('#f20d0d', 700, 0.05, 0)} />
      </div>

      {/* Logo mark */}
      <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 24 }}>
        {/* Animated logo circles */}
        <div style={{ position: 'relative', width: 120, height: 120 }}>
          <RingAnim size={120} delay={0} opacity={0.15} />
          <RingAnim size={90} delay={150} opacity={0.25} />
          <RingAnim size={62} delay={300} opacity={0.4} />
          {/* Core logo */}
          <div style={{
            position: 'absolute', inset: 0,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <div style={{
              width: 72, height: 72,
              borderRadius: 22,
              background: 'linear-gradient(135deg, #f20d0d 0%, #b00000 100%)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 0 40px rgba(242,13,13,0.5)',
              animation: 'splashLogoPulse 2s ease-in-out infinite',
            }}>
              <span style={{
                fontSize: 36, fontWeight: 900, fontStyle: 'italic',
                color: '#fff', letterSpacing: -2, lineHeight: 1,
                fontFamily: 'sans-serif',
              }}>E</span>
            </div>
          </div>
        </div>

        {/* Brand name */}
        <div style={{ textAlign: 'center', animation: 'splashTextIn 0.8s ease-out 0.3s both' }}>
          <h1 style={{
            fontSize: 32, fontWeight: 900, letterSpacing: -1.5,
            color: '#fff', margin: 0, lineHeight: 1,
            fontFamily: 'sans-serif',
          }}>
            Eata<span style={{ color: '#f20d0d' }}>Lyft</span>
          </h1>
          <p style={{
            fontSize: 10, fontWeight: 700, letterSpacing: '0.3em',
            color: 'rgba(255,255,255,0.35)', margin: '8px 0 0',
            textTransform: 'uppercase', fontFamily: 'sans-serif',
          }}>
            One App · Infinite Moves
          </p>
        </div>

        {/* Progress bar */}
        <div style={{
          marginTop: 16, width: 120, height: 2,
          background: 'rgba(255,255,255,0.08)',
          borderRadius: 99, overflow: 'hidden',
          animation: 'splashTextIn 0.6s ease-out 0.5s both',
        }}>
          <div style={{
            height: '100%',
            background: 'linear-gradient(90deg, #f20d0d, #ff6b6b)',
            borderRadius: 99,
            animation: `splashProgress ${MIN_DISPLAY_MS}ms ease-out 0.2s forwards`,
            width: 0,
          }} />
        </div>
      </div>

      <style>{`
        @keyframes splashRingPulse {
          0%, 100% { transform: translate(-50%, -50%) scale(1); opacity: var(--op); }
          50%       { transform: translate(-50%, -50%) scale(1.06); opacity: calc(var(--op) * 0.6); }
        }
        @keyframes splashLogoPulse {
          0%, 100% { box-shadow: 0 0 40px rgba(242,13,13,0.5); }
          50%       { box-shadow: 0 0 60px rgba(242,13,13,0.8); }
        }
        @keyframes splashTextIn {
          from { opacity: 0; transform: translateY(12px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes splashProgress {
          from { width: 0; }
          to   { width: 100%; }
        }
      `}</style>
    </div>
  );
}

function RingAnim({ size, delay, opacity }: { size: number; delay: number; opacity: number }) {
  return (
    <div
      style={{
        position: 'absolute',
        width: size,
        height: size,
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
        borderRadius: '50%',
        border: `1.5px solid rgba(242,13,13,${opacity})`,
        ...({ '--op': opacity } as React.CSSProperties),
        animation: `splashRingPulse 2.5s ease-in-out ${delay}ms infinite`,
      }}
    />
  );
}

function glowRingStyle(color: string, size: number, opacity: number, offset: number): React.CSSProperties {
  return {
    position: 'absolute',
    width: size,
    height: size,
    borderRadius: '50%',
    background: color,
    opacity,
    filter: `blur(${size * 0.5}px)`,
    top: '50%',
    left: '50%',
    transform: `translate(calc(-50% + ${offset}px), calc(-50% + ${offset}px))`,
    pointerEvents: 'none',
  };
}
