'use client';
import { Percent, ArrowRight, Ticket, Sparkles } from 'lucide-react';
import { useCollection } from '@/firebase';
import { useFirestore, useMemoFirebase } from '@/firebase/provider';
import { collection, query, where, orderBy, limit } from 'firebase/firestore';
import { Badge } from '../ui/badge';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

type PromoCode = {
  id: string;
  code: string;
  name: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  isActive: boolean;
};

export function PromoBanner() {
  const firestore = useFirestore();
  const { toast } = useToast();
  
  const promoQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    // Fetch the single latest active promo for the user dashboard
    return query(
      collection(firestore, 'promo_codes'), 
      where('isActive', '==', true), 
      orderBy('createdAt', 'desc'),
      limit(1)
    );
  }, [firestore]);

  const { data: promos, isLoading } = useCollection<PromoCode>(promoQuery);

  if (isLoading || !promos || promos.length === 0 || promos[0].id === '_init') {
    return null; 
  }
  
  const promo = promos[0];

  const handleCopyCode = () => {
    navigator.clipboard.writeText(promo.code);
    toast({
        title: "Voucher Copied!",
        description: `Apply ${promo.code} at checkout for your discount.`
    });
  };

  return (
    <section className="mt-2 animate-in fade-in slide-in-from-bottom-2 duration-700">
      <div className="relative overflow-hidden rounded-2xl bg-card border border-primary/20 shadow-xl group">
        {/* Cinematic Background Decoration */}
        <div className="absolute -right-10 -top-10 size-48 bg-primary/10 rounded-full blur-[60px] group-hover:bg-primary/20 transition-colors duration-500"></div>
        <div className="absolute -left-10 -bottom-10 size-32 bg-primary/5 rounded-full blur-[40px]"></div>
        
        <div className="flex items-center justify-between relative z-10 p-5 gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-2">
                <Badge className="bg-primary/20 text-primary border-primary/30 hover:bg-primary/30 text-[9px] font-black uppercase tracking-widest px-2 py-0.5">
                    <Sparkles className="size-2.5 mr-1" /> Limited Offer
                </Badge>
            </div>
            <h4 className="text-white text-xl font-black leading-tight tracking-tighter uppercase truncate pr-2">
                {promo.name}
            </h4>
            <div className="flex items-baseline gap-2 mt-1.5">
                <p className="text-muted-foreground text-xs font-bold uppercase tracking-widest">Code:</p>
                <span className="text-primary font-mono font-black text-lg tracking-[0.2em]">{promo.code}</span>
            </div>
          </div>
          
          <div className="flex flex-col items-center justify-center shrink-0">
            <div className="size-16 bg-gradient-to-br from-primary to-black rounded-2xl flex items-center justify-center shadow-2xl shadow-primary/30 group-hover:scale-110 transition-transform duration-500 rotate-3">
                <Percent className="text-white h-8 w-8" strokeWidth={2.5} />
            </div>
            <p className="text-[10px] font-black text-primary uppercase mt-3 tracking-widest">
                {promo.discountType === 'percentage' ? `${promo.discountValue}% OFF` : `₣${promo.discountValue} OFF`}
            </p>
          </div>
        </div>
        
        <button 
            className="w-full bg-primary/5 hover:bg-primary/10 py-3 border-t border-primary/10 flex items-center justify-center gap-2 transition-colors group/btn"
            onClick={handleCopyCode}
        >
            <span className="text-[10px] font-black uppercase tracking-[0.3em] text-white">Copy Voucher Code</span>
            <ArrowRight className="size-3 text-primary group-hover/btn:translate-x-1 transition-transform" />
        </button>
      </div>
    </section>
  );
}