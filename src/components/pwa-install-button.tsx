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
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
    const ua = navigator.userAgent;
    const ios =
      /iphone|ipad|ipod/i.test(ua) &&
      !(window as any).MSStream &&
      !(window.navigator as any).standalone;
    setIsIOS(ios);
  }, []);

  // Don't render if:
  // - Not yet on client
  // - Already installed/standalone
  // - On Android/Desktop and the native prompt isn't ready yet (no point showing without it)
  if (!isClient || isStandalone || justInstalled) return null;
  if (!isIOS && !isInstallable) return null;

  const handleClick = async () => {
    trackPWAInstall('button_click');
    if (isIOS) {
      // iOS: show the Safari share-sheet guide
      setShowIOSGuide(true);
    } else {
      // Android / Desktop: directly trigger the native install — no guide needed
      const accepted = await promptInstall();
      if (accepted) trackPWAInstall('installed');
      else trackPWAInstall('dismissed');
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

      {/* iOS only: share-sheet guide */}
      <Dialog open={showIOSGuide} onOpenChange={setShowIOSGuide}>
        <DialogContent className="max-w-sm rounded-[2rem] p-8 border-none shadow-2xl bg-background">
          <DialogHeader className="mb-2">
            <div className="size-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary mx-auto mb-4">
              <Smartphone className="size-7" />
            </div>
            <DialogTitle className="text-xl font-black uppercase tracking-tighter text-center">
              Install EataLyft
            </DialogTitle>
            <DialogDescription className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground text-center mt-1">
              Add to Home Screen on iOS
            </DialogDescription>
          </DialogHeader>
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
        </DialogContent>
      </Dialog>
    </>
  );
}
