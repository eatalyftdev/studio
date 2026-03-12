'use client';

import { useEffect, useState } from 'react';
import { usePWAInstall } from '@/hooks/use-pwa-install';
import { X, Download, Smartphone } from 'lucide-react';

export default function PWAInstallBanner() {
  const { isInstallable, isStandalone, justInstalled, promptInstall } = usePWAInstall();
  const [dismissed, setDismissed] = useState(false);
  const [visible, setVisible] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);

    const ua = navigator.userAgent;
    const ios =
      /iphone|ipad|ipod/i.test(ua) &&
      !(window as any).MSStream &&
      !(window.navigator as any).standalone;
    setIsIOS(ios);

    // Show the banner after a short delay so the page settles first
    const timer = setTimeout(() => setVisible(true), 2000);
    return () => clearTimeout(timer);
  }, []);

  // Don't render anything until client-side to prevent hydration mismatch
  if (!mounted) return null;

  // Never show when already running as an installed PWA
  if (isStandalone) return null;

  // Hide after user installs
  if (justInstalled) return null;

  // Hide if dismissed this session
  if (dismissed) return null;

  // Only show if the browser supports install OR if it's iOS
  const canShow = isInstallable || isIOS;
  if (!canShow || !visible) return null;

  const handleInstall = async () => {
    if (isIOS) {
      setShowIOSGuide(true);
      return;
    }
    await promptInstall();
  };

  const handleDismiss = () => {
    setDismissed(true);
    setShowIOSGuide(false);
  };

  return (
    <>
      {/* Install Banner */}
      <div
        className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[9999] w-[calc(100%-2rem)] max-w-sm"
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

      {/* iOS Step-by-step Guide Modal */}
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
