'use client';

import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import RippleSpinner from '@/components/shadcn-space/spinner/spinner-09';

/**
 * @fileOverview EataLyft Branded Splash Screen / Inline Spinner.
 * - Without className: full-screen animated splash shown during initial app load.
 * - With className: compact inline spinner for use inside buttons/cards.
 */
export default function LoadingSpinner({ className }: { className?: string } = {}) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setShow(true), 50);
    return () => clearTimeout(t);
  }, []);

  if (className) {
    return <RippleSpinner size="sm" className={cn('text-red-600', className)} />;
  }

  return (
    <div
      className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-[#1a0808] overflow-hidden"
      style={{ opacity: show ? 1 : 0, transition: 'opacity 0.3s ease' }}
    >
      {/* Background radial glow */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] rounded-full bg-red-600/10 blur-3xl" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[250px] h-[250px] rounded-full bg-red-600/20 blur-2xl" />
      </div>

      {/* Spinning orbit rings */}
      <div className="relative flex items-center justify-center mb-10">
        <div
          className="absolute w-36 h-36 rounded-full border-2 border-red-600/20"
          style={{ animation: 'orbitSpin 4s linear infinite' }}
        />
        <div
          className="absolute w-24 h-24 rounded-full border-2 border-red-600/40 border-t-red-600"
          style={{ animation: 'orbitSpin 2s linear infinite' }}
        />
        <div
          className="absolute w-14 h-14 rounded-full bg-red-600/10 border border-red-600/30"
          style={{ animation: 'orbitPulse 1.5s ease-in-out infinite' }}
        />
        <div className="relative z-10 w-12 h-12 rounded-2xl bg-red-600 flex items-center justify-center shadow-lg" style={{ boxShadow: '0 0 24px rgba(220,38,38,0.5)' }}>
          <span className="text-2xl font-black italic text-white select-none">E</span>
        </div>
      </div>

      {/* Wordmark */}
      <div className="text-center space-y-2 relative z-10">
        <h1
          className="text-4xl font-black uppercase tracking-tighter text-white"
          style={{ animation: 'fadeSlideUp 0.6s ease-out 0.1s both' }}
        >
          Eata<span className="text-red-500">Lyft</span>
        </h1>
        <p
          className="text-xs font-bold uppercase tracking-[0.3em] text-white/40"
          style={{ animation: 'fadeSlideUp 0.6s ease-out 0.25s both' }}
        >
          One App · Infinite Moves
        </p>
      </div>

      {/* Loading dots */}
      <div
        className="flex items-center gap-1.5 mt-10 relative z-10"
        style={{ animation: 'fadeSlideUp 0.6s ease-out 0.4s both' }}
      >
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="w-1.5 h-1.5 rounded-full bg-red-600"
            style={{ animation: `dotBounce 1.2s ease-in-out ${i * 0.2}s infinite` }}
          />
        ))}
      </div>

      <style>{`
        @keyframes orbitSpin {
          from { transform: rotate(0deg); }
          to   { transform: rotate(360deg); }
        }
        @keyframes orbitPulse {
          0%, 100% { opacity: 0.4; transform: scale(0.9); }
          50%       { opacity: 1;   transform: scale(1.1); }
        }
        @keyframes dotBounce {
          0%, 80%, 100% { transform: translateY(0);    opacity: 0.4; }
          40%            { transform: translateY(-6px); opacity: 1; }
        }
        @keyframes fadeSlideUp {
          from { opacity: 0; transform: translateY(12px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
}
