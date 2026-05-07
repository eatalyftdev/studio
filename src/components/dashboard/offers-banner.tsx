'use client';

import Link from 'next/link';
import { collection, query, where, orderBy, limit } from 'firebase/firestore';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { ArrowRight, Gift, Sparkles, Copy, Check, Car, Utensils, Package, Hotel, Bus, Zap } from 'lucide-react';
import { useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

type PromoCode = {
  id: string;
  code?: string;
  title?: string;
  description?: string;
  discountType?: 'percentage' | 'fixed';
  discountValue?: number;
  discountPercent?: number;
  applicableServices?: string[];
  validUntil?: any;
  minimumOrderAmount?: number;
  isActive?: boolean;
  href?: string;
};

const SERVICE_THEMES: Record<string, { gradient: string; icon: any; label: string; link: string; accent: string }> = {
  Rides:   { gradient: 'from-primary via-red-600 to-rose-700',    icon: Car,      label: 'Rides',   link: '/ride',   accent: '#ef4444' },
  Food:    { gradient: 'from-orange-500 via-amber-500 to-yellow-500', icon: Utensils, label: 'Food',    link: '/food',   accent: '#f97316' },
  Parcels: { gradient: 'from-blue-600 via-blue-500 to-cyan-500',  icon: Package,  label: 'Parcels', link: '/parcel', accent: '#3b82f6' },
  Hotels:  { gradient: 'from-purple-600 via-violet-500 to-purple-700', icon: Hotel, label: 'Hotels', link: '/hotels', accent: '#8b5cf6' },
  Bus:     { gradient: 'from-teal-600 via-emerald-500 to-green-600',  icon: Bus,   label: 'Bus',     link: '/bus',    accent: '#14b8a6' },
};

function getTheme(services?: string[]) {
  if (!services || services.length === 0) return { gradient: 'from-primary via-red-600 to-red-700', icon: Sparkles, label: 'All Services', link: '/offers', accent: '#ef4444' };
  const s = services[0];
  return SERVICE_THEMES[s] ?? { gradient: 'from-zinc-700 via-zinc-600 to-zinc-800', icon: Zap, label: s, link: '/offers', accent: '#71717a' };
}

export function OffersBanner() {
  const firestore = useFirestore();
  const { toast } = useToast();
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const promosQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'promo_codes'), where('isActive', '==', true), orderBy('createdAt', 'desc'), limit(6));
  }, [firestore]);

  const { data: rawPromos } = useCollection<PromoCode>(promosQuery);

  const activePromos: PromoCode[] = (rawPromos || [])
    .filter(p => p.id !== '_init')
    .map(p => ({
      ...p,
      title: p.title || (p.discountValue ? (p.discountType === 'percentage' ? `${p.discountValue}% OFF` : `₣${p.discountValue} OFF`) : p.code || 'Special Offer'),
      description: p.description || 'Limited time offer. Tap to redeem.',
    }));

  const fallback: PromoCode[] = [
    { id: 'f1', code: 'EAT50', title: '50% OFF', description: 'First 3 food orders. New users only.', applicableServices: ['Food'] },
    { id: 'f2', code: 'RIDE20', title: '20% OFF', description: 'Next 2 rides. No minimum fare.', applicableServices: ['Rides'] },
    { id: 'f3', code: 'ESEND15', title: '15% OFF', description: 'Parcel deliveries this week.', applicableServices: ['Parcels'] },
  ];

  const offers = activePromos.length > 0 ? activePromos : fallback;

  const copyCode = (code: string, e: React.MouseEvent) => {
    e.preventDefault();
    navigator.clipboard.writeText(code).then(() => {
      setCopiedCode(code);
      toast({ title: 'Code copied!', description: `${code} is ready to use.` });
      setTimeout(() => setCopiedCode(null), 2000);
    });
  };

  return (
    <section className="space-y-3 animate-in fade-in slide-in-from-bottom-2 duration-700">
      <div className="flex items-center justify-between px-1">
        <h3 className="font-black text-base uppercase tracking-tighter">Offers for you</h3>
        <Link href="/offers" className="text-[10px] font-black text-primary uppercase tracking-widest hover:underline flex items-center gap-1 group">
          See all <ArrowRight size={11} className="group-hover:translate-x-0.5 transition-transform" />
        </Link>
      </div>

      {/* Horizontal scroll strip */}
      <div className="flex gap-3 overflow-x-auto pb-2 snap-x snap-mandatory scrollbar-none -mx-4 px-4">
        {offers.map((offer, i) => {
          const theme = getTheme(offer.applicableServices);
          const ServiceIcon = theme.icon;
          const discountLabel = offer.discountValue
            ? (offer.discountType === 'percentage' ? `${offer.discountValue}% OFF` : `₣${offer.discountValue} OFF`)
            : offer.title || 'Special';

          return (
            <Link
              key={offer.id}
              href={theme.link}
              className={cn(
                'group relative flex-shrink-0 w-64 rounded-[2rem] p-5 bg-gradient-to-br overflow-hidden',
                'snap-start active:scale-[0.97] transition-all duration-300 shadow-xl',
                theme.gradient,
              )}
            >
              <div className="absolute -top-6 -right-6 size-28 bg-white/10 rounded-full blur-2xl pointer-events-none" />
              <div className="absolute -bottom-4 -left-4 size-16 bg-white/5 rounded-full blur-xl pointer-events-none" />

              {/* Service badge */}
              <div className="flex items-center gap-1.5 mb-3">
                <ServiceIcon size={12} className="text-white/80" />
                <span className="text-white/70 text-[8px] font-black uppercase tracking-[0.2em]">{theme.label}</span>
              </div>

              {/* Discount value */}
              <h4 className="text-white text-3xl font-black tracking-tighter leading-none">{discountLabel}</h4>
              <p className="text-white/80 text-[10px] font-semibold mt-1.5 leading-snug line-clamp-2">{offer.description}</p>

              {/* Code chip */}
              {offer.code && (
                <button
                  type="button"
                  onClick={e => copyCode(offer.code!, e)}
                  className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/20 backdrop-blur-md border border-white/30 text-white font-mono font-black text-[10px] tracking-widest hover:bg-white/30 transition-all active:scale-95"
                >
                  {copiedCode === offer.code ? <Check size={10} /> : <Copy size={10} />}
                  {offer.code}
                </button>
              )}

              {/* Arrow */}
              <div className="absolute bottom-4 right-4 size-8 rounded-full bg-white/20 border border-white/30 flex items-center justify-center group-hover:bg-white/30 transition-all">
                <ArrowRight size={13} className="text-white group-hover:translate-x-0.5 transition-transform" />
              </div>
            </Link>
          );
        })}

        {/* View all card */}
        <Link
          href="/offers"
          className="flex-shrink-0 w-40 snap-start rounded-[2rem] border-2 border-dashed border-zinc-200 dark:border-zinc-700 flex flex-col items-center justify-center gap-2 active:scale-[0.97] transition-all p-4 hover:border-primary/40"
        >
          <div className="size-10 rounded-2xl bg-primary/10 flex items-center justify-center">
            <Gift size={20} className="text-primary" />
          </div>
          <span className="text-[10px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest text-center leading-tight">View All Offers</span>
          <ArrowRight size={14} className="text-primary" />
        </Link>
      </div>
    </section>
  );
}
