'use client';

import React from 'react';
import Header from '@/components/header';
import Footer from '@/components/footer';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { BedDouble, Star, ShieldCheck, MapPin, Search, ArrowRight, Building, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';

export default function HotelServiceOverview() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header />
      <main className="flex-1 pt-24">
        <section className="relative h-[60vh] flex items-center overflow-hidden bg-indigo-950">
          <div className="absolute inset-0 z-0">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-indigo-500/20 via-transparent to-transparent opacity-40"></div>
            <div className="absolute inset-0 bg-gradient-to-r from-indigo-950 via-indigo-900/80 to-transparent"></div>
          </div>
          <div className="container mx-auto px-4 md:px-6 relative z-10">
            <div className="max-w-2xl space-y-6">
              <Badge className="bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 text-[10px] font-black uppercase tracking-widest px-4 h-7 rounded-full">Hospitality Node</Badge>
              <h1 className="text-5xl md:text-7xl font-black text-white uppercase tracking-tighter leading-[0.9]">Elite <br/> <span className="text-indigo-400">Hospitality</span></h1>
              <p className="text-lg text-indigo-100/60 font-medium leading-relaxed max-w-lg">
                One hub for every stay. Explore our 200km verified property grid and secure elite accommodations instantly via the EataPay financial node.
              </p>
              <Button asChild className="h-16 px-10 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-black uppercase tracking-widest text-xs shadow-2xl shadow-indigo-500/30 border-none">
                <Link href="/hotels">Initialize Discovery <ArrowRight className="ml-2" /></Link>
              </Button>
            </div>
          </div>
        </section>

        <section className="py-24 container mx-auto px-4 md:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
            <div className="space-y-10">
                <div className="space-y-4">
                    <h2 className="text-4xl font-black uppercase tracking-tighter leading-none">Property <br/> <span className="text-indigo-500">Audit Protocol</span></h2>
                    <p className="text-lg text-muted-foreground font-medium leading-relaxed">
                        Every property in the Eatalyft Hospitality vertical is verified by our administrative cluster. We ensure asset quality, security node integrity, and service excellence.
                    </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    {[
                        { title: "200km Radar", desc: "Discover stay manifests within your regional node.", icon: MapPin },
                        { title: "Instant Settle", desc: "Secure bookings via EataPay wallet synchronization.", icon: Search },
                        { title: "Verified Stays", desc: "100% verified properties authorized by the hub.", icon: ShieldCheck },
                        { title: "Elite Assets", desc: "Curated inventory from suites to luxury villas.", icon: Sparkles }
                    ].map((f, i) => (
                        <div key={i} className="flex items-start gap-4">
                            <div className="size-10 rounded-xl bg-indigo-500/10 flex items-center justify-center text-indigo-600 shrink-0"><f.icon size={20}/></div>
                            <div>
                                <h4 className="font-black text-xs uppercase tracking-widest">{f.title}</h4>
                                <p className="text-[9px] font-bold text-muted-foreground uppercase opacity-60 mt-1 leading-relaxed">{f.desc}</p>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            <div className="relative aspect-square max-w-md mx-auto w-full">
                <div className="absolute inset-0 bg-indigo-500/5 rounded-[3rem] blur-[100px]"></div>
                <Card className="border-none shadow-2xl rounded-[3rem] bg-card overflow-hidden h-full relative z-10 flex flex-col items-center justify-center text-center p-12 gap-8">
                    <div className="size-24 rounded-3xl bg-secondary flex items-center justify-center text-indigo-600 shadow-inner">
                        <Building size={48} />
                    </div>
                    <div className="space-y-2">
                        <h3 className="text-2xl font-black uppercase tracking-tighter">Partner Your HUB</h3>
                        <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest leading-relaxed opacity-60">
                            List your property assets and synchronize with the national grid.
                        </p>
                    </div>
                    <Button variant="outline" className="rounded-xl px-8 h-12 font-black uppercase tracking-widest text-[10px] border-indigo-500/20 text-indigo-600 hover:bg-indigo-600 hover:text-white transition-all" asChild>
                        <Link href="/signup/hotel">Register Property Node</Link>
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
