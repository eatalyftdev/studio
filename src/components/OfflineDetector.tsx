'use client';

import { useEffect, useState } from 'react';

export default function OfflineDetector() {
  const [isOffline, setIsOffline] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);

  useEffect(() => {
    const handleOffline = () => setIsOffline(true);
    const handleOnline = () => {
      setIsOffline(false);
      setReconnecting(false);
    };

    if (typeof window !== 'undefined') {
      setIsOffline(!navigator.onLine);
      window.addEventListener('offline', handleOffline);
      window.addEventListener('online', handleOnline);
    }

    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  const handleReconnect = () => {
    setReconnecting(true);
    setTimeout(() => {
      if (navigator.onLine) {
        setIsOffline(false);
        setReconnecting(false);
      } else {
        setReconnecting(false);
      }
    }, 2000);
  };

  if (!isOffline) return null;

  return (
    <div
      className="fixed inset-0 z-[9999] flex flex-col overflow-hidden"
      style={{ backgroundColor: '#101012', fontFamily: "'Space Grotesk', sans-serif" }}
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@300;400;500;600;700;900&display=swap');
        @keyframes pulse-ring {
          0%, 100% { opacity: 0.2; transform: scale(1); }
          50% { opacity: 0.5; transform: scale(1.04); }
        }
        @keyframes glitch-1 {
          0%, 100% { clip-path: inset(0 0 95% 0); transform: translate(-2px, 0); }
          20% { clip-path: inset(30% 0 50% 0); transform: translate(2px, 0); }
          40% { clip-path: inset(60% 0 20% 0); transform: translate(-2px, 0); }
          60% { clip-path: inset(80% 0 5% 0); transform: translate(2px, 0); }
          80% { clip-path: inset(10% 0 75% 0); transform: translate(-2px, 0); }
        }
        @keyframes glitch-2 {
          0%, 100% { clip-path: inset(50% 0 30% 0); transform: translate(2px, 0); }
          25% { clip-path: inset(10% 0 80% 0); transform: translate(-2px, 0); }
          50% { clip-path: inset(70% 0 10% 0); transform: translate(2px, 0); }
          75% { clip-path: inset(20% 0 60% 0); transform: translate(-2px, 0); }
        }
        .glitch-wrap { position: relative; display: inline-block; }
        .glitch-wrap::before {
          content: attr(data-text);
          position: absolute; inset: 0;
          color: #ff0000; opacity: 0.7;
          animation: glitch-1 3s infinite;
        }
        .glitch-wrap::after {
          content: attr(data-text);
          position: absolute; inset: 0;
          color: #ffffff; opacity: 0.5;
          animation: glitch-2 3s infinite 0.15s;
        }
        .ring-pulse { animation: pulse-ring 2.5s ease-in-out infinite; }
        .ring-pulse-slow { animation: pulse-ring 3.5s ease-in-out infinite 0.8s; }
        @keyframes scanline {
          0% { transform: translateY(-100%); }
          100% { transform: translateY(100vh); }
        }
        .scanline {
          position: fixed; left: 0; top: 0; width: 100%;
          height: 2px;
          background: linear-gradient(transparent, rgba(255,0,0,0.08), transparent);
          animation: scanline 4s linear infinite;
          pointer-events: none;
        }
      `}</style>

      <div className="scanline" />

      <div
        className="absolute inset-0"
        style={{
          background: 'radial-gradient(ellipse 600px 600px at 50% 50%, rgba(255,0,0,0.04) 0%, transparent 70%)',
        }}
      />
      <div
        className="absolute inset-0 opacity-10"
        style={{ backgroundImage: "url('https://www.transparenttextures.com/patterns/stardust.png')" }}
      />

      <header
        className="relative z-10 flex items-center justify-between px-6 h-16 w-full flex-shrink-0"
        style={{ backgroundColor: 'rgba(16,16,18,0.8)', backdropFilter: 'blur(8px)', borderBottom: '1px solid rgba(255,255,255,0.06)' }}
      >
        <span className="text-2xl font-black tracking-tighter uppercase" style={{ color: '#ff0000', letterSpacing: '-0.05em' }}>
          EataLyft
        </span>
        <div className="flex items-center gap-3" style={{ color: 'rgba(255,255,255,0.3)' }}>
          <span style={{ fontSize: 22 }}>👤</span>
          <span style={{ fontSize: 22 }}>🔔</span>
        </div>
      </header>

      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 pb-20">
        <div className="relative flex items-center justify-center mb-10" style={{ width: 240, height: 240 }}>
          <div
            className="absolute inset-0 rounded-full ring-pulse"
            style={{ border: '1px solid rgba(255,0,0,0.2)' }}
          />
          <div
            className="absolute rounded-full ring-pulse-slow"
            style={{ inset: 16, border: '1px solid rgba(255,0,0,0.12)' }}
          />
          <div
            className="absolute rounded-full"
            style={{ inset: 32, border: '1px solid rgba(255,0,0,0.28)' }}
          />

          <div className="relative flex flex-col items-center">
            <div
              className="glitch-wrap"
              data-text="📡"
              style={{ fontSize: 88, lineHeight: 1, filter: 'drop-shadow(0 0 18px rgba(255,0,0,0.55))' }}
            >
              📡
            </div>
            <div
              className="absolute -top-3 -right-6 px-2 py-1 rounded text-xs font-mono uppercase"
              style={{
                backgroundColor: 'rgba(26,26,29,0.95)',
                border: '1px solid rgba(255,255,255,0.08)',
                color: '#ff0000',
                letterSpacing: '0.1em',
                fontSize: 9,
                whiteSpace: 'nowrap',
              }}
            >
              STATUS: 404_OFFLINE
            </div>
          </div>
        </div>

        <div className="text-center max-w-xl mx-auto mb-10">
          <h1
            className="font-black uppercase leading-none mb-5"
            style={{ fontSize: 'clamp(2.5rem, 8vw, 5rem)', letterSpacing: '-0.03em', lineHeight: 1 }}
          >
            System{' '}
            <span className="italic" style={{ color: '#ff0000' }}>Signal</span>{' '}
            Lost
          </h1>
          <p style={{ color: 'rgba(255,255,255,0.55)', fontSize: '1.05rem', lineHeight: 1.7 }}>
            It seems you've drifted out of range. Check your connection to return to the future of mobility.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 w-full" style={{ maxWidth: 420, padding: '0 16px' }}>
          <button
            onClick={handleReconnect}
            disabled={reconnecting}
            style={{
              flex: 1,
              backgroundColor: '#ff0000',
              color: '#fff',
              fontWeight: 700,
              padding: '14px 28px',
              borderRadius: 12,
              border: 'none',
              cursor: reconnecting ? 'not-allowed' : 'pointer',
              boxShadow: '0 0 24px rgba(255,0,0,0.35)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              fontSize: 15,
              opacity: reconnecting ? 0.7 : 1,
              transition: 'all 0.2s',
              fontFamily: 'inherit',
            }}
          >
            <span style={{ fontSize: 18 }}>{reconnecting ? '⏳' : '🔄'}</span>
            {reconnecting ? 'Reconnecting...' : 'Try Reconnecting'}
          </button>
          <button
            onClick={() => window.location.href = '/'}
            style={{
              flex: 1,
              backgroundColor: 'rgba(255,255,255,0.05)',
              color: 'rgba(255,255,255,0.8)',
              fontWeight: 700,
              padding: '14px 28px',
              borderRadius: 12,
              border: '1px solid rgba(255,255,255,0.1)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              fontSize: 15,
              transition: 'all 0.2s',
              fontFamily: 'inherit',
            }}
          >
            <span style={{ fontSize: 18 }}>🏠</span>
            Go Back Home
          </button>
        </div>

        <div
          className="hidden xl:grid absolute bottom-28 left-6 gap-3"
          style={{ gridTemplateColumns: '1fr', width: 240, opacity: 0.4 }}
        >
          <div
            className="p-4 rounded-xl"
            style={{ backgroundColor: 'rgba(26,26,29,0.95)', border: '1px solid rgba(255,255,255,0.05)' }}
          >
            <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.4)', letterSpacing: '0.15em', textTransform: 'uppercase', marginBottom: 4 }}>
              Ping Status
            </div>
            <div style={{ color: '#ff0000', fontWeight: 700 }}>Request Timed Out</div>
          </div>
          <div
            className="p-4 rounded-xl"
            style={{ backgroundColor: 'rgba(26,26,29,0.95)', border: '1px solid rgba(255,255,255,0.05)' }}
          >
            <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.4)', letterSpacing: '0.15em', textTransform: 'uppercase', marginBottom: 4 }}>
              Grid Sector
            </div>
            <div style={{ color: '#fff', fontWeight: 700 }}>Unknown_Zone_01</div>
          </div>
        </div>

        <div
          className="hidden xl:block absolute bottom-28 right-6"
          style={{ opacity: 0.4 }}
        >
          <div
            className="p-4 rounded-xl"
            style={{ backgroundColor: 'rgba(26,26,29,0.95)', border: '1px solid rgba(255,255,255,0.05)', width: 240 }}
          >
            <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.4)', letterSpacing: '0.15em', textTransform: 'uppercase', marginBottom: 4 }}>
              Network Protocol
            </div>
            <div style={{ color: '#fff', fontWeight: 700, marginBottom: 8 }}>TCP/IP Signal Failure</div>
            <div style={{ height: 4, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 99, overflow: 'hidden' }}>
              <div style={{ height: '100%', width: '33%', backgroundColor: '#ff0000' }} />
            </div>
          </div>
        </div>
      </main>

      <nav
        className="md:hidden fixed bottom-0 left-0 w-full flex justify-around items-center px-4 z-20"
        style={{
          height: 72,
          backgroundColor: 'rgba(16,16,18,0.92)',
          backdropFilter: 'blur(12px)',
          borderTop: '1px solid rgba(255,255,255,0.08)',
        }}
      >
        {[
          { icon: '🏠', label: 'Home' },
          { icon: '📊', label: 'Activity' },
          { icon: '📶', label: 'Status', active: true },
          { icon: '👤', label: 'Profile' },
        ].map((item) => (
          <div
            key={item.label}
            className="flex flex-col items-center justify-center gap-1"
            style={{ color: item.active ? '#ff0000' : 'rgba(255,255,255,0.35)' }}
          >
            <span style={{ fontSize: item.active ? 22 : 20, transform: item.active ? 'scale(1.1)' : 'scale(1)' }}>
              {item.icon}
            </span>
            <span style={{ fontSize: 9, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase' }}>
              {item.label}
            </span>
          </div>
        ))}
      </nav>
    </div>
  );
}
