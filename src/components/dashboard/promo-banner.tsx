'use client';
import React from 'react';
import { Percent, Copy, Check, Sparkles } from 'lucide-react';
import { useCollection } from '@/firebase';
import { useFirestore, useMemoFirebase } from '@/firebase/provider';
import { collection, query, where, orderBy, limit } from 'firebase/firestore';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import {
  Carousel,
  CarouselContent,
  CarouselItem,
} from '@/components/ui/carousel';
import Autoplay from "embla-carousel-autoplay";

type PromoCode = {
  id: string;
  code: string;
  name: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  isActive: boolean;
  description?: string;
};

export function PromoBanner() {
  const firestore = useFirestore();
  const { toast } = useToast();
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  
  const promoQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(
      collection(firestore, 'promo_codes'), 
      where('isActive', '==', true), 
      orderBy('createdAt', 'desc'),
      limit(5)
    );
  }, [firestore]);

  const { data: promos, isLoading } = useCollection<PromoCode>(promoQuery);

  const handleCopyCode = (code: string, id: string) => {
    navigator.clipboard.writeText(code);
    setCopiedId(id);
    toast({
        title: "Voucher Copied!",
        description: `Apply ${code} at checkout for your discount.`
    });
    setTimeout(() => setCopiedId(null), 2000);
  };

  const filteredPromos = promos?.filter(p => p.id !== '_init') || [];

  if (isLoading || filteredPromos.length === 0) {
    return null; 
  }

  return (
    <section className="mt-2 animate-in fade-in slide-in-from-bottom-2 duration-[length:700ms]">
      <Carousel 
        opts={{ align: "start", loop: true }}
        plugins={[Autoplay({ delay: 5000 })]}
        className="w-full"
      >
        <CarouselContent className="-ml-0">
          {filteredPromos.map((promo) => (
            <CarouselItem key={promo.id} className="pl-0">
              <div className="relative overflow-hidden rounded-[2rem] bg-card border border-primary/20 shadow-xl group">
                <div className="absolute -right-10 -top-10 size-48 bg-primary/10 rounded-full blur-[60px] group-hover:bg-primary/20 transition-colors duration-[length:700ms]"></div>
                <div className="absolute -left-10 -bottom-10 size-32 bg-primary/5 rounded-full blur-[40px]"></div>
                
                <div className="flex items-center justify-between relative z-10 p-6 gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-2">
                        <Badge className="bg-primary/20 text-primary border-primary/30 text-[9px] font-black uppercase tracking-widest px-2 py-0.5">
                            <Sparkles className="size-2.5 mr-1" /> Verified Deal
                        </Badge>
                    </div>
                    <h4 className="text-white text-xl font-black leading-tight tracking-tighter uppercase truncate pr-2">
                        {promo.name}
                    </h4>
                    <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest mt-1 opacity-60 truncate line-clamp-1">
                        {promo.description || `Save on your next ecosystem mission.`}
                    </p>
                    <div className="flex items-center gap-3 mt-4">
                        <div className="bg-secondary/50 rounded-xl px-4 py-2 border border-border/50 flex items-center gap-2">
                            <span className="text-primary font-mono font-black text-base tracking-[0.2em] uppercase">{promo.code}</span>
                        </div>
                        <button 
                            onClick={() => handleCopyCode(promo.code, promo.id)}
                            className={cn(
                                "size-10 rounded-xl flex items-center justify-center transition-all active:scale-90 shadow-lg",
                                copiedId === promo.id ? "bg-green-500 text-white" : "bg-primary text-white shadow-primary/20"
                            )}
                        >
                            {copiedId === promo.id ? <Check size={18} /> : <Copy size={18} />}
                        </button>
                    </div>
                  </div>
                  
                  <div className="flex flex-col items-center justify-center shrink-0">
                    <div className="size-20 bg-gradient-to-br from-primary to-black rounded-[1.5rem] flex items-center justify-center shadow-2xl shadow-primary/30 group-hover:rotate-6 transition-transform duration-[length:700ms]">
                        <Percent className="text-white h-10 w-10" strokeWidth={3} />
                    </div>
                    <p className="text-[11px] font-black text-primary uppercase mt-3 tracking-[0.2em] animate-pulse">
                        {promo.discountType === 'percentage' ? `${promo.discountValue}% SAVINGS` : `₣${promo.discountValue} OFF`}
                    </p>
                  </div>
                </div>
                
                <div className="relative z-10 bg-white/5 backdrop-blur-sm border-t border-white/5 py-2 px-6 flex justify-between items-center group-hover:bg-white/10 transition-colors">
                    <span className="text-[8px] font-black text-white/40 uppercase tracking-[0.3em]">Horizon Rewards Gateway</span>
                    <span className="text-[8px] font-black text-primary uppercase tracking-[0.2em]">One Use Only</span>
                </div>
              </div>
            </CarouselItem>
          ))}
        </CarouselContent>
      </Carousel>
    </section>
  );
}
