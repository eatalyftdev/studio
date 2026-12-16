'use client';

import * as React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Plane, Bus, Clock, MapPin, Ticket } from 'lucide-react';
import { SectionHeading } from '@/components/marketing/section-heading';

interface TravelDeal {
  id: string;
  title: string;
  destination: string;
  operator: string;
  departure: string;
  duration: string;
  tier: string;
  priceXaf: number;
  seatsLeft: number;
  imageUrl: string;
  category: 'bus' | 'flight';
  popular: boolean;
}

export function TravelDeals() {
  const [deals, setDeals] = React.useState<TravelDeal[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/public/travel-deals', { cache: 'no-store' });
        const j = await res.json().catch(() => ({}));
        if (!cancelled && res.ok && j.source !== 'unavailable' && j.source !== 'error' && Array.isArray(j.deals)) {
          setDeals(j.deals);
          setError(false);
        } else if (!cancelled) {
          setError(true);
        }
      } catch {
        if (!cancelled) setError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  if (loading) {
    return (
      <section className="py-20 sm:py-28 border-t border-border/50">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex gap-3 animate-pulse">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-48 w-full rounded-[2rem] bg-muted" />
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section id="travel-deals" className="py-20 sm:py-28 border-t border-border/50 bg-surface/30">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Top Travel Deals"
          title="Deals to your favorite cities"
          titleAccent="from Douala to Yaoundé and beyond"
          sub="Book inter-city seats from trusted agencies. Pay in XAF, board with a digital ticket."
          className="mb-12"
        />

        {error ? (
          <p role="status" className="rounded-2xl border border-border bg-muted/30 px-5 py-10 text-center text-sm text-muted-foreground">
            Travel deals are temporarily unavailable. Please check back shortly.
          </p>
        ) : deals.length === 0 ? (
          <p role="status" className="rounded-2xl border border-dashed border-border bg-muted/20 px-5 py-10 text-center text-sm text-muted-foreground">
            No published travel deals are available right now.
          </p>
        ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {deals.map((deal) => (
            <div
              key={deal.id}
              className="group relative overflow-hidden rounded-[2rem] border border-border bg-background shadow-sm transition-all hover:border-brand/50"
            >
              <div className="relative aspect-[4/3]">
                <Image
                  src={deal.imageUrl}
                  alt={deal.title}
                  fill
                  sizes="(max-width: 768px) 100vw, 25vw"
                  className="object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0b0b0d]/60 to-transparent" />
                <div className="absolute top-4 left-4 z-10 flex items-center gap-1.5 rounded-full bg-black/50 px-2.5 py-1">
                  {deal.category === 'bus' ? <Bus size={3} strokeWidth={2} stroke="white" /> : <Plane size={3} strokeWidth={2} stroke="white" />}
                  <span className="text-[10px] font-bold uppercase tracking-widest text-white">{deal.category}</span>
                </div>
                {deal.popular && <div className="absolute top-4 right-4 z-10 rounded-full bg-brand px-2 py-1"><span className="text-[10px] font-bold text-white">Popular</span></div>}
              </div>

              <div className="p-5">
                <div className="flex items-start justify-between gap-2 mb-1">
                  <h3 className="text-base font-bold text-foreground leading-tight">{deal.title}</h3>
                  <span className="text-xs font-mono font-bold bg-muted/50 px-2 py-0.5 rounded text-brand">
                    XAF {deal.priceXaf.toLocaleString()}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mb-4 flex items-center gap-1.5">
                  <MapPin size={12} strokeWidth={1.5} />
                  <span>{deal.destination}</span>
                </p>
                <div className="grid gap-2 text-xs text-muted-foreground">
                  <div className="flex items-center gap-1.5">
                    <Clock size={14} strokeWidth={1.5} />
                    <span>{deal.departure} · {deal.duration}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Ticket size={14} strokeWidth={1.5} />
                    <span>{deal.seatsLeft} seats left</span>
                  </div>
                  <p className="text-xs font-medium text-foreground">{deal.tier}</p>
                </div>
                <Link
                  href={`/user/login?redirect=/travel?deal=${encodeURIComponent(deal.id)}`}
                  className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-gradient px-4 py-2 text-xs font-bold text-white transition-opacity hover:opacity-95"
                >
                  Book Now <span className="size-3.5">→</span>
                </Link>
              </div>
            </div>
          ))}
        </div>
        )}
      </div>
    </section>
  );
}
