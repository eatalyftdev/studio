'use client';

/**
 * @fileOverview Redefined Horizon High-Fidelity Hero.
 * Features a cinematic 4-phone staggered geometry based on Strivex design language.
 */

import React, { useState, useMemo } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Search, ArrowRight, FileQuestion, Sparkles, Loader2, Smartphone, ShieldCheck, Zap, Activity } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { findParcelByTrackingId } from "@/ai/flows/track-parcel-flow";
import { useUser, useFirestore, useDoc, useMemoFirebase } from "@/firebase";
import { doc } from "firebase/firestore";
import { AppleLogo, GooglePlayLogo } from "@/components/icons";
import { cn } from "@/lib/utils";

export default function HeroSection() {
  const router = useRouter();
  const { toast } = useToast();
  const firestore = useFirestore();
  const { user, isUserLoading } = useUser();
  const [trackingId, setTrackingId] = useState('');
  const [isSearching, setIsSearching] = useState(false);

  // 1. Fetch Dynamic Manifests
  const heroRef = useMemoFirebase(() => firestore ? doc(firestore, 'system/settings/hero', 'config') : null, [firestore]);
  const showcaseRef = useMemoFirebase(() => firestore ? doc(firestore, 'system/settings/app_showcase', 'config') : null, [firestore]);
  
  const { data: heroData } = useDoc<any>(heroRef);
  const { data: showcase } = useDoc<any>(showcaseRef);

  const handleTrackParcel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackingId.trim()) return;

    setIsSearching(true);
    try {
      const result = await findParcelByTrackingId({ trackingId });
      if (result.parcelId) router.push(`/track/${result.parcelId}`);
      else toast({ variant: 'destructive', title: 'Node Not Found', description: `No mission manifest found with ID: ${trackingId}` });
    } catch (error) {
        toast({ variant: 'destructive', title: 'Authority Node Offline' });
    } finally {
        setIsSearching(false);
    }
  };

  const title = heroData?.title || "One App, Infinite Moves.";
  const description = heroData?.description || "EataLyft Technologies Ltd provides high-fidelity ride-hailing, gourmet food delivery, precision logistics, and inter-city travel booking—all unified in a single platform.";
  
  const screens = useMemo(() => [
      heroData?.screen1Url || "https://picsum.photos/seed/h1/400/800",
      heroData?.screen2Url || "https://picsum.photos/seed/h2/400/800",
      heroData?.screen3Url || "https://picsum.photos/seed/h3/400/800",
      heroData?.screen4Url || "https://picsum.photos/seed/h4/400/800",
  ], [heroData]);

  return (
    <section id="home" className="relative w-full min-h-screen flex items-center bg-background overflow-hidden pt-20">
      {/* Background Decor */}
      <div className="absolute top-0 left-0 w-full h-full pointer-events-none overflow-hidden">
          <div className="absolute -top-24 -left-24 size-[600px] bg-primary/5 rounded-full blur-[120px]"></div>
          <div className="absolute top-1/2 right-0 size-[800px] bg-primary/5 rounded-full blur-[160px] -translate-y-1/2 translate-x-1/3"></div>
      </div>

      <div className="container mx-auto px-4 md:px-6 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-16 items-center">
          
          {/* Information Flow */}
          <div className="lg:col-span-6 flex flex-col items-start text-left space-y-8 animate-in fade-in slide-in-from-left-4 duration-1000">
            <div className="space-y-4">
                <div className="flex items-center gap-3">
                    <Badge className="bg-primary/10 text-primary border border-primary/20 text-[10px] font-black uppercase tracking-widest px-4 h-7 rounded-full">
                        <Sparkles size={12} className="mr-1.5 animate-pulse" /> EataLyft Protocol v2.0.4
                    </Badge>
                    <Link href="/faq">
                        <Badge variant="outline" className="text-[10px] font-black uppercase tracking-widest px-4 h-7 rounded-full border-border hover:bg-secondary transition-colors gap-1.5">
                            <FileQuestion size={12} /> Support Hub
                        </Badge>
                    </Link>
                </div>
                <h1 className="text-5xl md:text-7xl xl:text-8xl font-black tracking-tighter text-foreground uppercase leading-[0.9]">
                  {title.split(',')[0]} <br/> <span className="text-primary">{title.split(',')[1] || ""}</span>
                </h1>
                <p className="text-lg md:text-xl text-muted-foreground font-medium max-w-xl leading-relaxed uppercase tracking-widest opacity-80">
                  {description}
                </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-4 w-full sm:w-auto">
                {!isUserLoading && user ? (
                    <Button asChild size="lg" className="w-full sm:w-auto h-16 px-10 rounded-2xl font-black uppercase tracking-widest shadow-2xl shadow-primary/30 active:scale-95 transition-all">
                        <Link href="/dashboard">Open Mission Control <ArrowRight size={18} className="ml-2"/></Link>
                    </Button>
                ) : (
                    <Button asChild size="lg" className="w-full sm:w-auto h-16 px-10 rounded-2xl font-black uppercase tracking-widest shadow-2xl shadow-primary/30 active:scale-95 transition-all">
                        <Link href="/signup">Initialize Identity</Link>
                    </Button>
                )}
                <div className="flex gap-3 w-full sm:w-auto">
                    {showcase?.iosUrl && (
                        <Button variant="outline" className="flex-1 sm:flex-none h-16 w-16 rounded-2xl border-border bg-secondary/30 hover:bg-secondary p-0 transition-all active:scale-95" asChild>
                            <a href={showcase.iosUrl} target="_blank" rel="noopener noreferrer"><AppleLogo size={24} /></a>
                        </Button>
                    )}
                    {showcase?.androidUrl && (
                        <Button variant="outline" className="flex-1 sm:flex-none h-16 w-16 rounded-2xl border-border bg-secondary/30 hover:bg-secondary p-0 transition-all active:scale-95" asChild>
                            <a href={showcase.androidUrl} target="_blank" rel="noopener noreferrer"><GooglePlayLogo size={24} /></a>
                        </Button>
                    )}
                </div>
            </div>

            <form onSubmit={handleTrackParcel} className="w-full max-w-md">
                <Label className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground mb-3 block opacity-60">Global Tracking Ledger</Label>
                <div className="relative group">
                    <Search className="absolute left-5 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                    <Input
                        className="h-16 w-full rounded-2xl border-2 border-border/50 bg-secondary/30 pl-14 pr-32 font-mono text-sm uppercase tracking-widest shadow-inner focus-visible:ring-1 focus-visible:ring-primary/20 transition-all"
                        placeholder="TRACK MISSION ID..."
                        value={trackingId}
                        onChange={(e) => setTrackingId(e.target.value.toUpperCase())}
                        disabled={isSearching}
                    />
                    <div className="absolute inset-y-2 right-2 flex items-center">
                        <Button type="submit" disabled={isSearching || !trackingId.trim()} className="h-full rounded-xl px-6 font-black uppercase text-[10px] tracking-widest">
                            {isSearching ? <Loader2 className="animate-spin" /> : "SEARCH"}
                        </Button>
                    </div>
                </div>
            </form>
          </div>

          {/* Staggered 4-Phone Visual Flow (Based on Strivex Reference) */}
          <div className="lg:col-span-6 relative h-[600px] flex items-center justify-center animate-in fade-in zoom-in duration-1000 delay-300">
              <div className="grid grid-cols-2 gap-x-8 gap-y-12">
                  {/* Top Left Phone */}
                  <div className="relative w-40 md:w-56 aspect-[9/19] rounded-[2.5rem] border-[8px] border-zinc-900 bg-black shadow-2xl transform translate-y-[-20px] hover:translate-y-[-30px] transition-transform duration-700">
                      <div className="relative w-full h-full rounded-[1.8rem] overflow-hidden">
                          <Image src={screens[0]} alt="Node 1" fill className="object-cover object-top" unoptimized />
                      </div>
                  </div>

                  {/* Top Right Phone */}
                  <div className="relative w-40 md:w-56 aspect-[9/19] rounded-[2.5rem] border-[8px] border-zinc-900 bg-black shadow-2xl transform translate-y-[40px] hover:translate-y-[30px] transition-transform duration-700">
                      <div className="relative w-full h-full rounded-[1.8rem] overflow-hidden">
                          <Image src={screens[1]} alt="Node 2" fill className="object-cover object-top" unoptimized />
                      </div>
                  </div>

                  {/* Bottom Left Phone */}
                  <div className="relative w-40 md:w-56 aspect-[9/19] rounded-[2.5rem] border-[8px] border-zinc-900 bg-black shadow-2xl transform translate-y-[-40px] hover:translate-y-[-50px] transition-transform duration-700">
                      <div className="relative w-full h-full rounded-[1.8rem] overflow-hidden">
                          <Image src={screens[2]} alt="Node 3" fill className="object-cover object-top" unoptimized />
                      </div>
                  </div>

                  {/* Bottom Right Phone */}
                  <div className="relative w-40 md:w-56 aspect-[9/19] rounded-[2.5rem] border-[8px] border-zinc-900 bg-black shadow-2xl transform translate-y-[20px] hover:translate-y-[10px] transition-transform duration-700">
                      <div className="relative w-full h-full rounded-[1.8rem] overflow-hidden">
                          <Image src={screens[3]} alt="Node 4" fill className="object-cover object-top" unoptimized />
                      </div>
                  </div>
              </div>

              <div className="absolute -bottom-16 flex flex-col items-center gap-2 opacity-40">
                  <div className="flex gap-6 items-center">
                      <Activity size={16} />
                      <ShieldCheck size={16} />
                      <Zap size={16} />
                  </div>
                  <span className="text-[8px] font-black uppercase tracking-[0.5em]">Protocol Node AM-04</span>
              </div>
          </div>

        </div>
      </div>
    </section>
  );
}
