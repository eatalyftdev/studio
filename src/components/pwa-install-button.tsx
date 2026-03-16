'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Download, Smartphone, Monitor } from 'lucide-react';
import { usePWAInstall } from '@/hooks/use-pwa-install';
import { trackPWAInstall } from '@/lib/analytics';
import { cn } from '@/lib/utils';

interface PWAInstallButtonProps {
  variant?: 'default' | 'outline' | 'ghost' | 'secondary';
  size?: 'sm' | 'default' | 'lg';
  className?: string;
  label?: string;
  fullWidth?: boolean;
  iconOnly?: boolean;
}

export function PWAInstallButton({
  variant = 'default',
  size = 'sm',
  className,
  label = 'Install App',
  fullWidth = false,
  iconOnly = false,
}: PWAInstallButtonProps) {
  const { isInstallable, isStandalone, justInstalled, promptInstall } = usePWAInstall();
  const [isIOS, setIsIOS] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [isClient, setIsClient] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);

  useEffect(() => {
    setIsClient(true);
    const ua = navigator.userAgent;
    const ios =
      /iphone|ipad|ipod/i.test(ua) &&
      !(window as any).MSStream &&
      !(window.navigator as any).standalone;
    setIsIOS(ios);
    setIsAndroid(/android/i.test(ua) && !ios);
  }, []);

  if (!isClient || isStandalone || justInstalled) return null;

  const handleClick = async () => {
    trackPWAInstall('button_click');
    if (isInstallable) {
      // Native browser install prompt available — triggers real PWA install (not shortcut)
      const accepted = await promptInstall();
      if (accepted) trackPWAInstall('installed');
      else trackPWAInstall('dismissed');
    } else {
      // No prompt available yet — show device-specific guide
      setShowGuide(true);
    }
  };

  return (
    <>
      <Button
        variant={variant}
        size={size}
        onClick={handleClick}
        className={cn(fullWidth && 'w-full', className)}
      >
        <Download className={cn('shrink-0', iconOnly ? 'size-4' : 'size-3.5 mr-1.5')} />
        {!iconOnly && label}
      </Button>

      <Dialog open={showGuide} onOpenChange={setShowGuide}>
        <DialogContent className="max-w-sm rounded-[2rem] p-8 border-none shadow-2xl bg-background">
          <DialogHeader className="mb-2">
            <div className="size-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary mx-auto mb-4">
              {isIOS ? <Smartphone className="size-7" /> : isAndroid ? <Smartphone className="size-7" /> : <Monitor className="size-7" />}
            </div>
            <DialogTitle className="text-xl font-black uppercase tracking-tighter text-center">
              Install EataLyft
            </DialogTitle>
            <DialogDescription className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground text-center mt-1">
              {isIOS ? 'Add to Home Screen on iOS' : isAndroid ? 'Install on Android' : 'Install on Desktop'}
            </DialogDescription>
          </DialogHeader>

          {isIOS ? (
            // iOS: Safari share sheet — only path for a true standalone install on iPhone/iPad
            <div className="space-y-3 mt-4">
              {[
                { step: '1', text: <>Open this page in <strong>Safari</strong> (required for iOS install)</> },
                { step: '2', text: <>Tap the <strong>Share</strong> button at the bottom of Safari (box with arrow pointing up)</> },
                { step: '3', text: <>Scroll down and tap <strong>"Add to Home Screen"</strong></> },
                { step: '4', text: <>Tap <strong>"Add"</strong> in the top-right corner — the app opens like a native app</> },
              ].map(({ step, text }) => (
                <div key={step} className="flex items-start gap-3 p-4 bg-secondary/50 rounded-2xl">
                  <span className="text-base font-black text-primary shrink-0 w-5">{step}</span>
                  <p className="text-sm font-medium text-foreground">{text}</p>
                </div>
              ))}
            </div>
          ) : isAndroid ? (
            // Android: direct install via address-bar icon — NOT Chrome menu "Add to Home Screen"
            // (Chrome menu creates a shortcut, not a real PWA install)
            <div className="space-y-3 mt-4">
              <p className="text-xs text-muted-foreground text-center mb-2">
                Open this page in <strong>Chrome</strong> — then look for the install icon
              </p>
              {[
                { step: '1', text: <>Open this page in <strong>Chrome</strong> on your Android device</> },
                { step: '2', text: <>Look for the <strong>install icon</strong> (a phone with a down-arrow) in the <strong>address bar</strong> on the right side</> },
                { step: '3', text: <>Tap it and tap <strong>"Install"</strong> — EataLyft opens as a full standalone app, not a browser shortcut</> },
              ].map(({ step, text }) => (
                <div key={step} className="flex items-start gap-3 p-4 bg-secondary/50 rounded-2xl">
                  <span className="text-base font-black text-primary shrink-0 w-5">{step}</span>
                  <p className="text-sm font-medium text-foreground">{text}</p>
                </div>
              ))}
              <p className="text-[11px] text-muted-foreground text-center pt-1">
                If the icon isn&apos;t visible yet, reload the page once in Chrome.
              </p>
            </div>
          ) : (
            // Desktop (Chrome/Edge/Brave): use the address-bar install icon
            <div className="space-y-3 mt-4">
              <p className="text-xs text-muted-foreground text-center mb-2">
                Works in <strong>Chrome</strong>, <strong>Edge</strong>, and <strong>Brave</strong>
              </p>
              {[
                { step: '1', text: <>Look for the <strong>install icon</strong> in your browser&apos;s <strong>address bar</strong> (a monitor or download symbol on the right side)</> },
                { step: '2', text: <>Click it and select <strong>"Install EataLyft"</strong></> },
                { step: '3', text: <>Click <strong>"Install"</strong> — EataLyft opens in its own window just like a desktop app</> },
              ].map(({ step, text }) => (
                <div key={step} className="flex items-start gap-3 p-4 bg-secondary/50 rounded-2xl">
                  <span className="text-base font-black text-primary shrink-0 w-5">{step}</span>
                  <p className="text-sm font-medium text-foreground">{text}</p>
                </div>
              ))}
              <p className="text-[11px] text-muted-foreground text-center pt-1">
                If the icon isn&apos;t visible, reload the page once in Chrome or Edge.
              </p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
