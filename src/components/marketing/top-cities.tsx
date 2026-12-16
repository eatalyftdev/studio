'use client';

import * as React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { MapPin, Bus, ArrowRight } from 'lucide-react';
import { SectionHeading } from '@/components/marketing/section-heading';
import { cn } from '@/lib/utils';

interface TopCity {
  id: string;
  name: string;
  region: string;
  imageUrl: string;
  description: string;
  popularRoutes: string[];
  dealsCount: number;
}

export function TopCities() {
  const [cities, setCities] = React.useState<TopCity[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/public/top-cities', { cache: 'no-store' });
        const j = await res.json().catch(() => ({}));
        if (!cancelled && res.ok && j.source !== 'unavailable' && j.source !== 'error' && Array.isArray(j.cities)) {
          setCities(j.cities);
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
          <div className="flex gap-4 animate-pulse">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-56 w-full rounded-[2rem] bg-muted" />
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section id="top-cities" className="py-20 sm:py-28 border-t border-border/50">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Top Cities"
          title="Discover Cameroon by road"
          titleAccent="from coastal Douala to highland Bamenda"
          sub="The most connected cities in our network, with daily departures and verified operators."
          className="mb-12"
        />

        {error ? (
          <p role="status" className="rounded-2xl border border-border bg-muted/30 px-5 py-10 text-center text-sm text-muted-foreground">
            City destinations are temporarily unavailable. Please check back shortly.
          </p>
        ) : cities.length === 0 ? (
          <p role="status" className="rounded-2xl border border-dashed border-border bg-muted/20 px-5 py-10 text-center text-sm text-muted-foreground">
            No published city destinations are available right now.
          </p>
        ) : (
        <div className="grid gap-8 md:grid-cols-3">
          {cities.map((city) => (
            <div
              key={city.id}
              className="group relative overflow-hidden rounded-[2rem] border border-border bg-background shadow-sm transition-all hover:border-brand/50"
            >
              <div className="relative aspect-[4/3]">
                <Image
                  src={city.imageUrl}
                  alt={city.name}
                  fill
                  sizes="(max-width: 768px) 100vw, 30vw"
                  className="object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0b0b0d]/60 to-transparent" />
                <div className="absolute bottom-4 left-4 z-10 flex items-center gap-1.5 rounded-full bg-black/50 px-2.5 py-1">
                  <MapPin size={3} strokeWidth={2} stroke="white" />
                  <span className="text-[10px] font-bold uppercase tracking-widest text-white">{city.region}</span>
                </div>
              </div>

              <div className="p-5">
                <div className="flex items-start justify-between gap-2 mb-1">
                  <h3 className="text-xl font-bold text-foreground leading-tight">{city.name}</h3>
                  <span className="text-xs font-mono font-bold bg-brand-soft text-brand px-2 py-0.5 rounded">
                    {city.dealsCount} deals
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mb-4 line-clamp-2">{city.description}</p>
                <div className="space-y-1.5">
                  {city.popularRoutes.map((route) => (
                    <Link
                      key={route}
                      href={`/user/login?redirect=/travel?from=${encodeURIComponent(city.name)}`}
                      className="flex items-center gap-1.5 text-xs font-medium text-brand transition-colors hover:text-brand/90"
                    >
                      <Bus size={12} strokeWidth={1.5} />
                      <span>{route}</span>
                      <ArrowRight size={12} strokeWidth={1.5} />
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
        )}
      </div>
    </section>
  );
}
