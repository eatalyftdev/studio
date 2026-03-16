'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Download, Smartphone } from 'lucide-react';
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
      const accepted = await promptInstall();
      if (accepted) trackPWAInstall('installed');
      else trackPWAInstall('dismissed');
    } else {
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
              <Smartphone className="size-7" />
            </div>
            <DialogTitle className="text-xl font-black uppercase tracking-tighter text-center">
              Install EataLyft
            </DialogTitle>
            <DialogDescription className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground text-center mt-1">
              {isIOS ? 'Add to Home Screen on iOS' : 'Install to your device'}
            </DialogDescription>
          </DialogHeader>

          {isIOS ? (
            <div className="space-y-3 mt-4">
              {[
                { step: '1', text: <>Tap the <strong>Share</strong> button at the bottom of Safari (the box with an arrow pointing up)</> },
                { step: '2', text: <>Scroll down and tap <strong>"Add to Home Screen"</strong></> },
                { step: '3', text: <>Tap <strong>"Add"</strong> in the top right corner — the app icon will appear on your home screen</> },
              ].map(({ step, text }) => (
                <div key={step} className="flex items-start gap-3 p-4 bg-secondary/50 rounded-2xl">
                  <span className="text-base font-black text-primary shrink-0 w-5">{step}</span>
                  <p className="text-sm font-medium text-foreground">{text}</p>
                </div>
              ))}
            </div>
          ) : isAndroid ? (
            <div className="space-y-3 mt-4">
              <p className="text-xs text-muted-foreground text-center mb-2">Open this page in <strong>Chrome</strong> for the best install experience</p>
              {[
                { step: '1', text: <>Tap the <strong>⋮ menu</strong> in Chrome (top right corner)</> },
                { step: '2', text: <>Tap <strong>"Add to Home Screen"</strong> or <strong>"Install App"</strong></> },
                { step: '3', text: <>Tap <strong>"Add"</strong> — the EataLyft icon will appear on your home screen and open like a native app</> },
              ].map(({ step, text }) => (
                <div key={step} className="flex items-start gap-3 p-4 bg-secondary/50 rounded-2xl">
                  <span className="text-base font-black text-primary shrink-0 w-5">{step}</span>
                  <p className="text-sm font-medium text-foreground">{text}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-3 mt-4">
              {[
                { step: '1', text: <>Click the <strong>⋮ menu</strong> in your browser (top right corner)</> },
                { step: '2', text: <>Select <strong>"Install App"</strong> or <strong>"Add to Home Screen"</strong></> },
                { step: '3', text: <>Click <strong>"Install"</strong> to confirm</> },
              ].map(({ step, text }) => (
                <div key={step} className="flex items-start gap-3 p-4 bg-secondary/50 rounded-2xl">
                  <span className="text-base font-black text-primary shrink-0 w-5">{step}</span>
                  <p className="text-sm font-medium text-foreground">{text}</p>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
