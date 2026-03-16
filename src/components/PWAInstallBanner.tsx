'use client';

import { useEffect, useState, useCallback } from 'react';
import { usePWAInstall } from '@/hooks/use-pwa-install';
import { X, Download, Smartphone, RefreshCw, CheckCircle2, Bell, ChevronUp } from 'lucide-react';

const DISMISS_KEY = 'eatalyft_pwa_dismissed_until';
const DISMISS_DAYS = 7;

export default function PWAInstallBanner() {
  const { isInstallable, isStandalone, justInstalled, promptInstall } = usePWAInstall();
  const [visible, setVisible] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [showAndroidGuide, setShowAndroidGuide] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [showSuccess, setShowSuccess] = useState(false);

  useEffect(() => {
    setMounted(true);

    const ua = navigator.userAgent;
    const ios =
      /iphone|ipad|ipod/i.test(ua) &&
      !(window as any).MSStream &&
      !(window.navigator as any).standalone;
    const android = /android/i.test(ua) && !ios;
    setIsIOS(ios);
    setIsAndroid(android);

    const dismissedUntil = parseInt(localStorage.getItem(DISMISS_KEY) || '0');
    const isDismissed = Date.now() < dismissedUntil;

    if (!isDismissed && (ios || android)) {
      const timer = setTimeout(() => setVisible(true), 3500);
      return () => clearTimeout(timer);
    }
  }, []);

  // Show banner when prompt becomes available on Android
  useEffect(() => {
    if (isInstallable && !isStandalone) {
      const dismissedUntil = parseInt(localStorage.getItem(DISMISS_KEY) || '0');
      if (Date.now() >= dismissedUntil) setVisible(true);
    }
  }, [isInstallable, isStandalone]);

  // Show success animation when app is freshly installed
  useEffect(() => {
    if (justInstalled) {
      setShowSuccess(true);
      setVisible(false);
      const t = setTimeout(() => setShowSuccess(false), 4500);
      return () => clearTimeout(t);
    }
  }, [justInstalled]);

  // Watch for service worker updates
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    navigator.serviceWorker.ready.then((reg) => {
      reg.addEventListener('updatefound', () => {
        const newWorker = reg.installing;
        if (!newWorker) return;
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            setWaitingWorker(newWorker);
            setUpdateAvailable(true);
          }
        });
      });
    });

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
    if (isInstallable) {
      const accepted = await promptInstall();
      if (accepted) setVisible(false);
    } else if (isAndroid) {
      setShowAndroidGuide(true);
    }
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

  return (
    <>
      {/* ✅ Install Success Overlay */}
      {showSuccess && (
        <div
          className="fixed inset-0 z-[10001] flex flex-col items-center justify-center bg-[#0d0d0d]/96 backdrop-blur-md"
          style={{ animation: 'successFadeIn 0.4s ease-out' }}
        >
          <div className="flex flex-col items-center gap-6 text-center px-8">
            <div className="relative w-28 h-28 flex items-center justify-center">
              <div
                className="absolute inset-0 rounded-full border-4 border-green-500/30"
                style={{ animation: 'successRing 0.8s ease-out 0.2s both' }}
              />
              <div
                className="absolute inset-2 rounded-full border-2 border-green-500/50"
                style={{ animation: 'successRing 0.8s ease-out 0.4s both' }}
              />
              <div
                className="w-20 h-20 rounded-full bg-green-500/20 flex items-center justify-center"
                style={{ animation: 'successPop 0.5s cubic-bezier(0.34,1.56,0.64,1) 0.3s both' }}
              >
                <CheckCircle2 className="w-10 h-10 text-green-400" />
              </div>
            </div>

            <div style={{ animation: 'fadeSlideUp 0.5s ease-out 0.5s both' }}>
              <h2 className="text-2xl font-black text-white mb-2">
                Eata<span className="text-red-500">Lyft</span> Installed!
              </h2>
              <p className="text-sm text-white/60 font-medium leading-relaxed">
                Your app is ready. Open it from your<br />home screen for the full experience.
              </p>
            </div>

            <div
              className="flex items-center gap-2 px-4 py-2 bg-white/5 rounded-full border border-white/10"
              style={{ animation: 'fadeSlideUp 0.5s ease-out 0.7s both' }}
            >
              <Bell className="w-3.5 h-3.5 text-red-400" />
              <span className="text-[10px] font-bold uppercase tracking-widest text-white/50">
                Live tracking · Push alerts · All roles
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 🔄 App Update Notification — shown in both browser and installed PWA */}
      {updateAvailable && (
        <div
          className="fixed top-4 left-1/2 -translate-x-1/2 z-[9999] w-[calc(100%-2rem)] max-w-sm"
          style={{ animation: 'slideDown 0.35s cubic-bezier(0.34,1.56,0.64,1)' }}
        >
          <div className="bg-zinc-900 rounded-2xl shadow-2xl border border-zinc-700/60 overflow-hidden">
            <div className="flex items-center gap-3 p-4">
              <div className="flex-shrink-0 w-10 h-10 rounded-xl bg-blue-950 flex items-center justify-center">
                <RefreshCw className="w-5 h-5 text-blue-400" style={{ animation: 'spinOnce 1s ease-out' }} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-white">New Version Ready</p>
                <p className="text-xs text-zinc-400 mt-0.5">EataLyft has been updated. Reload for the latest.</p>
              </div>
              <button
                onClick={() => setUpdateAvailable(false)}
                className="p-1 text-zinc-500 hover:text-zinc-300 transition-colors rounded-full"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex border-t border-zinc-700/60">
              <button
                onClick={() => setUpdateAvailable(false)}
                className="flex-1 py-2.5 text-xs font-medium text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50 transition-colors"
              >
                Later
              </button>
              <button
                onClick={handleUpdate}
                className="flex-1 py-2.5 text-xs font-bold text-blue-400 hover:text-blue-300 hover:bg-blue-950/30 border-l border-zinc-700/60 transition-colors"
              >
                Reload Now
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 📲 Install Banner */}
      {visible && !isStandalone && !justInstalled && (isInstallable || isIOS) && (
        <div
          className="fixed bottom-5 left-4 right-4 z-[9998] max-w-lg mx-auto"
          style={{ animation: 'slideUp 0.4s cubic-bezier(0.34,1.56,0.64,1)' }}
        >
          <div className="bg-zinc-900 rounded-2xl shadow-2xl border border-zinc-700/60 overflow-hidden">
            <div className="flex items-center gap-3 p-4">
              <div
                className="flex-shrink-0 w-12 h-12 rounded-2xl bg-red-600 flex items-center justify-center shadow-lg"
                style={{ boxShadow: '0 4px 16px rgba(220,38,38,0.4)' }}
              >
                <span className="text-xl font-black italic text-white">E</span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-white leading-tight">Install EataLyft</p>
                <p className="text-xs text-zinc-400 mt-0.5 leading-relaxed">
                  {isIOS
                    ? 'Add to Home Screen for the full app experience'
                    : 'Offline ready · Push alerts · Instant access'}
                </p>
              </div>
              <button
                onClick={handleDismiss}
                className="flex-shrink-0 p-1.5 text-zinc-500 hover:text-zinc-300 transition-colors rounded-full"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex border-t border-zinc-700/60">
              <button
                onClick={handleDismiss}
                className="flex-1 py-2.5 text-xs font-medium text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50 transition-colors"
              >
                Not now
              </button>
              <button
                onClick={handleInstall}
                className="flex-1 py-2.5 text-xs font-bold text-white bg-red-600 hover:bg-red-500 transition-colors flex items-center justify-center gap-1.5 border-l border-zinc-700/60"
              >
                {isIOS ? (
                  <><ChevronUp className="w-3.5 h-3.5" /> How to Install</>
                ) : (
                  <><Download className="w-3.5 h-3.5" /> Install App</>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 🤖 Android Guide (when prompt is not available) */}
      {showAndroidGuide && (
        <div className="fixed inset-0 z-[10000] bg-black/70 backdrop-blur-sm flex items-end justify-center p-4">
          <div
            className="bg-zinc-900 rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden border border-zinc-700/60"
            style={{ animation: 'slideUp 0.3s ease-out' }}
          >
            <div className="flex items-center justify-between p-5 border-b border-zinc-700/60">
              <div className="flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-red-500" />
                <h3 className="font-bold text-white text-sm">Install EataLyft on Android</h3>
              </div>
              <button onClick={() => setShowAndroidGuide(false)} className="p-1 text-zinc-500 hover:text-zinc-300 transition-colors rounded-full">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-zinc-400">Open this page in <strong className="text-zinc-200">Chrome</strong> for the best experience, then:</p>
              {[
                { step: 1, icon: '⋮', text: 'Tap the <strong>menu button</strong> (⋮) in the top-right corner of Chrome' },
                { step: 2, icon: '➕', text: 'Tap <strong>"Add to Home Screen"</strong> or <strong>"Install App"</strong>' },
                { step: 3, icon: '✓',  text: 'Tap <strong>"Add"</strong> — EataLyft opens like a native app' },
              ].map(({ step, icon, text }) => (
                <div key={step} className="flex items-start gap-3">
                  <div className="flex-shrink-0 w-8 h-8 rounded-full bg-red-600/20 border border-red-600/30 text-red-400 font-bold text-xs flex items-center justify-center">
                    {step}
                  </div>
                  <span className="flex-1 pt-1 text-xs text-zinc-300 leading-relaxed" dangerouslySetInnerHTML={{ __html: text }} />
                  <span className="text-lg">{icon}</span>
                </div>
              ))}
            </div>
            <div className="p-4 pt-0">
              <button
                onClick={() => setShowAndroidGuide(false)}
                className="w-full bg-red-600 hover:bg-red-500 text-white font-bold py-3 rounded-xl transition-colors text-sm"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 🍎 iOS Guide */}
      {showIOSGuide && (
        <div className="fixed inset-0 z-[10000] bg-black/70 backdrop-blur-sm flex items-end justify-center p-4">
          <div
            className="bg-zinc-900 rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden border border-zinc-700/60"
            style={{ animation: 'slideUp 0.3s ease-out' }}
          >
            <div className="flex items-center justify-between p-5 border-b border-zinc-700/60">
              <div className="flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-red-500" />
                <h3 className="font-bold text-white text-sm">Add to Home Screen</h3>
              </div>
              <button onClick={handleDismiss} className="p-1 text-zinc-500 hover:text-zinc-300 transition-colors rounded-full">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              {[
                { step: 1, icon: '⎋', text: 'Tap the <strong>Share</strong> button at the bottom of Safari' },
                { step: 2, icon: '➕', text: 'Scroll and tap <strong>"Add to Home Screen"</strong>' },
                { step: 3, icon: '✓',  text: 'Tap <strong>"Add"</strong> in the top-right corner' },
              ].map(({ step, icon, text }) => (
                <div key={step} className="flex items-start gap-3">
                  <div className="flex-shrink-0 w-8 h-8 rounded-full bg-red-600/20 border border-red-600/30 text-red-400 font-bold text-xs flex items-center justify-center">
                    {step}
                  </div>
                  <span className="flex-1 pt-1 text-xs text-zinc-300 leading-relaxed" dangerouslySetInnerHTML={{ __html: text }} />
                  <span className="text-lg">{icon}</span>
                </div>
              ))}
            </div>
            <div className="p-4 pt-0">
              <button
                onClick={handleDismiss}
                className="w-full bg-red-600 hover:bg-red-500 text-white font-bold py-3 rounded-xl transition-colors text-sm"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        @keyframes slideUp {
          from { opacity: 0; transform: translateY(24px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes slideDown {
          from { opacity: 0; transform: translateX(-50%) translateY(-16px); }
          to   { opacity: 1; transform: translateX(-50%) translateY(0); }
        }
        @keyframes successFadeIn {
          from { opacity: 0; }
          to   { opacity: 1; }
        }
        @keyframes successRing {
          from { opacity: 0; transform: scale(0.6); }
          to   { opacity: 1; transform: scale(1); }
        }
        @keyframes successPop {
          from { opacity: 0; transform: scale(0.3); }
          to   { opacity: 1; transform: scale(1); }
        }
        @keyframes fadeSlideUp {
          from { opacity: 0; transform: translateY(12px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes spinOnce {
          from { transform: rotate(0deg); }
          to   { transform: rotate(360deg); }
        }
      `}</style>
    </>
  );
}
