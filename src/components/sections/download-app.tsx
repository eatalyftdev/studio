'use client';

import React from 'react';
import Image from 'next/image';
import { useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import { AppleLogo, GooglePlayLogo } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Sparkles, Globe, ShieldCheck, Camera, Loader2, LayoutGrid } from 'lucide-react';
import { PWAInstallButton } from '@/components/pwa-install-button';

export default function DownloadAppSection() {
  const firestore = useFirestore();

  const showcaseRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return doc(firestore, 'system/settings/app_showcase', 'config');
  }, [firestore]);

  const { data: showcase, isLoading } = useDoc<any>(showcaseRef);

  if (isLoading) return null;

  const title = showcase?.title || "Stay connected effortlessly with our social mobile app";
  const description = showcase?.description || "Discover a seamless way to connect, share, and engage with our powerful social mobile app. Stay in touch effortlessly, anytime, anywhere.";
  const leftScreen = showcase?.leftScreenUrl || "/icons/icon-512x512.png";
  const centerScreen = showcase?.centerScreenUrl || "/icons/icon-512x512.png";
  const rightScreen = showcase?.rightScreenUrl || "/icons/icon-512x512.png";
  const footerText = showcase?.footerText || "Connected by Thousands of Eatalyft Communities";
  const iosUrl = showcase?.iosUrl?.trim() || null;
  const androidUrl = showcase?.androidUrl || "https://play.google.com/store/apps/details?id=com.zeego.user";

  return (
    <section id="download" className="py-24 bg-secondary/30 overflow-hidden relative">
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full h-full max-w-4xl bg-primary/5 rounded-full blur-[120px] -z-10"></div>

      <div className="container mx-auto px-4 md:px-6">
        <div className="max-w-4xl mx-auto flex flex-col items-center text-center space-y-10">

          <div className="space-y-6">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white dark:bg-white/5 border border-border shadow-sm">
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">Experience Eatalyft</span>
            </div>
            <h2 className="text-4xl md:text-7xl font-black font-headline text-foreground uppercase tracking-tighter leading-[0.9] text-balance">
              {title}
            </h2>
            <p className="text-sm md:text-base text-muted-foreground font-medium max-w-2xl mx-auto leading-relaxed uppercase tracking-widest opacity-80">
              {description}
            </p>
          </div>

          <div className="flex flex-wrap justify-center gap-4">
            {iosUrl ? (
              <Button
                size="lg"
                className="h-16 px-8 rounded-2xl bg-black text-white hover:bg-zinc-900 border border-white/10 shadow-2xl transition-all active:scale-95 group"
                asChild
              >
                <a href={iosUrl} target="_blank" rel="noopener noreferrer">
                  <AppleLogo className="h-8 w-8 mr-3 group-hover:scale-110 transition-transform" />
                  <div className="text-left leading-none">
                    <p className="text-[10px] font-black uppercase tracking-widest opacity-60 mb-1">Download on the</p>
                    <p className="text-lg font-black uppercase tracking-tighter">App Store</p>
                  </div>
                </a>
              </Button>
            ) : null}
            <Button
              size="lg"
              className="h-16 px-8 rounded-2xl bg-black text-white hover:bg-zinc-900 border border-white/10 shadow-2xl transition-all active:scale-95 group"
              asChild
            >
              <a href={androidUrl} target="_blank" rel="noopener noreferrer">
                <GooglePlayLogo className="h-8 w-8 mr-3 group-hover:scale-110 transition-transform" />
                <div className="text-left leading-none">
                  <p className="text-[10px] font-black uppercase tracking-widest opacity-60 mb-1">GET IT ON</p>
                  <p className="text-lg font-black uppercase tracking-tighter">Google Play</p>
                </div>
              </a>
            </Button>
            <PWAInstallButton
              label="Install as App"
              size="lg"
              className="h-16 px-8 rounded-2xl bg-primary text-white hover:bg-red-600 border border-primary/20 shadow-2xl shadow-primary/20 transition-all active:scale-95 font-black uppercase tracking-widest text-sm"
            />
          </div>

          {/* Device Showcase Registry */}
          <div className="w-full pt-16 relative">
            <div className="flex items-center justify-center -space-x-12 md:-space-x-24">
              {/* Left Device */}
              <div className="relative w-40 md:w-64 aspect-[9/19] rounded-[2rem] md:rounded-[3rem] border-[6px] md:border-[10px] border-zinc-900 bg-black shadow-2xl z-10 -rotate-12 translate-y-8 animate-in slide-in-from-left-10 duration-1000">
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-1/3 h-4 bg-zinc-900 rounded-b-xl z-20"></div>
                <div className="relative w-full h-full rounded-[1.2rem] md:rounded-[2.2rem] overflow-hidden">
                  <Image src={leftScreen} alt="App UI Left" fill sizes="160px" className="object-cover object-top opacity-90 group-hover:opacity-100 transition-opacity" unoptimized={leftScreen.startsWith('http')} />
                </div>
              </div>

              {/* Center Device (Priority Node) */}
              <div className="relative w-48 md:w-80 aspect-[9/19] rounded-[2.5rem] md:rounded-[3.5rem] border-[8px] md:border-[12px] border-zinc-950 bg-black shadow-[0_0_100px_rgba(0,0,0,0.3)] z-30 transform hover:scale-105 transition-transform duration-700">
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-1/3 h-6 bg-zinc-950 rounded-b-2xl z-20 flex items-center justify-center">
                  <div className="w-8 h-1 bg-white/10 rounded-full"></div>
                </div>
                <div className="relative w-full h-full rounded-[1.5rem] md:rounded-[2.5rem] overflow-hidden">
                  <Image src={centerScreen} alt="App UI Center" fill sizes="(max-width: 768px) 192px, 320px" className="object-cover object-top" unoptimized={centerScreen.startsWith('http')} />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent"></div>
                </div>
              </div>

              {/* Right Device */}
              <div className="relative w-40 md:w-64 aspect-[9/19] rounded-[2rem] md:rounded-[3rem] border-[6px] md:border-[10px] border-zinc-900 bg-black shadow-2xl z-10 rotate-12 translate-y-8 animate-in slide-in-from-right-10 duration-1000">
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-1/3 h-4 bg-zinc-900 rounded-b-xl z-20"></div>
                <div className="relative w-full h-full rounded-[1.2rem] md:rounded-[2.2rem] overflow-hidden">
                  <Image src={rightScreen} alt="App UI Right" fill sizes="160px" className="object-cover object-top opacity-90 group-hover:opacity-100 transition-opacity" unoptimized={rightScreen.startsWith('http')} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="w-full bg-[#1c2434] py-6 mt-12 flex justify-center items-center">
        <p className="text-[10px] md:text-xs font-black uppercase tracking-[0.4em] text-white/60 flex items-center gap-3">
          <ShieldCheck className="size-4 text-primary" />
          {footerText}
        </p>
      </div>
    </section>
  );
}
