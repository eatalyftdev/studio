'use client';

import React from 'react';
import SiteNav from '@/components/marketing/site-nav';
import SiteFooter from '@/components/marketing/site-footer';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Key, Car, Bike, ShieldCheck, ArrowRight, Zap, MapPin, Activity } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';

export default function RentalsServiceOverview() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <SiteNav />
      <main className="flex-1 pt-24">
        <section className="relative h-[60vh] flex items-center overflow-hidden bg-slate-950">
          <div className="absolute inset-0 z-0">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-blue-500/10 via-transparent to-transparent opacity-40"></div>
            <div className="absolute inset-0 bg-gradient-to-r from-slate-950 via-slate-900/80 to-transparent"></div>
          </div>
          <div className="container mx-auto px-4 md:px-6 relative z-10">
            <div className="max-w-2xl space-y-6">
              <Badge className="bg-slate-500/10 text-slate-400 border border-slate-500/20 text-[10px] font-black uppercase tracking-widest px-4 h-7 rounded-full">Fleet Logic</Badge>
              <h1 className="text-5xl md:text-7xl font-black text-white uppercase tracking-tighter leading-[0.9]">EataLyft <br/> <span className="text-primary">Rentals</span></h1>
              <p className="text-lg text-slate-100/60 font-medium leading-relaxed max-w-lg">
                Self-drive autonomy. Rent verified cars and bikes instantly. Our rental grid provides zero-friction access to elite mobility assets.
              </p>
              <Button disabled className="h-16 px-10 rounded-2xl bg-secondary text-muted-foreground font-black uppercase tracking-widest text-xs cursor-not-allowed">
                Node Pending Initialization
              </Button>
            </div>
          </div>
        </section>

        <section className="py-24 container mx-auto px-4 md:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
            <div className="space-y-8">
              <h2 className="text-4xl font-black uppercase tracking-tighter">Asset <br/> <span className="text-primary">Autonomy</span></h2>
              <p className="text-lg text-muted-foreground font-medium leading-relaxed">
                We are synchronizing with the nation's premier rental agencies to bring a unified digital fleet to the Horizon Hub. Manage your daily, weekly, or monthly rental manifests.
              </p>
              <div className="space-y-6">
                {[
                    { label: "Verified Asset Audit", desc: "Every rental node is inspected for high-fidelity mechanical safety.", icon: ShieldCheck },
                    { label: "Digital Key Handshake", desc: "Unlock and authorize your asset via the Eatalyft app.", icon: Key },
                    { label: "Fleet Coverage", desc: "Integrated insurance manifests for every rental duration.", icon: Activity }
                ].map((f, i) => (
                    <div key={i} className="flex items-center gap-5 p-6 rounded-[2rem] bg-secondary/30 border border-border/50">
                        <div className="size-12 rounded-xl bg-background flex items-center justify-center text-primary shadow-sm"><f.icon size={24}/></div>
                        <div>
                            <h4 className="font-black text-sm uppercase tracking-tight">{f.label}</h4>
                            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-60 mt-1">{f.desc}</p>
                        </div>
                    </div>
                ))}
              </div>
            </div>
            
            <div className="grid grid-cols-1 gap-6">
                <Card className="border-none shadow-2xl rounded-[3rem] bg-card overflow-hidden group">
                    <CardContent className="p-10 flex gap-8 items-center">
                        <div className="size-20 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shrink-0 transition-transform group-hover:scale-110"><Car size={40}/></div>
                        <div className="space-y-1">
                            <h3 className="text-2xl font-black uppercase tracking-tighter">Car Fleet</h3>
                            <p className="text-sm font-medium text-muted-foreground uppercase tracking-widest opacity-60">Sedans, SUVs, and Elite Executive Hubs.</p>
                        </div>
                    </CardContent>
                </Card>
                <Card className="border-none shadow-2xl rounded-[3rem] bg-card overflow-hidden group">
                    <CardContent className="p-10 flex gap-8 items-center">
                        <div className="size-20 rounded-2xl bg-blue-500/10 flex items-center justify-center text-blue-600 shrink-0 transition-transform group-hover:scale-110"><Bike size={40}/></div>
                        <div className="space-y-1">
                            <h3 className="text-2xl font-black uppercase tracking-tighter">Moto Grid</h3>
                            <p className="text-sm font-medium text-muted-foreground uppercase tracking-widest opacity-60">High-speed bikes for rapid urban navigation.</p>
                        </div>
                    </CardContent>
                </Card>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
