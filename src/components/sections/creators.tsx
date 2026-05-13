'use client';

/**
 * @fileOverview Horizon Creator Protocol Section.
 * High-fidelity acquisition node for marketers and influencers.
 * Synchronized with the Eatalyft Creator sub-domain.
 */

import React from "react";
import { Users, Zap, Coins, ArrowRight, ShieldCheck, TrendingUp, Share2, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const features = [
    {
        title: "Unique Node ID",
        desc: "Generate your custom mission promo code instantly.",
        icon: Zap,
        color: "text-primary"
    },
    {
        title: "Grid Commissions",
        desc: "Earn verified yields every time your code is synced at checkout.",
        icon: Coins,
        color: "text-emerald-500"
    },
    {
        title: "Real-time Audit",
        desc: "Track your network growth and earnings via the Creator Ledger.",
        icon: TrendingUp,
        color: "text-blue-500"
    }
];

export default function CreatorsSection() {
    return (
        <section id="creators" className="py-24 bg-background overflow-hidden relative">
            {/* Background Decor */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full h-full max-w-4xl bg-primary/5 rounded-full blur-[120px] -z-10"></div>

            <div className="container mx-auto px-4 md:px-6">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-16 items-center">

                    {/* Information Manifest */}
                    <div className="lg:col-span-7 space-y-8 animate-in fade-in slide-in-from-left-4 duration-1000">
                        <div className="space-y-4">
                            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-[10px] font-black uppercase tracking-widest">
                                <Share2 size={12} /> The Creator Protocol
                            </div>
                            <h2 className="text-4xl md:text-6xl font-black font-headline text-foreground uppercase tracking-tighter leading-none">
                                Monetize Your <br /> <span className="text-primary">Ecosystem Influence</span>
                            </h2>
                            <p className="text-xl text-muted-foreground font-medium max-w-xl leading-relaxed">
                                Join Cameroon's fastest growing smart mobility grid. Share your unique code and earn commissions on every ride, meal, and delivery within your network.
                            </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                            {features.map((f, i) => (
                                <div key={i} className="flex gap-5 p-6 rounded-[2rem] bg-secondary/30 border border-border/50 group hover:border-primary/30 transition-all duration-500 shadow-sm relative overflow-hidden">
                                    <div className={cn("size-12 rounded-2xl bg-background border border-border/50 flex items-center justify-center shrink-0 shadow-sm transition-transform group-hover:scale-110 group-hover:rotate-3", f.color)}>
                                        <f.icon size={24} />
                                    </div>
                                    <div className="space-y-1">
                                        <h4 className="font-black text-sm uppercase tracking-tight">{f.title}</h4>
                                        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest leading-relaxed opacity-60">{f.desc}</p>
                                    </div>
                                    <div className="absolute -right-4 -bottom-4 size-16 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                                </div>
                            ))}
                        </div>

                        <div className="pt-4">
                            <Button asChild className="h-20 px-10 rounded-[2rem] bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] shadow-2xl shadow-primary/40 active:scale-[0.98] transition-all group overflow-hidden relative border border-white/10">
                                <a href="https://eatalyft.cm/creator" target="_blank" rel="noopener noreferrer">
                                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                                    <span className="text-sm relative z-10">Initialize Creator Hub</span>
                                    <div className="ml-6 p-2 rounded-xl bg-white/20 border border-white/10 relative z-10 group-hover:translate-x-1 transition-transform">
                                        <ArrowRight size={24} strokeWidth={3} />
                                    </div>
                                </a>
                            </Button>
                        </div>
                    </div>

                    {/* Visual Node */}
                    <div className="lg:col-span-5 relative animate-in fade-in slide-in-from-right-4 duration-1000 delay-300">
                        <Card className="border-none shadow-2xl bg-card rounded-[3rem] overflow-hidden relative group">
                            <div className="absolute top-0 left-0 w-full h-1.5 bg-primary"></div>
                            <div className="p-10 space-y-10">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm border border-primary/10">
                                            <ShieldCheck size={20} />
                                        </div>
                                        <span className="text-[10px] font-black uppercase tracking-[0.3em] opacity-60">Verified Node Sync</span>
                                    </div>
                                    <div className="size-2 rounded-full bg-green-500 animate-pulse shadow-[0_0_10px_rgba(34,197,94,0.6)]"></div>
                                </div>

                                <div className="bg-secondary/30 rounded-[2rem] p-8 border border-border/50 shadow-inner text-center space-y-4">
                                    <p className="text-[9px] font-black uppercase tracking-[0.4em] text-muted-foreground opacity-40">Creator Commission</p>
                                    <h3 className="text-5xl font-black tracking-tighter text-foreground leading-none">Up to 15%</h3>
                                    <div className="flex items-center justify-center gap-2 pt-2">
                                        <Badge className="bg-emerald-500/10 text-emerald-600 border-none font-black text-[8px] uppercase tracking-widest px-2">Instant Payouts</Badge>
                                        <Badge className="bg-blue-500/10 text-blue-600 border-none font-black text-[8px] uppercase tracking-widest px-2">No Cap</Badge>
                                    </div>
                                </div>

                                <div className="space-y-6">
                                    <div className="flex items-center gap-4 group">
                                        <div className="size-8 rounded-lg bg-background border border-border flex items-center justify-center group-hover:border-primary/30 transition-all"><Check size={16} className="text-primary" /></div>
                                        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">High-Precision Dashboard</p>
                                    </div>
                                    <div className="flex items-center gap-4 group">
                                        <div className="size-8 rounded-lg bg-background border border-border flex items-center justify-center group-hover:border-primary/30 transition-all"><Check size={16} className="text-primary" /></div>
                                        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Unlimited Mission Accrual</p>
                                    </div>
                                    <div className="flex items-center gap-4 group">
                                        <div className="size-8 rounded-lg bg-background border border-border flex items-center justify-center group-hover:border-primary/30 transition-all"><Check size={16} className="text-primary" /></div>
                                        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Weekly EataPay Settlement</p>
                                    </div>
                                </div>

                                <div className="pt-6 border-t border-border/10 text-center">
                                    <p className="text-[8px] font-black uppercase tracking-[0.4em] text-muted-foreground opacity-40">Protocol Node AM-04-CREATOR</p>
                                </div>
                            </div>
                        </Card>
                    </div>

                </div>
            </div>
        </section>
    );
}
