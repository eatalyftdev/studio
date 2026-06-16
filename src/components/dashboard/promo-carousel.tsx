'use client';

/**
 * Hero Promo Carousel — full-width rotating banner.
 * Falls back to built-in slides if Firestore has no config.
 */

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState, useCallback } from 'react';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';

interface PromoSlide {
  id: string;
  headline: string;
  subtext: string;
  ctaText: string;
  ctaHref: string;
  imageUrl: string;
}

const DEFAULT_SLIDES: PromoSlide[] = [
  {
    id: 'bus',
    headline: 'TRAVEL SMARTER\nACROSS CAMEROON',
    subtext: 'Book bus tickets in seconds\nand travel with comfort',
    ctaText: 'BOOK NOW',
    ctaHref: '/bus',
    imageUrl: 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=800&q=80',
  },
  {
    id: 'food',
    headline: 'FOOD DELIVERED\nFAST & HOT',
    subtext: 'From 1,000+ restaurants\nright to your door',
    ctaText: 'ORDER NOW',
    ctaHref: '/food',
    imageUrl: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=800&q=80',
  },
  {
    id: 'ride',
    headline: 'GET A RIDE\nIN SECONDS',
    subtext: 'Verified drivers, safe rides\nanywhere in Cameroon',
    ctaText: 'BOOK RIDE',
    ctaHref: '/ride',
    imageUrl: 'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=800&q=80',
  },
];

export function PromoCarousel() {
  const [current, setCurrent] = useState(0);
  const slides = DEFAULT_SLIDES;

  const next = useCallback(() => {
    setCurrent(c => (c + 1) % slides.length);
  }, [slides.length]);

  useEffect(() => {
    const timer = setInterval(next, 4000);
    return () => clearInterval(timer);
  }, [next]);

  const slide = slides[current];

  return (
    <div className="relative mx-4 rounded-2xl overflow-hidden select-none" style={{ height: 180 }}>
      {/* Background image */}
      <Image
        src={slide.imageUrl}
        alt={slide.headline}
        fill
        className="object-cover transition-opacity duration-500"
        sizes="(max-width: 640px) 100vw, 640px"
        priority
      />

      {/* Red gradient overlay */}
      <div className="absolute inset-0 bg-gradient-to-r from-[#C81D23]/95 via-[#E31E24]/85 to-[#E31E24]/30" />

      {/* Decorative dotted map lines */}
      <svg className="absolute right-0 top-0 h-full w-1/2 opacity-20" viewBox="0 0 200 180" fill="none">
        <circle cx="160" cy="40"  r="6" fill="white" />
        <circle cx="60"  cy="140" r="8" fill="white" />
        <path d="M160,40 C140,80 100,100 60,140" stroke="white" strokeWidth="2" strokeDasharray="6 4" />
        <circle cx="160" cy="40"  r="14" stroke="white" strokeWidth="1.5" fill="none" />
        <circle cx="60"  cy="140" r="16" stroke="white" strokeWidth="1.5" fill="none" />
      </svg>

      {/* Content */}
      <div className="absolute inset-0 flex flex-col justify-center px-5 py-4">
        <h2 className="text-white font-black text-[17px] leading-tight tracking-tight whitespace-pre-line mb-1.5">
          {slide.headline}
        </h2>
        <p className="text-white/80 text-[11px] font-semibold leading-snug whitespace-pre-line mb-4">
          {slide.subtext}
        </p>
        <Link
          href={slide.ctaHref}
          className="inline-flex items-center gap-2 self-start px-5 h-9 rounded-full bg-white text-[#E31E24] text-[11px] font-black uppercase tracking-widest shadow-lg active:scale-95 transition-transform"
        >
          {slide.ctaText}
          <ArrowRight size={12} />
        </Link>
      </div>

      {/* Dot indicators */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5">
        {slides.map((_, i) => (
          <button
            key={i}
            type="button"
            onClick={() => setCurrent(i)}
            className={cn(
              'rounded-full transition-all duration-300',
              i === current ? 'w-5 h-2 bg-white' : 'w-2 h-2 bg-white/50',
            )}
            aria-label={`Slide ${i + 1}`}
          />
        ))}
      </div>
    </div>
  );
}
