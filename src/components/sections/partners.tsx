
'use client';

import React from "react";
import Image from "next/image";
import { useCollection, useFirestore, useMemoFirebase } from "@/firebase";
import { collection, query, where, orderBy } from "firebase/firestore";
import { Card, CardContent } from "@/components/ui/card";

type Partner = {
    id: string;
    name: string;
    logoUrl: string;
    isActive: boolean;
};

export default function PartnersSection() {
  const firestore = useFirestore();

  const partnersQuery = useMemoFirebase(() => {
      if (!firestore) return null;
      return query(collection(firestore, 'partners'), where('isActive', '==', true), orderBy('order', 'asc'));
  }, [firestore]);

  const { data: partners, isLoading } = useCollection<Partner>(partnersQuery);

  const filteredPartners = partners?.filter(p => p.id !== '_init') || [];

  if (isLoading || filteredPartners.length === 0) return null;

  return (
    <section id="partners" className="py-16 lg:py-24 bg-secondary/30">
      <div className="container mx-auto px-4 md:px-6">
        <div className="text-center mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-[10px] font-black uppercase tracking-widest mb-4">
            Ecosystem Network
          </div>
          <h2 className="text-4xl md:text-5xl font-black font-headline text-foreground uppercase tracking-tight">
            Strategic Alliances
          </h2>
          <p className="text-lg text-muted-foreground mt-4 font-medium max-w-2xl mx-auto uppercase tracking-widest text-xs opacity-60">
            Unified with the region's leading industry experts
          </p>
        </div>
        
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6 lg:gap-10">
            {filteredPartners.map((partner) => (
                <Card key={partner.id} className="bg-card border-border/50 hover:border-primary/30 transition-all duration-[length:700ms] group rounded-[2rem] shadow-sm overflow-hidden active:scale-[0.98]">
                    <CardContent className="p-8 flex flex-col items-center justify-center text-center gap-6">
                        <div className="relative h-16 w-full flex items-center justify-center transition-transform duration-[length:700ms] group-hover:scale-110">
                            <Image
                                src={partner.logoUrl}
                                alt={`${partner.name} logo`}
                                fill
                                sizes="(max-width: 768px) 50vw, 25vw"
                                className="object-contain p-2 grayscale group-hover:grayscale-0 transition-all duration-[length:700ms]"
                            />
                        </div>
                        <div className="space-y-1">
                            <h3 className="font-black text-sm uppercase tracking-tighter text-foreground group-hover:text-primary transition-colors">{partner.name}</h3>
                            <p className="text-[8px] font-black text-muted-foreground uppercase tracking-[0.3em] opacity-40">Verified Partner</p>
                        </div>
                    </CardContent>
                </Card>
            ))}
        </div>
      </div>
    </section>
  );
}
