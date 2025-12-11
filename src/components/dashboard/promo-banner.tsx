'use client';
import { Percent } from 'lucide-react';
import { useCollection } from '@/firebase';
import { useFirestore, useMemoFirebase } from '@/firebase/provider';
import { collection, query, where, orderBy, limit } from 'firebase/firestore';


export function PromoBanner() {

  const firestore = useFirestore();
  const promoQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    // Query for a specific offer, e.g., a ride offer
    return query(collection(firestore, 'offers'), where('code', '==', 'FUTURE50'), limit(1));
  }, [firestore]);

  const { data: promos, isLoading } = useCollection(promoQuery);

  if (isLoading || !promos || promos.length === 0) {
    return null; // Don't show banner if loading or no promo found
  }
  
  const promo = promos[0];

  return (
    <section className="mt-2">
      <div className="relative overflow-hidden rounded-xl bg-secondary p-5 border border-primary/20">
        <div className="absolute -right-10 -top-10 size-40 bg-primary/20 rounded-full blur-3xl"></div>
        <div className="flex items-center justify-between relative z-10">
          <div className="flex-1 pr-4">
            <span className="inline-block py-1 px-2 rounded bg-primary/20 text-primary text-xs font-bold mb-2">LIMITED OFFER</span>
            <h4 className="text-white text-xl font-bold leading-tight mb-1">{promo.title}</h4>
            <p className="text-muted-foreground text-sm">Use code <span className="text-white font-mono font-bold">{promo.code}</span> at checkout</p>
          </div>
          <div className="size-16 bg-gradient-to-br from-primary to-black rounded-lg flex items-center justify-center shadow-lg shadow-primary/20 shrink-0 rotate-3">
            <Percent className="h-8 w-8" />
          </div>
        </div>
      </div>
    </section>
  );
}
