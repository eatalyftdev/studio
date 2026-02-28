'use client';

import React from 'react';
import Header from '@/components/header';
import Footer from '@/components/footer';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Wrench, Bolt, Hammer, Star, ShieldCheck, UserCheck, Activity, ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';

export default function HandymanServiceOverview() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header />
      <main className="flex-1 pt-24">
        <section className="relative h-[60vh] flex items-center overflow-hidden bg-purple-950">
          <div className="absolute inset-0 z-0">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-purple-500/20 via-transparent to-transparent opacity-40"></div>
            <div className="absolute inset-0 bg-gradient-to-r from-purple-950 via-purple-900/80 to-transparent"></div>
          </div>
          <div className="container mx-auto px-4 md:px-6 relative z-10">
            <div className="max-w-2xl space-y-6">
              <Badge variant="outline" className="text-purple-400 border-purple-500/20 bg-purple-500/5 font-black uppercase tracking-widest px-4 h-7 rounded-full">Technical Registry</Badge>
              <h1 className="text-5xl md:text-7xl font-black text-white uppercase tracking-tighter leading-[0.9]">FixHub <br/> <span className="text-purple-400">Pro Hub</span></h1>
              <p className="text-lg text-purple-100/60 font-medium leading-relaxed max-w-lg">
                On-demand technical precision. Connect with verified plumbing, electrical, and repair professionals synchronized with our secure service hub.
              </p>
              <Button asChild className="h-16 px-10 rounded-2xl bg-purple-600 hover:bg-purple-700 text-white font-black uppercase tracking-widest text-xs shadow-2xl shadow-purple-500/30 border-none">
                <Link href="/handyman">Initialize Pro Search <ArrowRight className="ml-2" /></Link>
              </Button>
            </div>
          </div>
        </section>

        <section className="py-24 container mx-auto px-4 md:px-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
                { title: "Verified Pros", desc: "Strict ID and certification manifest check.", icon: UserCheck },
                { title: "Standard Rates", desc: "Verified hourly fees for zero-friction settlement.", icon: Star },
                { title: "Sync Tracking", desc: "Live mission logs and coordination chat.", icon: Activity },
                { title: "Skill Matrix", desc: "Cross-vertical technical expertise registry.", icon: Wrench }
            ].map((f, i) => (
                <div key={i} className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 space-y-4 hover:border-purple-500/30 transition-all group">
                    <div className="size-12 rounded-xl bg-background flex items-center justify-center text-purple-500 shadow-sm group-hover:bg-purple-600 group-hover:text-white transition-all">
                        <f.icon size={22} />
                    </div>
                    <h4 className="font-black text-sm uppercase tracking-tighter">{f.title}</h4>
                    <p className="text-[10px] font-bold text-muted-foreground uppercase leading-relaxed opacity-60 tracking-widest">{f.desc}</p>
                </div>
            ))}
          </div>

          <div className="mt-24 grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
            <div className="space-y-8">
                <h2 className="text-4xl font-black uppercase tracking-tighter">Professional <br/> <span className="text-purple-500">Verticals</span></h2>
                <div className="flex flex-wrap gap-3">
                    {['Plumbing', 'Electrical', 'Carpentry', 'Painting', 'Mechanic', 'Electronics'].map(skill => (
                        <Badge key={skill} className="h-10 px-6 rounded-xl bg-purple-500/5 border-purple-500/20 text-purple-600 font-black uppercase text-[10px] tracking-widest">{skill}</Badge>
                    ))}
                </div>
                <p className="text-lg text-muted-foreground font-medium leading-relaxed">
                    FixHub is Cameroon's elite registry for technical services. Every mission is synchronized with our high-authority administration terminal to ensure quality assurance.
                </p>
            </div>
            <Card className="border-none shadow-2xl rounded-[3rem] bg-[#1c2434] text-white overflow-hidden relative group">
                <div className="absolute top-0 right-0 p-10 opacity-10 rotate-12 transition-transform group-hover:rotate-0 duration-1000">
                    <ShieldCheck size={200} />
                </div>
                <CardContent className="p-12 space-y-6 relative z-10">
                    <div className="size-14 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/10"><ShieldCheck className="text-purple-400" size={28}/></div>
                    <h3 className="text-2xl font-black uppercase tracking-tighter">The Trust Protocol</h3>
                    <p className="text-sm font-medium text-white/60 leading-relaxed uppercase tracking-widest opacity-80">
                        Pros are rated by the community. Low-performing nodes are automatically purged from the registry to maintain elite standards.
                    </p>
                    <Button variant="secondary" className="w-full h-14 rounded-xl bg-white text-purple-900 font-black uppercase tracking-widest text-[10px]" asChild>
                        <Link href="/handyman">Register Technical Manifest</Link>
                    </Button>
                </CardContent>
            </Card>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
