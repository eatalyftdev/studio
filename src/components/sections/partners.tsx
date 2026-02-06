
'use client';

import Image from "next/image";
import { useCollection, useFirestore, useMemoFirebase } from "@/firebase";
import { collection, query, where, orderBy } from "firebase/firestore";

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
    <section id="partners" className="py-16 lg:py-24 bg-background overflow-hidden">
      <div className="container mx-auto px-4 md:px-6">
        <div className="text-center mb-12">
          <h2 className="text-4xl font-black font-headline text-foreground uppercase tracking-tight">
            Strategic Alliances
          </h2>
          <p className="text-lg text-muted-foreground mt-2 font-medium max-w-2xl mx-auto uppercase tracking-widest text-xs opacity-60">
            Powered by industry leading technology and regional experts
          </p>
        </div>
        <div className="relative">
            <div className="overflow-hidden w-full group">
                <div className="flex animate-infinite-scroll group-hover:[animation-play-state:paused]">
                    {[...filteredPartners, ...filteredPartners, ...filteredPartners].map((partner, index) => (
                         <div key={`${partner.id}-${index}`} className="flex-shrink-0 w-48 h-24 flex items-center justify-center mx-8">
                            <img
                                src={partner.logoUrl}
                                alt={`${partner.name} logo`}
                                className="object-contain max-h-12 w-auto grayscale opacity-40 hover:grayscale-0 hover:opacity-100 transition-all duration-500 hover:scale-110"
                            />
                        </div>
                    ))}
                </div>
            </div>
        </div>
      </div>
    </section>
  );
}
