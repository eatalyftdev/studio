'use client';

import React from 'react';
import { ShieldCheck, Zap, Heart, Globe, Car, Utensils, Package, Bus } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

export default function AboutSection() {
    const verticals = [
        { label: 'Mobility', icon: Car, desc: 'LyftGo Premium ride-hailing.' },
        { label: 'Culinary', icon: Utensils, desc: 'Eatz gourmet food delivery.' },
        { label: 'Logistics', icon: Package, desc: 'E-send precision tracking.' },
        { label: 'Travel', icon: Bus, desc: 'Travey inter-city corridors.' }
    ];

    return (
        <section id="about" className="py-24 bg-background overflow-hidden">
            <div className="container mx-auto px-4 md:px-6">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
                    <div className="space-y-8">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-[10px] font-black uppercase tracking-widest">
                            <Globe size={14} /> Global Protocol
                        </div>
                        <h2 className="text-4xl md:text-6xl font-black font-headline text-foreground uppercase tracking-tighter leading-[0.9]">
                            The Purpose of <br /> <span className="text-primary">Our Ecosystem</span>
                        </h2>
                        <div className="space-y-6">
                            <p className="text-lg text-muted-foreground leading-relaxed font-medium">
                                <strong>EataLyft</strong> is Cameroon's premier integrated smart mobility platform.
                                We have engineered a unified ecosystem where convenience, security, and speed converge.
                            </p>
                            <p className="text-base text-muted-foreground leading-relaxed">
                                Our mission is to digitize urban services—from your daily commute to your evening meal. By leveraging
                                high-precision geospatial intelligence and a verified network of local partners, we ensure
                                every mission is fulfilled with professional excellence.
                            </p>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            {verticals.map((v) => (
                                <div key={v.label} className="p-4 rounded-2xl bg-secondary/50 border border-border/50 flex flex-col gap-3">
                                    <v.icon className="text-primary size-6" />
                                    <div>
                                        <h4 className="font-black text-[10px] uppercase tracking-widest">{v.label}</h4>
                                        <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-tighter mt-1">{v.desc}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="relative">
                        <div className="absolute inset-0 bg-primary/5 rounded-[3rem] blur-[100px]"></div>
                        <div className="relative grid grid-cols-1 gap-6">
                            <Card className="border-none shadow-2xl rounded-[2.5rem] bg-card overflow-hidden group">
                                <CardContent className="p-10 flex gap-6 items-start">
                                    <div className="size-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shrink-0 transition-transform group-hover:scale-110 duration-500">
                                        <ShieldCheck size={32} />
                                    </div>
                                    <div>
                                        <h3 className="text-xl font-black uppercase tracking-tighter mb-2">Security Core</h3>
                                        <p className="text-sm text-muted-foreground font-medium leading-relaxed">
                                            Every transaction and mission is protected by end-to-end encryption. Our verified partner protocol ensures 100% trust across the network.
                                        </p>
                                    </div>
                                </CardContent>
                            </Card>

                            <Card className="border-none shadow-2xl rounded-[2.5rem] bg-card overflow-hidden group">
                                <CardContent className="p-10 flex gap-6 items-start">
                                    <div className="size-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shrink-0 transition-transform group-hover:scale-110 duration-500">
                                        <Zap size={32} />
                                    </div>
                                    <div>
                                        <h3 className="text-xl font-black uppercase tracking-tighter mb-2">Instant Sync</h3>
                                        <p className="text-sm text-muted-foreground font-medium leading-relaxed">
                                            Our real-time dispatch node optimizes missions based on proximity, ensuring the fastest possible fulfillment for every request.
                                        </p>
                                    </div>
                                </CardContent>
                            </Card>

                            <Card className="border-none shadow-2xl rounded-[2.5rem] bg-card overflow-hidden group">
                                <CardContent className="p-10 flex gap-6 items-start">
                                    <div className="size-14 rounded-2xl bg-emerald-500/10 flex items-center justify-center text-emerald-600 shrink-0 transition-transform group-hover:scale-110 duration-500">
                                        <Heart size={32} />
                                    </div>
                                    <div>
                                        <h3 className="text-xl font-black uppercase tracking-tighter mb-2">Community Built</h3>
                                        <p className="text-sm text-muted-foreground font-medium leading-relaxed">
                                            EataLyft is more than an app; it's a growth engine for local restaurant owners, transport agencies, and independent pilots.
                                        </p>
                                    </div>
                                </CardContent>
                            </Card>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
