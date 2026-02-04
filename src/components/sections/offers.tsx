'use client';

import React from "react";
import Image from "next/image";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PlaceHolderImages } from "@/lib/placeholder-images";
import { useCollection, useFirestore, useMemoFirebase } from "@/firebase";
import { collection, query, where, orderBy, limit } from "firebase/firestore";
import { Tag, Sparkles, Percent, Ticket } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";

type PromoCode = {
  id: string;
  code: string;
  name: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  applicableServices: string[];
  isActive: boolean;
  validUntil?: any;
};

export default function OffersSection() {
  const firestore = useFirestore();
  const { toast } = useToast();

  const promosQuery = useMemoFirebase(() => {
      if (!firestore) return null;
      // Fetch only active promos for the public gallery, sorted by creation date
      return query(
        collection(firestore, 'promo_codes'), 
        where('isActive', '==', true),
        orderBy('createdAt', 'desc'),
        limit(6)
      );
  }, [firestore]);

  const { data: promos, isLoading } = useCollection<PromoCode>(promosQuery);

  const filteredPromos = promos?.filter(p => p.id !== '_init') || [];

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    toast({
        title: "Code Copied!",
        description: `Promo code ${code} is ready to use at checkout.`
    });
  };

  return (
    <section id="offers" className="py-16 lg:py-24 bg-secondary">
      <div className="container mx-auto px-4 md:px-6">
        <div className="text-center mb-12">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-bold uppercase tracking-widest mb-4">
            <Sparkles size={14} /> Rewards Center
          </div>
          <h2 className="text-4xl md:text-5xl font-black font-headline text-foreground uppercase tracking-tight">
            Ecosystem Discounts
          </h2>
          <p className="text-lg text-muted-foreground mt-4 font-body max-w-2xl mx-auto">
            Unlock exclusive savings across all Eatalyft services with our active reward campaigns.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {isLoading ? (
            Array.from({length: 3}).map((_, i) => (
              <Card key={i} className="h-[400px] animate-pulse bg-card/50" />
            ))
          ) : (
            filteredPromos.map((promo, index) => {
              // Cycle through placeholder images for visual variety
              const placeholderIds = ['card-background', 'hero-background', 'driver-onboarding-hero'];
              const image = PlaceHolderImages.find((img) => img.id === placeholderIds[index % placeholderIds.length]);
              
              return (
                <Card key={promo.id} className="overflow-hidden group border-none shadow-lg hover:shadow-2xl transition-all duration-500 bg-card">
                  <div className="relative h-48 w-full overflow-hidden">
                    {image && (
                      <Image
                        src={image.imageUrl}
                        alt={promo.name}
                        fill
                        className="object-cover transition-transform duration-700 group-hover:scale-110 opacity-80"
                        data-ai-hint={image.imageHint}
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-card to-transparent" />
                    <div className="absolute top-4 left-4">
                      <Badge className="bg-primary text-white font-black text-[10px] px-3 py-1 uppercase tracking-widest shadow-lg">
                        {promo.discountType === 'percentage' ? `${promo.discountValue}% OFF` : `₣${promo.discountValue} OFF`}
                      </Badge>
                    </div>
                    <div className="absolute bottom-4 left-4 right-4">
                       <p className="text-[10px] font-black text-primary uppercase tracking-[0.2em] mb-1 text-white">Active Campaign</p>
                       <h3 className="text-xl font-black text-white uppercase tracking-tighter truncate">{promo.name}</h3>
                    </div>
                  </div>
                  <CardHeader className="pt-4">
                    <CardDescription className="text-sm font-medium leading-relaxed line-clamp-2">
                      Get a {promo.discountType === 'percentage' ? `${promo.discountValue}%` : `₣${promo.discountValue}`} discount on your next transaction. Valid for {promo.applicableServices.join(', ')}.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pt-0 pb-6 space-y-4">
                    <div className="flex flex-wrap gap-2">
                      {promo.applicableServices.map(service => (
                        <Badge key={service} variant="secondary" className="text-[9px] font-bold uppercase tracking-tighter px-2 h-5 bg-secondary/50">
                          {service}
                        </Badge>
                      ))}
                    </div>
                    <div className="flex items-center justify-between p-3 rounded-xl bg-secondary/30 border border-dashed border-border group-hover:border-primary/30 transition-colors">
                      <div className="flex flex-col">
                        <span className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">PROMO CODE</span>
                        <span className="text-lg font-mono font-black text-foreground tracking-widest uppercase">{promo.code}</span>
                      </div>
                      <Button size="sm" className="h-9 px-4 font-black text-[10px] uppercase tracking-widest shadow-md shadow-primary/20" onClick={() => handleCopyCode(promo.code)}>
                        Copy Code
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>

        {!isLoading && filteredPromos.length === 0 && (
          <div className="text-center py-20 bg-card/30 rounded-3xl border border-dashed border-border/50">
            <Ticket className="mx-auto size-16 text-muted-foreground opacity-20 mb-4" />
            <h3 className="text-xl font-black uppercase tracking-tighter">No Active Campaigns</h3>
            <p className="text-muted-foreground mt-2 font-medium">Check back soon for new ecosystem rewards.</p>
          </div>
        )}
      </div>
    </section>
  );
}