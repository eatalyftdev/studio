'use client';

import React from 'react';
import Header from '@/components/header';
import Footer from '@/components/footer';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Baby, Sparkles, Heart, ShieldCheck, Activity, ArrowRight, UserCheck, Star } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export default function NannyServiceOverview() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header />
      <main className="flex-1 pt-24">
        <section className="relative h-[60vh] flex items-center overflow-hidden bg-pink-950">
          <div className="absolute inset-0 z-0">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-pink-500/20 via-transparent to-transparent opacity-40"></div>
            <div className="absolute inset-0 bg-gradient-to-r from-pink-950 via-pink-900/80 to-transparent"></div>
          </div>
          <div className="container mx-auto px-4 md:px-6 relative z-10">
            <div className="max-w-2xl space-y-6">
              <Badge className="bg-pink-500/10 text-pink-400 border border-pink-500/20 text-[10px] font-black uppercase tracking-widest px-4 h-7 rounded-full">Care Registry</Badge>
              <h1 className="text-5xl md:text-7xl font-black text-white uppercase tracking-tighter leading-[0.9]">LyftCare <br/> <span className="text-pink-400">Support</span></h1>
              <p className="text-lg text-pink-100/60 font-medium leading-relaxed max-w-lg">
                High-fidelity home care. Our mission is to provide verified nanny and professional cleaning nodes, synchronized for family well-being.
              </p>
              <Button asChild className="h-16 px-10 rounded-2xl bg-pink-600 hover:bg-pink-700 text-white font-black uppercase tracking-widest text-xs shadow-2xl shadow-pink-500/30 border-none">
                <Link href="/nanny">Initialize Care Hub <ArrowRight className="ml-2" /></Link>
              </Button>
            </div>
          </div>
        </section>

        <section className="py-24 container mx-auto px-4 md:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
            <div className="space-y-10">
                <div className="space-y-4">
                    <h2 className="text-4xl font-black uppercase tracking-tighter">Premium Home <br/> <span className="text-pink-500">Optimization</span></h2>
                    <p className="text-lg text-muted-foreground font-medium leading-relaxed">
                        LyftCare nodes are designed to alleviate the pressures of modern life. We pair families with professional caregivers and sanitization experts within 60 minutes.
                    </p>
                </div>

                <div className="space-y-6">
                    <div className="flex gap-6 items-start">
                        <div className="size-12 rounded-2xl bg-pink-500/10 flex items-center justify-center text-pink-600 shrink-0"><Baby size={24}/></div>
                        <div>
                            <h4 className="font-black text-sm uppercase tracking-widest">Nanny Registry</h4>
                            <p className="text-xs text-muted-foreground mt-1 font-medium leading-relaxed uppercase tracking-tighter">Verified childcare professionals with mandatory background audit.</p>
                        </div>
                    </div>
                    <div className="flex gap-6 items-start">
                        <div className="size-12 rounded-2xl bg-blue-500/10 flex items-center justify-center text-blue-600 shrink-0"><Sparkles size={24}/></div>
                        <div>
                            <h4 className="font-black text-sm uppercase tracking-widest">Sanitization Nodes</h4>
                            <p className="text-xs text-muted-foreground mt-1 font-medium leading-relaxed uppercase tracking-tighter">Professional cleaning missions for high-fidelity home health.</p>
                        </div>
                    </div>
                </div>
            </div>

            <div className="relative">
                <div className="absolute inset-0 bg-pink-500/5 rounded-full blur-[120px]"></div>
                <div className="relative grid grid-cols-1 gap-6">
                    {[
                        { label: "100% Verified Identities", icon: UserCheck, color: "text-pink-500" },
                        { label: "Real-time Mission Sync", icon: Activity, color: "text-blue-500" },
                        { label: "Community Verdict System", icon: Star, color: "text-amber-500" }
                    ].map((f, i) => (
                        <Card key={i} className="border-none shadow-xl bg-card rounded-[2rem] overflow-hidden group hover:border-pink-500/20 transition-all duration-500">
                            <CardContent className="p-8 flex items-center gap-6">
                                <div className={cn("size-12 rounded-xl bg-secondary flex items-center justify-center transition-transform group-hover:scale-110", f.color)}>
                                    <f.icon size={24} />
                                </div>
                                <span className="font-black text-sm uppercase tracking-widest">{f.label}</span>
                            </CardContent>
                        </Card>
                    ))}
                </div>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
