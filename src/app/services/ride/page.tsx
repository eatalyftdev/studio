'use client';

import React from 'react';
import Header from '@/components/header';
import Footer from '@/components/footer';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Car, ShieldCheck, Zap, Clock, Star, ArrowRight, CheckCircle2, MapPin, Wallet } from 'lucide-react';
import Link from 'next/link';
import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { cn } from '@/lib/utils';

export default function RideServiceOverview() {
  const heroImage = PlaceHolderImages.find(img => img.id === 'driver-onboarding-hero');

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header />
      <main className="flex-1 pt-24">
        {/* Hero Section */}
        <section className="relative h-[60vh] flex items-center overflow-hidden bg-[#1c2434]">
          <div className="absolute inset-0 z-0">
            {heroImage && (
              <Image 
                src={heroImage.imageUrl} 
                alt="LyftGo Mobility" 
                fill 
                className="object-cover opacity-30 grayscale" 
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-r from-[#1c2434] via-[#1c2434]/80 to-transparent"></div>
          </div>
          <div className="container mx-auto px-4 md:px-6 relative z-10">
            <div className="max-w-2xl space-y-6">
              <Badge variant="outline" className="text-primary border-primary/20 bg-primary/5 font-black uppercase tracking-[0.2em] px-4 py-1">Mobility Vertical</Badge>
              <h1 className="text-5xl md:text-7xl font-black text-white uppercase tracking-tighter leading-[0.9]">LyftGo <br/> <span className="text-primary">Mobility</span></h1>
              <p className="text-lg text-slate-400 font-medium leading-relaxed max-w-lg">
                Experience high-fidelity urban transport. Our mobility grid pairs you with elite pilots for a secure, fast, and transparent journey.
              </p>
              <Button asChild className="h-16 px-10 rounded-2xl font-black uppercase tracking-widest text-xs shadow-xl shadow-primary/30 border-none">
                <Link href="/ride">Initialize Mission <ArrowRight className="ml-2" /></Link>
              </Button>
            </div>
          </div>
        </section>

        {/* How it Works */}
        <section className="py-24 container mx-auto px-4 md:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
            <div className="space-y-8">
              <h2 className="text-4xl font-black uppercase tracking-tighter">The Pilot <br/> <span className="text-primary">Protocol</span></h2>
              <div className="space-y-6">
                {[
                  { title: "Identify Node", desc: "Set your pickup and destination coordinates on our high-precision map.", icon: MapPin },
                  { title: "Select Tier", desc: "Choose between LyftGo Standard or LyftGo Premium based on your manifest.", icon: Car },
                  { title: "Pilot Match", desc: "The grid synchronizes with the nearest available pilot in seconds.", icon: Zap },
                  { title: "Secure Settle", desc: "Pay seamlessly via EataPay or Mobile Money at mission completion.", icon: Wallet }
                ].map((step, i) => (
                  <div key={i} className="flex gap-6 items-start group">
                    <div className="size-12 rounded-2xl bg-secondary flex items-center justify-center text-primary shrink-0 group-hover:bg-primary group-hover:text-white transition-all">
                      <step.icon size={24} />
                    </div>
                    <div>
                      <h4 className="font-black text-sm uppercase tracking-widest">{step.title}</h4>
                      <p className="text-sm text-muted-foreground mt-1 font-medium leading-relaxed">{step.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="relative">
                <div className="absolute inset-0 bg-primary/5 rounded-[3rem] blur-[100px]"></div>
                <Card className="border-none shadow-2xl rounded-[3rem] bg-card overflow-hidden">
                    <CardContent className="p-10 space-y-8">
                        <div className="flex items-center gap-4">
                            <div className="size-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary"><ShieldCheck size={24}/></div>
                            <h3 className="text-xl font-black uppercase tracking-tight">Verified Safety</h3>
                        </div>
                        <p className="text-muted-foreground font-medium leading-relaxed">
                            Every pilot in the Eatalyft fleet undergoes a rigorous background audit and biometric synchronization. Your mission is protected by our global insurance protocol.
                        </p>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="p-4 rounded-2xl bg-secondary/50 border border-border/50">
                                <Star className="text-amber-500 mb-2" size={16} />
                                <p className="text-[10px] font-black uppercase">4.9 Average Rating</p>
                            </div>
                            <div className="p-4 rounded-2xl bg-secondary/50 border border-border/50">
                                <Clock className="text-primary mb-2" size={16} />
                                <p className="text-[10px] font-black uppercase">24/7 Grid Access</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}

function Badge({ children, className, variant }: any) {
    return <span className={cn("inline-flex items-center justify-center px-3 py-1 rounded text-[10px] font-bold border", className)}>{children}</span>;
}
