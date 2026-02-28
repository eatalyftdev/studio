'use client';

import React from 'react';
import Header from '@/components/header';
import Footer from '@/components/footer';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Bus, MapPin, Clock, ShieldCheck, Ticket, ArrowRight, Globe, Activity } from 'lucide-react';
import Link from 'next/link';
import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';

export default function BusServiceOverview() {
  const busImage = PlaceHolderImages.find(img => img.id === 'partner-bus');

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header />
      <main className="flex-1 pt-24">
        <section className="relative h-[60vh] flex items-center overflow-hidden bg-blue-950">
          <div className="absolute inset-0 z-0">
            {busImage && (
              <Image 
                src={busImage.imageUrl} 
                alt="Travey Inter-City" 
                fill 
                className="object-cover opacity-30 grayscale" 
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-r from-blue-950 via-blue-900/80 to-transparent"></div>
          </div>
          <div className="container mx-auto px-4 md:px-6 relative z-10">
            <div className="max-w-2xl space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-[10px] font-black uppercase tracking-widest">
                Inter-City Hub
              </div>
              <h1 className="text-5xl md:text-7xl font-black text-white uppercase tracking-tighter leading-[0.9]">Travey <br/> <span className="text-blue-400">Network</span></h1>
              <p className="text-lg text-blue-100/60 font-medium leading-relaxed max-w-lg">
                Digitizing inter-city travel. Access verified agency manifests, secure your seat in real-time, and board with an encrypted digital pass.
              </p>
              <Button asChild className="h-16 px-10 rounded-2xl bg-blue-500 hover:bg-blue-600 text-white font-black uppercase tracking-widest text-xs shadow-2xl shadow-blue-500/30 border-none">
                <Link href="/bus">Search Corridors <ArrowRight className="ml-2" /></Link>
              </Button>
            </div>
          </div>
        </section>

        <section className="py-24 container mx-auto px-4 md:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
            <div className="space-y-8">
              <h2 className="text-4xl font-black uppercase tracking-tighter">Inter-City <br/> <span className="text-blue-500">Architecture</span></h2>
              <p className="text-lg text-muted-foreground font-medium leading-relaxed">
                Our national grid connects Douala, Yaoundé, and all major regional hubs. We provide high-fidelity coordination between transport agencies and passengers.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {[
                    { label: "Real-time Manifest", desc: "Live seat availability nodes directly from station terminals.", icon: Activity },
                    { label: "Digital Boarding", desc: "Encrypted QR passes for frictionless terminal gate access.", icon: Ticket },
                    { label: "Verified Carriers", desc: "All partner agencies are administratively audited for safety.", icon: ShieldCheck },
                    { label: "Fixed Settlement", desc: "Standardized pricing across all inter-city corridors.", icon: Globe }
                ].map((f, i) => (
                    <div key={i} className="p-6 rounded-[2rem] bg-secondary/50 border border-border/50 space-y-3">
                        <f.icon className="text-blue-500 size-6" />
                        <h4 className="font-black text-sm uppercase tracking-tight">{f.label}</h4>
                        <p className="text-[10px] font-bold text-muted-foreground uppercase leading-relaxed opacity-60">{f.desc}</p>
                    </div>
                ))}
              </div>
            </div>
            
            <div className="relative aspect-square max-w-md mx-auto">
                <div className="absolute inset-0 bg-blue-500/5 rounded-full blur-[100px]"></div>
                <Card className="border-none shadow-2xl rounded-[3rem] bg-card overflow-hidden h-full flex flex-col justify-center items-center text-center p-12 gap-8 relative z-10">
                    <div className="size-24 rounded-3xl bg-secondary flex items-center justify-center text-primary shadow-inner">
                        <Bus size={48} />
                    </div>
                    <div className="space-y-2">
                        <h3 className="text-2xl font-black uppercase tracking-tighter">Secure Your Corridor</h3>
                        <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest leading-relaxed opacity-60">
                            Authorized inter-city departures synchronized every 15 minutes.
                        </p>
                    </div>
                    <Button variant="outline" className="rounded-xl px-8 h-12 font-black uppercase tracking-widest text-[10px] border-blue-500/20 text-blue-500 hover:bg-blue-500 hover:text-white" asChild>
                        <Link href="/bus">View Live Boarding</Link>
                    </Button>
                </Card>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
