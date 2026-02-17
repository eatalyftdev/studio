'use client';

import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Download, X, Smartphone, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { usePathname } from 'next/navigation';

/**
 * @fileOverview Smart PWA Install Prompt.
 * Triggers an ergonomic notification to install the Fleet terminal
 * for a high-fidelity native-like experience.
 */
export default function InstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isVisible, setIsVisible] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      // Prevent automatic browser prompt
      e.preventDefault();
      // Stash the event for manual trigger
      setDeferredPrompt(e);
      // Logic check: Only show if not already in standalone mode
      if (!window.matchMedia('(display-mode: standalone)').matches) {
        setIsVisible(true);
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;

    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    console.log(`[PWA] Install choice: ${outcome}`);

    setDeferredPrompt(null);
    setIsVisible(false);
  };

  if (!isVisible) return null;

  const isProvider = pathname.startsWith('/driver') || pathname.startsWith('/agent');
  const title = isProvider ? 'Install Fleet Terminal' : 'Install EataLyft Hub';

  return (
    <div className="fixed bottom-24 left-4 right-4 z-[100] animate-in slide-in-from-bottom-10 duration-700 max-w-lg mx-auto">
      <div className="bg-background/95 backdrop-blur-2xl border border-primary/20 rounded-[2rem] p-5 shadow-2xl shadow-black/50 flex items-center justify-between gap-4 overflow-hidden relative">
        <div className="absolute top-0 left-0 w-1 h-full bg-primary"></div>
        
        <div className="flex items-center gap-4">
          <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shrink-0 shadow-inner">
            <Smartphone size={24} />
          </div>
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
                <p className="text-foreground font-black uppercase tracking-tighter text-sm">{title}</p>
                <Badge variant="outline" className="text-[8px] h-4 font-black uppercase border-primary/20 text-primary">Native Sync</Badge>
            </div>
            <p className="text-muted-foreground text-[10px] font-bold uppercase tracking-widest mt-1 opacity-60">
                Faster Access • Real-time Radar
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button 
            onClick={handleInstallClick}
            className="bg-primary hover:bg-red-600 text-white font-black text-[10px] uppercase tracking-widest h-10 rounded-xl px-6 shadow-lg shadow-primary/20 transition-all active:scale-95"
          >
            Deploy
          </Button>
          <Button 
            variant="ghost" 
            size="icon" 
            onClick={() => setIsVisible(false)}
            className="text-muted-foreground hover:text-foreground h-10 w-10 rounded-xl"
          >
            <X size={18} />
          </Button>
        </div>
      </div>
    </div>
  );
}

function Badge({ children, className, variant }: any) {
    return <span className={cn("inline-flex items-center justify-center px-2 py-0.5 rounded text-[10px] font-bold border", className)}>{children}</span>;
}
