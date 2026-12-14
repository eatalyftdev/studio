'use client';

import { useEffect, useState } from 'react';
import { RefreshCw, WifiOff, Home } from 'lucide-react';

export default function OfflineDetector() {
  const [isOffline, setIsOffline] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);

  useEffect(() => {
    let active = true;

    const verifyConnectivity = async () => {
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        if (active) {
          setIsOffline(false);
          setReconnecting(false);
        }
        return;
      }
      try {
        const res = await fetch('/api/app-config?ping=1', {
          method: 'HEAD',
          cache: 'no-store',
          signal: AbortSignal.timeout(3500),
        });
        if (active) {
          setIsOffline(!res.ok && res.status >= 500);
          setReconnecting(false);
        }
      } catch {
        if (active && typeof navigator !== 'undefined' && !navigator.onLine) {
          setIsOffline(true);
        }
      }
    };

    const handleOffline = () => {
      void verifyConnectivity();
    };
    const handleOnline = () => {
      setIsOffline(false);
      setReconnecting(false);
    };

    void verifyConnectivity();
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    return () => {
      active = false;
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  const handleReconnect = async () => {
    setReconnecting(true);
    try {
      const res = await fetch('/api/app-config?ping=1', {
        method: 'HEAD',
        cache: 'no-store',
        signal: AbortSignal.timeout(4000),
      });
      if (res.ok || navigator.onLine) {
        setIsOffline(false);
      }
    } catch {
      if (navigator.onLine) setIsOffline(false);
    } finally {
      setReconnecting(false);
    }
  };

  if (!isOffline) return null;

  return (
    <div className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-background/95 p-6 text-center backdrop-blur-xl">
      <div className="mx-auto flex max-w-md flex-col items-center space-y-5 rounded-3xl border border-border bg-card p-8 shadow-2xl">
        <div className="flex size-16 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
          <WifiOff className="size-8" />
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-black tracking-tight text-foreground">
            Connection Interrupted
          </h1>
          <p className="text-sm text-muted-foreground">
            You appear to be offline. Reconnect to mobile data or Wi-Fi to continue using EataLyft.
          </p>
        </div>
        <div className="flex w-full flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={handleReconnect}
            disabled={reconnecting}
            className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-brand-gradient px-5 text-sm font-extrabold text-white shadow-sm disabled:opacity-60"
          >
            <RefreshCw className={reconnecting ? 'size-4 animate-spin' : 'size-4'} />
            {reconnecting ? 'Checking...' : 'Try Reconnecting'}
          </button>
          <button
            type="button"
            onClick={() => window.location.assign('/')}
            className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-border bg-background px-5 text-sm font-bold text-foreground"
          >
            <Home className="size-4" />
            Home
          </button>
        </div>
      </div>
    </div>
  );
}