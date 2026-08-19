'use client';

import React from "react";
import { useCollection, useFirestore, useMemoFirebase } from "@/firebase";
import { collection, query, where, limit } from "firebase/firestore";
import { Card, CardContent } from "@/components/ui/card";
import { ShieldCheck, Building2, Globe, MapPin, ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

type Agency = {
    id: string;
    name: string;
    operatingCities: string[];
    isVerified: boolean;
    headOffice: string;
    logoUrl?: string;
};

export default function AgenciesSection() {
    const firestore = useFirestore();

    const agenciesQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(
            collection(firestore, 'agencies'),
            where('isVerified', '==', true),
            limit(8)
        );
    }, [firestore]);

    const { data: agencies, isLoading } = useCollection<Agency>(agenciesQuery);

    const filteredAgencies = agencies?.filter(a => a.id !== '_init') || [];

    if (isLoading || filteredAgencies.length === 0) return null;

    return (
        <section id="agencies" className="py-24 bg-background overflow-hidden">
            <div className="container mx-auto px-4 md:px-6">
                <div className="text-center mb-16 space-y-4">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-600 text-[10px] font-black uppercase tracking-widest mb-2">
                        Verified Carrier Partners
                    </div>
                    <h2 className="text-4xl md:text-5xl font-black font-headline text-foreground uppercase tracking-tight">
                        The Bus <span className="text-primary">Partner Network</span>
                    </h2>
                    <p className="text-lg text-muted-foreground font-medium max-w-2xl mx-auto">
                        Trusted bus agencies help customers find reliable inter-city routes, seats, and ticketing across Cameroon.
                    </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                    {filteredAgencies.map((agency) => (
                        <Card key={agency.id} className="bg-card border-border/50 hover:border-primary/30 transition-all duration-700 group rounded-[2.5rem] shadow-sm overflow-hidden active:scale-[0.98]">
                            <CardContent className="p-8 flex flex-col gap-6">
                                <div className="flex justify-between items-start">
                                    <Avatar className="size-14 rounded-2xl border-2 border-border/50 group-hover:border-primary/30 transition-all duration-500 shadow-sm p-1 bg-white">
                                        <AvatarImage src={agency.logoUrl} className="object-contain" />
                                        <AvatarFallback className="bg-secondary text-primary font-black"><Building2 size={24} /></AvatarFallback>
                                    </Avatar>
                                    <div className="flex flex-col items-end gap-2">
                                        <Badge className="bg-blue-500 text-white border-none font-black text-[8px] uppercase tracking-widest px-2 py-0.5 shadow-lg shadow-blue-500/20">
                                            <ShieldCheck size={10} className="mr-1" /> Verified
                                        </Badge>
                                    </div>
                                </div>

                                <div className="space-y-1">
                                    <h3 className="font-black text-xl uppercase tracking-tighter text-foreground group-hover:text-primary transition-colors leading-none">
                                        {agency.name}
                                    </h3>
                                    <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest opacity-60 flex items-center gap-1.5 mt-2">
                                        <MapPin size={10} className="text-primary" />
                                        HQ: {agency.headOffice?.split(',')[0] || 'Cameroon Hub'}
                                    </p>
                                </div>

                                <div className="pt-6 border-t border-border/10 flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <div className="size-2 rounded-full bg-green-500"></div>
                                        <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">
                                            {agency.operatingCities?.length || 0} ROUTE HUBS
                                        </span>
                                    </div>
                                    <Link href="/bus" className="text-muted-foreground group-hover:text-primary transition-all">
                                        <ArrowRight size={16} />
                                    </Link>
                                </div>
                            </CardContent>
                        </Card>
                    ))}
                </div>

                <div className="mt-16 text-center">
                    <div className="inline-flex items-center gap-4 p-2 pl-6 rounded-full bg-secondary/50 border border-border/50">
                        <span className="text-xs font-bold text-muted-foreground uppercase tracking-widest">Operate a bus agency or route network?</span>
                        <Button className="rounded-full font-black uppercase tracking-widest text-[9px] h-10 px-6 shadow-xl shadow-primary/20" asChild>
                            <Link href="/agency/signup">Partner With Us</Link>
                        </Button>
                    </div>
                </div>
            </div>
        </section>
    );
}
