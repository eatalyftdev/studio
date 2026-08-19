'use client';

/**
 * @fileOverview Redefined Horizon High-Fidelity Hero — Fully Responsive.
 * Mobile-first layout with fluid phone grid that scales from 320px → desktop.
 */

import React, { useState, useMemo, useEffect } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Search, ArrowRight, FileQuestion, Sparkles, Loader2, ShieldCheck, Zap, Activity } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { findParcelByTrackingId } from "@/ai/flows/track-parcel-flow";
import { useUser, useFirestore, useDoc, useMemoFirebase } from "@/firebase";
import { doc } from "firebase/firestore";
import { AppleLogo, GooglePlayLogo } from "@/components/icons";
import AnimatedTextRoller from '@/components/shadcn-space/animated-text/animated-text-04';

export default function HeroSection() {
  const router = useRouter();
  const { toast } = useToast();
  const firestore = useFirestore();
  const { user, isUserLoading } = useUser();
  const [trackingId, setTrackingId] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [dashboardUrl, setDashboardUrl] = useState('/user/dashboard');

  useEffect(() => { setMounted(true); }, []);

  const heroRef = useMemoFirebase(() => firestore ? doc(firestore, 'system/settings/hero', 'config') : null, [firestore]);
  const showcaseRef = useMemoFirebase(() => firestore ? doc(firestore, 'system/settings/app_showcase', 'config') : null, [firestore]);

  const { data: heroData } = useDoc<any>(heroRef);
  const { data: showcase } = useDoc<any>(showcaseRef);

  useEffect(() => {
    if (!user || !firestore) return;
    import('firebase/firestore').then(({ doc: fsDoc, getDoc }) => {
      getDoc(fsDoc(firestore, 'users', user.uid)).then(snap => {
        if (!snap.exists()) return;
        const role: string = snap.data()?.role || 'user';
        const map: Record<string, string> = {
          admin: '/admin/dashboard', super_admin: '/admin/dashboard', superAdmin: '/admin/dashboard',
          vendor: '/vendor/dashboard', driver: '/driver/dashboard', agent: '/agent/dashboard',
          dispatch: '/dispatch/dashboard', dispatcher: '/dispatch/dashboard',
          agency: '/agency/dashboard', agency_manager: '/agency/dashboard',
          hotel: '/hotel/dashboard', hotel_manager: '/hotel/dashboard',
          handyman: '/handyman/dashboard', nanny: '/nanny/dashboard',
          creator: '/creator/dashboard', influencer: '/creator/dashboard',
          accountant: '/ledger/dashboard', sub_agent: '/station/dashboard',
        };
        setDashboardUrl(map[role] ?? '/user/dashboard');
      }).catch(() => {});
    });
  }, [user, firestore]);

  const handleTrackParcel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackingId.trim()) return;
    setIsSearching(true);
    try {
      const result = await findParcelByTrackingId({ trackingId });
      if (result.parcelId) router.push(`/track/${result.parcelId}`);
      else toast({ variant: 'destructive', title: 'Node Not Found', description: `No mission manifest found with ID: ${trackingId}` });
    } catch {
      toast({ variant: 'destructive', title: 'Authority Node Offline' });
    } finally {
      setIsSearching(false);
    }
  };

  const title = heroData?.title || "One App, Essential Services.";
  const description = heroData?.description || "EataLyft connects bus booking, hotel stays, handyman services, nanny and care, Agent fulfillment, and secure XAF payments in one focused platform.";

  const screens = useMemo(() => [
    heroData?.screen1Url || "/images/services/hotel-stay.jpg",
    heroData?.screen2Url || "/images/services/handyman-repair.jpg",
    heroData?.screen3Url || "/images/services/nanny-care.jpg",
    heroData?.screen4Url || "/images/services/bus-booking.jpg",
  ], [heroData]);

  return (
    <section id="home" className="relative w-full min-h-screen flex items-center bg-background overflow-hidden pt-20">
      {/* Background Decor */}
      <div className="absolute top-0 left-0 w-full h-full pointer-events-none overflow-hidden">
        <div className="absolute -top-24 -left-24 size-[600px] bg-primary/5 rounded-full blur-[120px]" />
        <div className="absolute top-1/2 right-0 size-[800px] bg-primary/5 rounded-full blur-[160px] -translate-y-1/2 translate-x-1/3" />
      </div>

      <div className="container mx-auto px-4 md:px-6 relative z-10 py-8 lg:py-0">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-16 items-center">

          {/* ── Information Flow ── */}
          <div className="lg:col-span-6 flex flex-col items-start text-left space-y-6 sm:space-y-8 animate-in fade-in slide-in-from-left-4 duration-1000">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                <Badge className="bg-primary/10 text-primary border border-primary/20 text-[10px] font-black uppercase tracking-widest px-3 sm:px-4 h-7 rounded-full">
                  <Sparkles size={12} className="mr-1.5 animate-pulse" /> EataLyft Protocol v2.0.4
                </Badge>
                <Link href="/faq">
                  <Badge variant="outline" className="text-[10px] font-black uppercase tracking-widest px-3 sm:px-4 h-7 rounded-full border-border hover:bg-secondary transition-colors gap-1.5">
                    <FileQuestion size={12} /> Support Hub
                  </Badge>
                </Link>
              </div>

              <AnimatedTextRoller prefix="EataLyft" className="mb-2" />

              {/* Title — scales from 2.2rem on 320px → 8xl on xl */}
              <h1 className="text-[2.2rem] leading-[0.95] sm:text-5xl md:text-7xl xl:text-8xl font-black tracking-tighter text-foreground uppercase">
                {title.split(',')[0]} <br />
                <span className="text-primary">{title.split(',')[1] || ""}</span>
              </h1>

              {/* Description — scales from sm on mobile */}
              <p className="text-sm sm:text-base md:text-lg text-muted-foreground font-medium max-w-xl leading-relaxed uppercase tracking-widest opacity-80">
                {description}
              </p>
            </div>

            {/* CTA Buttons */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-4 w-full sm:w-auto">
              {mounted && !isUserLoading && user ? (
                <Button asChild size="lg" className="w-full sm:w-auto h-14 sm:h-16 px-8 sm:px-10 rounded-2xl font-black uppercase tracking-widest shadow-2xl shadow-primary/30 active:scale-95 transition-all">
                  <Link href={dashboardUrl}>Open Mission Control <ArrowRight size={18} className="ml-2" /></Link>
                </Button>
              ) : (
                <Button asChild size="lg" className="w-full sm:w-auto h-14 sm:h-16 px-8 sm:px-10 rounded-2xl font-black uppercase tracking-widest shadow-2xl shadow-primary/30 active:scale-95 transition-all">
                  <Link href="/user/signup">Create an Account</Link>
                </Button>
              )}
              <div className="flex gap-3">
                {showcase?.iosUrl && (
                  <Button variant="outline" className="flex-1 sm:flex-none h-14 sm:h-16 w-full sm:w-16 rounded-2xl border-border bg-secondary/30 hover:bg-secondary p-0 transition-all active:scale-95" asChild>
                    <a href={showcase.iosUrl} target="_blank" rel="noopener noreferrer"><AppleLogo size={24} /></a>
                  </Button>
                )}
                {showcase?.androidUrl && (
                  <Button variant="outline" className="flex-1 sm:flex-none h-14 sm:h-16 w-full sm:w-16 rounded-2xl border-border bg-secondary/30 hover:bg-secondary p-0 transition-all active:scale-95" asChild>
                    <a href={showcase.androidUrl} target="_blank" rel="noopener noreferrer"><GooglePlayLogo size={24} /></a>
                  </Button>
                )}
              </div>
            </div>

            {/* Tracking Form */}
            <form onSubmit={handleTrackParcel} className="w-full max-w-md">
              <Label className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground mb-3 block opacity-60">Global Tracking Ledger</Label>
              <div className="relative group">
                <Search className="absolute left-4 sm:left-5 top-1/2 -translate-y-1/2 size-4 sm:size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                <Input
                  className="h-14 sm:h-16 w-full rounded-2xl border-2 border-border/50 bg-secondary/30 pl-11 sm:pl-14 pr-24 sm:pr-32 font-mono text-xs sm:text-sm uppercase tracking-widest shadow-inner focus-visible:ring-1 focus-visible:ring-primary/20 transition-all"
                  placeholder="TRACK MISSION ID..."
                  value={trackingId}
                  onChange={(e) => setTrackingId(e.target.value.toUpperCase())}
                  disabled={isSearching}
                />
                <div className="absolute inset-y-2 right-2 flex items-center">
                  <Button type="submit" disabled={isSearching || !trackingId.trim()} className="h-full rounded-xl px-4 sm:px-6 font-black uppercase text-[10px] tracking-widest">
                    {isSearching ? <Loader2 className="animate-spin" /> : "SEARCH"}
                  </Button>
                </div>
              </div>
            </form>
          </div>

          {/* ── Staggered 4-Phone Visual Grid ── */}
          <div className="lg:col-span-6 relative h-auto min-h-[320px] sm:min-h-[460px] lg:min-h-[600px] flex items-center justify-center animate-in fade-in zoom-in duration-1000 delay-300 overflow-hidden">
            <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-x-5 sm:gap-y-10 md:gap-x-8 md:gap-y-12">

              {/* Top Left Phone — LCP candidate, mark priority */}
              <div className="relative w-28 sm:w-36 md:w-44 lg:w-52 aspect-[9/19] rounded-[2rem] sm:rounded-[2.5rem] border-[6px] sm:border-[8px] border-zinc-900 bg-black shadow-2xl -translate-y-3 sm:-translate-y-5 hover:-translate-y-8 transition-transform duration-700">
                <div className="relative w-full h-full rounded-[1.5rem] sm:rounded-[1.8rem] overflow-hidden">
                  <Image src={screens[0]} alt="App screen 1" fill className="object-cover object-top" unoptimized priority />
                </div>
              </div>

              {/* Top Right Phone */}
              <div className="relative w-28 sm:w-36 md:w-44 lg:w-52 aspect-[9/19] rounded-[2rem] sm:rounded-[2.5rem] border-[6px] sm:border-[8px] border-zinc-900 bg-black shadow-2xl translate-y-5 sm:translate-y-10 hover:translate-y-7 sm:hover:translate-y-7 transition-transform duration-700">
                <div className="relative w-full h-full rounded-[1.5rem] sm:rounded-[1.8rem] overflow-hidden">
                  <Image src={screens[1]} alt="App screen 2" fill className="object-cover object-top" unoptimized />
                </div>
              </div>

              {/* Bottom Left Phone */}
              <div className="relative w-28 sm:w-36 md:w-44 lg:w-52 aspect-[9/19] rounded-[2rem] sm:rounded-[2.5rem] border-[6px] sm:border-[8px] border-zinc-900 bg-black shadow-2xl -translate-y-5 sm:-translate-y-10 hover:-translate-y-12 sm:hover:-translate-y-14 transition-transform duration-700">
                <div className="relative w-full h-full rounded-[1.5rem] sm:rounded-[1.8rem] overflow-hidden">
                  <Image src={screens[2]} alt="App screen 3" fill className="object-cover object-top" unoptimized />
                </div>
              </div>

              {/* Bottom Right Phone */}
              <div className="relative w-28 sm:w-36 md:w-44 lg:w-52 aspect-[9/19] rounded-[2rem] sm:rounded-[2.5rem] border-[6px] sm:border-[8px] border-zinc-900 bg-black shadow-2xl translate-y-3 sm:translate-y-5 hover:translate-y-1 sm:hover:translate-y-2 transition-transform duration-700">
                <div className="relative w-full h-full rounded-[1.5rem] sm:rounded-[1.8rem] overflow-hidden">
                  <Image src={screens[3]} alt="App screen 4" fill className="object-cover object-top" unoptimized />
                </div>
              </div>
            </div>

            {/* Protocol Node indicator — hidden on mobile, visible sm+ */}
            <div className="absolute -bottom-12 sm:-bottom-16 hidden sm:flex flex-col items-center gap-2 opacity-40">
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
