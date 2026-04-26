'use client';

/**
 * Offers For You — pulls active promotions from Firestore.
 * Uses the `promotions` collection (synced from admin panel).
 * Falls back to a beautiful default offer when no promos are configured.
 */

import Link from 'next/link';
import { collection, query, where, orderBy, limit } from 'firebase/firestore';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { ArrowRight, Gift, Sparkles, Copy, Check } from 'lucide-react';
import { useState } from 'react';
import { useToast } from '@/hooks/use-toast';

type Promotion = {
  id: string;
  title?: string;
  description?: string;
  code?: string;
  discountPercent?: number;
  discountValue?: number;
  href?: string;
  isActive?: boolean;
};

export function OffersBanner() {
  const firestore = useFirestore();
  const { toast } = useToast();
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Source from `promo_codes` collection (publicly readable, indexed, synced from admin panel).
  const promosQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'promo_codes'), where('isActive', '==', true), orderBy('createdAt', 'desc'), limit(3));
  }, [firestore]);

  const { data: promos } = useCollection<Promotion & { code?: string; description?: string }>(promosQuery);
  const activePromos = (promos || []).filter(p => p.id !== '_init').map(p => ({
    ...p,
    title: p.title || (p.discountPercent ? `${p.discountPercent}% OFF` : p.code || 'Special'),
    description: p.description || 'Tap to redeem your reward',
    href: p.href || '/food',
  }));

  // Default fallback offer if no promotions configured in admin panel
  const fallback: Promotion[] = [{
    id: 'welcome-50',
    title: '50% OFF',
    description: 'on your first 3 food orders!',
    code: 'EAT50',
    href: '/food',
  }];

  const offers = activePromos.length > 0 ? activePromos : fallback;
  const offer = offers[0];

  const copyCode = (code: string) => {
    navigator.clipboard.writeText(code).then(() => {
      setCopiedCode(code);
      toast({ title: 'Code copied!', description: `${code} is on your clipboard.` });
      setTimeout(() => setCopiedCode(null), 2000);
    });
  };

  return (
    <section className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-700">
      <div className="flex items-center justify-between px-1">
        <h3 className="font-black text-base uppercase tracking-tighter">Offers for you</h3>
        <Link href="/food" className="text-[10px] font-black text-primary uppercase tracking-widest hover:underline flex items-center gap-1 group">
          See all <ArrowRight size={11} className="group-hover:translate-x-0.5 transition-transform" />
        </Link>
      </div>

      <Link
        href={offer.href || '/food'}
        className="group relative flex items-center gap-4 p-5 rounded-[2rem] bg-gradient-to-br from-primary via-red-600 to-red-700 shadow-2xl shadow-primary/30 overflow-hidden active:scale-[0.99] transition-all"
      >
        {/* Decorative glows */}
        <div className="absolute -top-8 -right-8 size-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />
        <div className="absolute -bottom-6 -left-6 size-20 bg-white/5 rounded-full blur-xl pointer-events-none" />

        <div className="relative z-10 flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1.5">
            <Sparkles size={12} className="text-yellow-200" />
            <span className="text-white/80 text-[9px] font-black uppercase tracking-widest">Limited Time</span>
          </div>
          <h4 className="text-white text-2xl font-black tracking-tighter leading-none">
            {offer.discountPercent ? `${offer.discountPercent}% OFF` : offer.title || 'Special Offer'}
          </h4>
          <p className="text-white/90 text-[11px] font-bold mt-1 leading-snug">{offer.description || 'Tap to redeem'}</p>

          {offer.code && (
            <button
              type="button"
              onClick={(e) => { e.preventDefault(); copyCode(offer.code!); }}
              className="mt-3 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/20 backdrop-blur-md border border-white/30 text-white font-mono font-black text-xs tracking-widest hover:bg-white/30 transition-all"
            >
              {copiedCode === offer.code ? <Check size={11} /> : <Copy size={11} />}
              {offer.code}
            </button>
          )}
        </div>

        {/* Gift icon visual */}
        <div className="relative z-10 size-20 rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform duration-500">
          <Gift size={36} className="text-white" />
        </div>

        <div className="relative z-10 size-9 rounded-full bg-white text-primary flex items-center justify-center shadow-lg shrink-0 group-hover:translate-x-1 transition-transform">
          <ArrowRight size={16} />
        </div>
      </Link>
    </section>
  );
}
