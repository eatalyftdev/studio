'use client';

import { useEffect, useState } from 'react';
import { usePWAInstall } from '@/hooks/use-pwa-install';
import { X, Download, Smartphone } from 'lucide-react';

export default function PWAInstallBanner() {
  const { isInstallable, isInstalled, isDismissed, promptInstall, dismiss } = usePWAInstall();
  const [visible, setVisible] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [iosAlreadyDismissed, setIosAlreadyDismissed] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const ua = navigator.userAgent;
    const ios =
      /iphone|ipad|ipod/i.test(ua) &&
      !(window as any).MSStream &&
      !(window.navigator as any).standalone;

    setIsIOS(ios);
    setIosAlreadyDismissed(sessionStorage.getItem('pwa_ios_dismissed') === 'true');

    const timer = setTimeout(() => setVisible(true), 2500);
    return () => clearTimeout(timer);
  }, []);

  const handleInstall = async () => {
    if (isIOS) {
      setShowIOSGuide(true);
      return;
    }
    await promptInstall();
  };

  const handleDismiss = () => {
    setVisible(false);
    dismiss();
    if (isIOS) {
      sessionStorage.setItem('pwa_ios_dismissed', 'true');
      setIosAlreadyDismissed(true);
    }
  };

  const shouldShow =
    visible &&
    !isInstalled &&
    !isDismissed &&
    (isInstallable || (isIOS && !iosAlreadyDismissed));

  if (!shouldShow) return null;

  return (
    <>
      <div
        className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[9999] w-[calc(100%-2rem)] max-w-sm"
        style={{ animation: 'slideUp 0.4s ease-out' }}
      >
        <div className="bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-700 overflow-hidden">
          <div className="flex items-start gap-3 p-4">
            <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-red-50 dark:bg-red-950 flex items-center justify-center">
              <img src="/favicon.png" alt="EataLyft" className="w-8 h-8 rounded-lg object-cover" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Install EataLyft
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Add to your home screen for faster access, offline support & push notifications.
              </p>
            </div>
            <button
              onClick={handleDismiss}
              className="flex-shrink-0 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 transition-colors"
              aria-label="Dismiss"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="px-4 pb-4 flex gap-2">
            <button
              onClick={handleInstall}
              className="flex-1 flex items-center justify-center gap-2 bg-red-600 hover:bg-red-700 text-white text-sm font-medium py-2.5 px-4 rounded-xl transition-colors"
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

      {showIOSGuide && (
        <div className="fixed inset-0 z-[10000] bg-black/60 backdrop-blur-sm flex items-end justify-center p-4">
          <div className="bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl w-full max-w-sm p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-red-600" />
                Add to Home Screen
              </h3>
              <button
                onClick={() => { setShowIOSGuide(false); handleDismiss(); }}
                className="text-zinc-400 hover:text-zinc-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <ol className="space-y-3 text-sm text-zinc-600 dark:text-zinc-300">
              <li className="flex items-start gap-3">
                <span className="flex-shrink-0 w-6 h-6 rounded-full bg-red-100 dark:bg-red-950 text-red-600 font-bold text-xs flex items-center justify-center">1</span>
                <span>Tap the <strong>Share</strong> button at the bottom of your browser <span className="text-lg leading-none">⎋</span></span>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex-shrink-0 w-6 h-6 rounded-full bg-red-100 dark:bg-red-950 text-red-600 font-bold text-xs flex items-center justify-center">2</span>
                <span>Scroll down and tap <strong>"Add to Home Screen"</strong></span>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex-shrink-0 w-6 h-6 rounded-full bg-red-100 dark:bg-red-950 text-red-600 font-bold text-xs flex items-center justify-center">3</span>
                <span>Tap <strong>"Add"</strong> to install EataLyft on your device</span>
              </li>
            </ol>
            <button
              onClick={() => { setShowIOSGuide(false); handleDismiss(); }}
              className="mt-5 w-full bg-red-600 hover:bg-red-700 text-white font-medium py-2.5 rounded-xl transition-colors text-sm"
            >
              Got it
            </button>
          </div>
        </div>
      )}

      <style jsx global>{`
        @keyframes slideUp {
          from { opacity: 0; transform: translateX(-50%) translateY(20px); }
          to   { opacity: 1; transform: translateX(-50%) translateY(0); }
        }
      `}</style>
    </>
  );
}
