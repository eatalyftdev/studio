'use client';

import { useEffect, useState, useCallback } from 'react';
import { usePWAInstall } from '@/hooks/use-pwa-install';
import { X, Download, Smartphone, RefreshCw } from 'lucide-react';

const DISMISS_KEY = 'eatalyft_pwa_dismissed_until';
const DISMISS_DAYS = 7;

export default function PWAInstallBanner() {
  const { isInstallable, isStandalone, justInstalled, promptInstall } = usePWAInstall();
  const [visible, setVisible] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    setMounted(true);

    const ua = navigator.userAgent;
    const ios =
      /iphone|ipad|ipod/i.test(ua) &&
      !(window as any).MSStream &&
      !(window.navigator as any).standalone;
    setIsIOS(ios);

    // Check dismissal expiry
    const dismissedUntil = parseInt(localStorage.getItem(DISMISS_KEY) || '0');
    const isDismissed = Date.now() < dismissedUntil;

    if (!isDismissed) {
      // Show install banner after a short delay
      const timer = setTimeout(() => setVisible(true), 3000);
      return () => clearTimeout(timer);
    }
  }, []);

  // Watch for service worker updates (for existing users)
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    navigator.serviceWorker.ready.then((reg) => {
      reg.addEventListener('updatefound', () => {
        const newWorker = reg.installing;
        if (!newWorker) return;
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            // New version available
            setWaitingWorker(newWorker);
            setUpdateAvailable(true);
          }
        });
      });
    });

    // When controller changes (after skipWaiting), reload
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!refreshing) {
        refreshing = true;
        window.location.reload();
      }
    });
  }, []);

  const handleInstall = async () => {
    if (isIOS) {
      setShowIOSGuide(true);
      return;
    }
    await promptInstall();
  };

  const handleDismiss = useCallback(() => {
    const until = Date.now() + DISMISS_DAYS * 24 * 60 * 60 * 1000;
    localStorage.setItem(DISMISS_KEY, String(until));
    setVisible(false);
    setShowIOSGuide(false);
  }, []);

  const handleUpdate = useCallback(() => {
    if (waitingWorker) {
      waitingWorker.postMessage('SKIP_WAITING');
    }
    setUpdateAvailable(false);
  }, [waitingWorker]);

  if (!mounted) return null;
  if (isStandalone) return null;
  if (justInstalled) return null;

  return (
    <>
      {/* SW Update Banner — shown to existing users when a new version is cached */}
      {updateAvailable && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[9999] w-[calc(100%-2rem)] max-w-sm animate-in slide-in-from-top-4 duration-300">
          <div className="bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-700">
            <div className="flex items-start gap-3 p-4">
              <div className="flex-shrink-0 w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950 flex items-center justify-center">
                <RefreshCw className="w-5 h-5 text-blue-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Update Available</p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
                  A new version of EataLyft is ready. Refresh to get the latest.
                </p>
              </div>
              <button
                onClick={() => setUpdateAvailable(false)}
                className="flex-shrink-0 p-1 text-zinc-400 hover:text-zinc-600 transition-colors rounded-full"
                aria-label="Dismiss"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-4 pb-4">
              <button
                onClick={handleUpdate}
                className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-sm font-medium py-2.5 px-4 rounded-xl transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
                Refresh & Update
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Install Banner — shown to users who haven't installed the app */}
      {visible && (isInstallable || isIOS) && (
        <div
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[9998] w-[calc(100%-2rem)] max-w-sm"
          style={{ animation: 'pwaSlideUp 0.4s ease-out' }}
        >
          <div className="bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-700">
            <div className="flex items-start gap-3 p-4">
              <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-red-50 dark:bg-red-950 flex items-center justify-center">
                <img src="/favicon.png" alt="EataLyft" className="w-8 h-8 rounded-lg object-cover" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Install EataLyft
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
                  Add to your home screen for faster access, offline support & live notifications.
                </p>
              </div>
              <button
                onClick={handleDismiss}
                className="flex-shrink-0 p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 transition-colors rounded-full"
                aria-label="Dismiss"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-4 pb-4 flex gap-2">
              <button
                onClick={handleInstall}
                className="flex-1 flex items-center justify-center gap-2 bg-red-600 hover:bg-red-700 active:bg-red-800 text-white text-sm font-medium py-2.5 px-4 rounded-xl transition-colors"
              >
                <Download className="w-4 h-4" />
                Install App
              </button>
              <button
                onClick={handleDismiss}
                className="px-4 py-2.5 text-sm text-zinc-500 dark:text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 border border-zinc-200 dark:border-zinc-700 rounded-xl transition-colors"
              >
                Not now
              </button>
            </div>
          </div>
        </div>
      )}

      {/* iOS Step-by-step Guide */}
      {showIOSGuide && (
        <div className="fixed inset-0 z-[10000] bg-black/60 backdrop-blur-sm flex items-end justify-center p-4">
          <div
            className="bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl w-full max-w-sm p-5"
            style={{ animation: 'pwaSlideUp 0.3s ease-out' }}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-red-600" />
                Add to Home Screen
              </h3>
              <button
                onClick={handleDismiss}
                className="p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 transition-colors rounded-full"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <ol className="space-y-3 text-sm text-zinc-600 dark:text-zinc-300">
              <li className="flex items-start gap-3">
                <span className="flex-shrink-0 w-6 h-6 rounded-full bg-red-100 dark:bg-red-950 text-red-600 font-bold text-xs flex items-center justify-center">1</span>
                <span>Tap the <strong>Share</strong> button <span className="text-base">⎋</span> at the bottom of Safari</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex-shrink-0 w-6 h-6 rounded-full bg-red-100 dark:bg-red-950 text-red-600 font-bold text-xs flex items-center justify-center">2</span>
                <span>Scroll down and tap <strong>"Add to Home Screen"</strong></span>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex-shrink-0 w-6 h-6 rounded-full bg-red-100 dark:bg-red-950 text-red-600 font-bold text-xs flex items-center justify-center">3</span>
                <span>Tap <strong>"Add"</strong> in the top-right corner</span>
              </li>
            </ol>
            <button
              onClick={handleDismiss}
              className="mt-5 w-full bg-red-600 hover:bg-red-700 text-white font-medium py-2.5 rounded-xl transition-colors text-sm"
            >
              Got it
            </button>
          </div>
        </div>
      )}

      <style>{`
        @keyframes pwaSlideUp {
          from { opacity: 0; transform: translateX(-50%) translateY(16px); }
          to   { opacity: 1; transform: translateX(-50%) translateY(0); }
        }
      `}</style>
    </>
  );
}
