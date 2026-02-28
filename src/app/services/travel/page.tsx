'use client';

import React from 'react';
import Header from '@/components/header';
import Footer from '@/components/footer';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Plane, Globe, Ticket, ShieldCheck, MapPin, Search, ArrowRight, Zap, Activity, Briefcase } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';

export default function TravelServiceOverview() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header />
      <main className="flex-1 pt-24">
        <section className="relative h-[60vh] flex items-center overflow-hidden bg-cyan-950">
          <div className="absolute inset-0 z-0">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-cyan-500/20 via-transparent to-transparent opacity-40"></div>
            <div className="absolute inset-0 bg-gradient-to-r from-cyan-950 via-cyan-900/80 to-transparent"></div>
          </div>
          <div className="container mx-auto px-4 md:px-6 relative z-10">
            <div className="max-w-2xl space-y-6">
              <Badge className="bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 text-[10px] font-black uppercase tracking-widest px-4 h-7 rounded-full">Aviation Grid</Badge>
              <h1 className="text-5xl md:text-7xl font-black text-white uppercase tracking-tighter leading-[0.9]">FlyHub <br/> <span className="text-cyan-400">Terminal</span></h1>
              <p className="text-lg text-cyan-100/60 font-medium leading-relaxed max-w-lg">
                Global corridor manifests at your command. FlyHub synchronizes with major aviators to provide seamless international and regional flight booking.
              </p>
              <Button asChild className="h-16 px-10 rounded-2xl bg-cyan-600 hover:bg-cyan-700 text-white font-black uppercase tracking-widest text-xs shadow-2xl shadow-cyan-500/30 border-none">
                <Link href="/travel">Initialize FlyHub Search <ArrowRight className="ml-2" /></Link>
              </Button>
            </div>
          </div>
        </section>

        <section className="py-24 container mx-auto px-4 md:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
            <div className="space-y-10">
                <div className="space-y-4">
                    <h2 className="text-4xl font-black uppercase tracking-tighter leading-none">Global <br/> <span className="text-cyan-500">Coordination</span></h2>
                    <p className="text-lg text-muted-foreground font-medium leading-relaxed">
                        We bridge the gap between regional hubs and international gateways. FlyHub provides high-fidelity synchronization with the global aviation registry.
                    </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-8">
                    {[
                        { title: "Direct Manifests", desc: "Live IATA-verified flight data and seat nodes.", icon: Activity },
                        { title: "Secure Ticketing", desc: "Digital vouchers synchronized with your EataPay wallet.", icon: Ticket },
                        { title: "Aviation Partners", desc: "Certified air transport nodes only.", icon: Briefcase },
                        { title: "Corridor Discovery", desc: "Optimized search for global and regional routes.", icon: Globe }
                    ].map((f, i) => (
                        <div key={i} className="flex items-start gap-4">
                            <div className="size-10 rounded-xl bg-cyan-500/10 flex items-center justify-center text-cyan-600 shrink-0 shadow-sm"><f.icon size={20}/></div>
                            <div>
                                <h4 className="font-black text-xs uppercase tracking-widest">{f.title}</h4>
                                <p className="text-[9px] font-bold text-muted-foreground uppercase opacity-60 mt-1 leading-relaxed">{f.desc}</p>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            <div className="grid grid-cols-1 gap-6 relative">
                <div className="absolute inset-0 bg-cyan-500/5 rounded-full blur-[120px] -z-10"></div>
                <Card className="border-none shadow-xl bg-card rounded-[2.5rem] overflow-hidden group hover:border-cyan-500/20 transition-all duration-700">
                    <CardContent className="p-10 flex flex-col items-center text-center gap-6">
                        <div className="size-16 rounded-2xl bg-cyan-500/10 flex items-center justify-center text-cyan-600 group-hover:scale-110 transition-transform"><Plane size={32}/></div>
                        <div className="space-y-2">
                            <h3 className="text-xl font-black uppercase tracking-tighter">Destination Hubs</h3>
                            <p className="text-sm font-medium text-muted-foreground uppercase tracking-widest leading-relaxed opacity-60 px-6">
                                Explore our curated registry of global city nodes available for mission activation.
                            </p>
                        </div>
                        <Button variant="ghost" className="text-[10px] font-black uppercase tracking-[0.2em] text-cyan-600 hover:bg-cyan-500/5" asChild>
                            <Link href="/travel">Browse All Corridors <ArrowRight className="ml-2 h-3 w-3" /></Link>
                        </Button>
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
