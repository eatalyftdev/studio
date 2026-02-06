'use client';

import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Cookie, X, ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';

export default function CookieConsent() {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    // Check if consent has already been given
    const consent = localStorage.getItem('eatalyft_cookie_consent');
    if (!consent) {
      // Delay showing for better UX
      const timer = setTimeout(() => setIsVisible(true), 2000);
      return () => clearTimeout(timer);
    }
  }, []);

  const handleAccept = () => {
    localStorage.setItem('eatalyft_cookie_consent', 'accepted');
    setIsVisible(false);
  };

  const handleDecline = () => {
    localStorage.setItem('eatalyft_cookie_consent', 'declined');
    setIsVisible(false);
  };

  if (!isVisible) return null;

  return (
    <div className="fixed bottom-24 left-4 right-4 md:left-auto md:right-10 md:max-w-md z-[70] animate-in slide-in-from-bottom-10 fade-in duration-700">
      <div className="bg-background/95 backdrop-blur-2xl border border-border/50 rounded-[2rem] p-6 shadow-2xl shadow-black/50 overflow-hidden relative group">
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary to-transparent opacity-40"></div>
        
        <div className="flex items-start gap-4 mb-6">
          <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
            <Cookie size={24} />
          </div>
          <div className="flex-1 space-y-1">
            <h3 className="text-lg font-black uppercase tracking-tighter text-foreground leading-tight">Cookie Protocol</h3>
            <p className="text-xs text-muted-foreground font-medium leading-relaxed">
              Eatalyft uses digital nodes to enhance your mobility experience, analyze traffic, and support our global partners.
            </p>
          </div>
          <button onClick={() => setIsVisible(false)} className="text-muted-foreground hover:text-foreground transition-colors p-1">
            <X size={18} />
          </button>
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex gap-3">
            <Button onClick={handleAccept} className="flex-1 h-12 rounded-xl font-black uppercase tracking-widest text-[10px] shadow-lg shadow-primary/20">
              Accept All
            </Button>
            <Button variant="outline" onClick={handleDecline} className="flex-1 h-12 rounded-xl font-black uppercase tracking-widest text-[10px] border-border bg-transparent hover:bg-secondary">
              Strictly Required
            </Button>
          </div>
          <Link href="/cookie-policy" className="text-center text-[10px] font-bold text-primary hover:underline uppercase tracking-widest flex items-center justify-center gap-1.5 py-1">
            Explore Cookie Policy <ExternalLink size={10} />
          </Link>
        </div>
      </div>
    </div>
  );
}
