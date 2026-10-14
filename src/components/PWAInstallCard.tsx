'use client';

import { useState, useEffect } from 'react';
import { usePaymentSheetOpen } from '@/lib/payments/sheet-state';
import { usePWAInstall } from '@/hooks/use-pwa-install';
import { trackPWAInstall } from '@/lib/analytics';
import { Button } from '@/components/ui/button';
import { Smartphone, Share, Plus, Check, Download } from 'lucide-react';
import { cn } from '@/lib/utils';

function getDeviceType(): 'ios' | 'android' | 'desktop' {
  if (typeof window === 'undefined') return 'desktop';
  const ua = navigator.userAgent;
  if (/iphone|ipad|ipod/i.test(ua)) return 'ios';
  if (/android/i.test(ua)) return 'android';
  return 'desktop';
}

function getPlatformLabel(): string {
  const t = getDeviceType();
  if (t === 'ios') return 'iOS';
  if (t === 'android') return 'Android';
  return 'Desktop';
}

interface PWAInstallCardProps {
  className?: string;
}

export default function PWAInstallCard({ className }: PWAInstallCardProps) {
  const { isInstallable, isStandalone, promptInstall } = usePWAInstall();
  // A payment sheet owns attention while open — hide the install card meanwhile.
  const sheetOpen = usePaymentSheetOpen();
  const [isIOS, setIsIOS] = useState(false);
  const [isClient, setIsClient] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    setIsClient(true);
    setIsIOS(getDeviceType() === 'ios');
    const handler = () => {
      setInstalled(true);
      trackPWAInstall('installed');
    };
    window.addEventListener('appinstalled', handler);
    return () => window.removeEventListener('appinstalled', handler);
  }, []);

  async function handleInstall() {
    trackPWAInstall('button_click');
    if (isIOS) {
      setShowIOSGuide(true);
      return;
    }
    setInstalling(true);
    const accepted = await promptInstall();
    if (accepted) {
      setInstalled(true);
      trackPWAInstall('installed');
    } else {
      trackPWAInstall('dismissed');
    }
    setInstalling(false);
  }

  if (!isClient) return null;
  if (isStandalone || installed) return null;
  if (!isInstallable && !isIOS) return null;
  if (sheetOpen) return null;

  return (
    <>
      <div className={cn(
        "relative overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-primary/90 to-red-700 text-white p-8 shadow-2xl shadow-primary/20",
        className
      )}>
        <div className="absolute top-0 right-0 w-48 h-48 bg-white/5 rounded-full -translate-y-1/4 translate-x-1/4 blur-2xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-32 h-32 bg-black/10 rounded-full translate-y-1/4 -translate-x-1/4 blur-xl pointer-events-none" />

        <div className="relative z-10 space-y-5">
          <div className="flex items-center gap-4">
            <div className="size-14 rounded-2xl bg-white/15 backdrop-blur-sm border border-white/20 flex items-center justify-center shadow-inner">
              <Smartphone className="size-7" />
            </div>
            <div>
              <p className="text-[9px] font-black uppercase tracking-[0.3em] text-white/60 mb-1">Available for {getPlatformLabel()}</p>
              <h3 className="text-xl font-black uppercase tracking-tighter leading-none">Install EataLyft</h3>
            </div>
          </div>

          <p className="text-[11px] font-medium text-white/70 leading-relaxed uppercase tracking-widest">
            Get the full experience — faster access, offline support, and native notifications right on your home screen.
          </p>

          <div className="grid grid-cols-3 gap-3 py-2">
            {[
              { label: 'Instant Launch', icon: '⚡' },
              { label: 'Offline Ready', icon: '📡' },
              { label: 'Push Alerts', icon: '🔔' },
            ].map(f => (
              <div key={f.label} className="rounded-2xl bg-white/10 border border-white/10 p-3 text-center space-y-1">
                <span className="text-lg">{f.icon}</span>
                <p className="text-[8px] font-black uppercase tracking-wider text-white/70">{f.label}</p>
              </div>
            ))}
          </div>

          <Button
            onClick={handleInstall}
            disabled={installing}
            className="w-full h-14 rounded-2xl bg-white text-primary font-black uppercase tracking-widest text-xs hover:bg-white/90 active:scale-[0.98] transition-all shadow-lg"
          >
            {installing ? (
              <span className="flex items-center gap-2">
                <span className="animate-spin size-4 border-2 border-primary border-t-transparent rounded-full" />
                Installing...
              </span>
            ) : (
              <span className="flex items-center gap-2">
                <Download className="size-4" />
                {isIOS ? 'Add to Home Screen' : 'Install Now — It\'s Free'}
              </span>
            )}
          </Button>
        </div>
      </div>

      {showIOSGuide && (
        <IOSGuide onClose={() => setShowIOSGuide(false)} />
      )}
    </>
  );
}

function IOSGuide({ onClose }: { onClose: () => void }) {
  const steps = [
    { icon: Share, label: 'Tap the Share button', desc: 'Located in the bottom toolbar of Safari' },
    { icon: Plus, label: 'Select "Add to Home Screen"', desc: 'Scroll down in the share sheet to find it' },
    { icon: Check, label: 'Tap "Add" to confirm', desc: 'EataLyft will appear on your home screen' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm p-4" onClick={onClose}>
      <div
        className="w-full max-w-sm bg-background rounded-[2.5rem] p-6 shadow-2xl space-y-6 animate-in slide-in-from-bottom-4 duration-300"
        onClick={e => e.stopPropagation()}
      >
        <div className="text-center space-y-1">
          <div className="size-12 bg-primary/10 rounded-2xl flex items-center justify-center mx-auto mb-3">
            <Smartphone className="size-6 text-primary" />
          </div>
          <h3 className="text-lg font-black uppercase tracking-tighter">Add to Home Screen</h3>
          <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-medium">Follow these 3 steps in Safari</p>
        </div>

        <div className="space-y-3">
          {steps.map((s, i) => (
            <div key={i} className="flex items-center gap-4 p-4 rounded-2xl bg-secondary/50">
              <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
                <s.icon className="size-5" />
              </div>
              <div>
                <p className="text-xs font-black uppercase tracking-tight">{s.label}</p>
                <p className="text-[9px] text-muted-foreground uppercase tracking-wider font-medium mt-0.5">{s.desc}</p>
              </div>
            </div>
          ))}
        </div>

        <Button onClick={onClose} className="w-full h-12 rounded-2xl font-black uppercase tracking-widest text-[10px] bg-primary text-white">
          Got It
        </Button>
      </div>
    </div>
  );
}
