'use client';

import React from 'react';
import SiteNav from '@/components/marketing/site-nav';
import SiteFooter from '@/components/marketing/site-footer';
import { Card, CardContent } from '@/components/ui/card';
import { Cookie, Info, Settings, MousePointer2 } from 'lucide-react';

export default function CookiePolicyPage() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <SiteNav />
      <main className="flex-1 py-32 bg-secondary/30">
        <div className="container mx-auto max-w-4xl px-4">
          <div className="text-center mb-12">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-black uppercase tracking-widest mb-4">
              <Cookie size={14} /> Data Nodes
            </div>
            <h1 className="text-4xl md:text-6xl font-black font-headline text-foreground uppercase tracking-tighter">
              Cookie Policy
            </h1>
            <p className="text-muted-foreground mt-4 font-bold uppercase text-[10px] tracking-[0.3em]">
              Precision Personalization • Transparency Guaranteed
            </p>
          </div>

          <Card className="border-none shadow-xl rounded-[2.5rem] overflow-hidden bg-card">
            <CardContent className="p-8 md:p-16 space-y-12 prose prose-slate max-w-none prose-headings:font-black prose-headings:uppercase prose-headings:tracking-tighter prose-p:font-medium prose-p:text-muted-foreground">
              
              <section>
                <h2 className="text-2xl text-foreground flex items-center gap-3">
                  <span className="text-primary">01.</span> What Are Cookies?
                </h2>
                <p>
                  Cookies are small data packets stored on your device to remember login states, track session status, analyze ecosystem usage, and support personalized marketing within the Eatalyft Horizon platforms.
                </p>
              </section>

              <section>
                <h2 className="text-2xl text-foreground flex items-center gap-3">
                  <span className="text-primary">02.</span> Types of Nodes We Deploy
                </h2>
                <div className="space-y-6 mt-8">
                    <div className="p-6 rounded-2xl bg-secondary/50 border border-border/50 flex gap-4">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0"><Settings size={20}/></div>
                        <div>
                            <h4 className="font-black text-sm uppercase m-0">Strictly Necessary</h4>
                            <p className="text-xs mt-1 mb-0">Required for the core system to function (e.g., maintaining your EataPay wallet session or ride-matching state).</p>
                        </div>
                    </div>
                    <div className="p-6 rounded-2xl bg-secondary/50 border border-border/50 flex gap-4">
                        <div className="size-10 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-500 shrink-0"><Info size={20}/></div>
                        <div>
                            <h4 className="font-black text-sm uppercase m-0">Performance & Analytics</h4>
                            <p className="text-xs mt-1 mb-0">Helps us monitor mission success rates and identify logistical bottlenecks in real-time.</p>
                        </div>
                    </div>
                    <div className="p-6 rounded-2xl bg-secondary/50 border border-border/50 flex gap-4">
                        <div className="size-10 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-500 shrink-0"><MousePointer2 size={20}/></div>
                        <div>
                            <h4 className="font-black text-sm uppercase m-0">Advertising & Targeting</h4>
                            <p className="text-xs mt-1 mb-0">Synchronizes with the Rewards Center to deliver relevant promo codes and ecosystem offers.</p>
                        </div>
                    </div>
                </div>
              </section>

              <section>
                <h2 className="text-2xl text-foreground flex items-center gap-3">
                  <span className="text-primary">03.</span> Third-Party Nodes
                </h2>
                <p>
                  We utilize specialized tracking from partners such as Google Analytics and advertising networks to measure product performance and user behavioral trends. You can manage or opt-out via your browser settings or our in-app privacy dashboard.
                </p>
              </section>

              <section>
                <h2 className="text-2xl text-foreground flex items-center gap-3">
                  <span className="text-primary">04.</span> Your Choices
                </h2>
                <p>
                  You hold full control over your digital footprint. Disabling cookies via browser settings is possible, though some high-precision services (like map routing or wallet synchronization) may degrade.
                </p>
              </section>

              <div className="pt-12 border-t border-border/50 text-center">
                <p className="text-xs font-bold text-muted-foreground uppercase tracking-[0.2em]">Node Intelligence Support</p>
                <p className="text-sm font-black text-primary mt-2">privacy@eatalyft.cm</p>
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
