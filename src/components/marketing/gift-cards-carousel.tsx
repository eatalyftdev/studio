'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from 'framer-motion';
import { ArrowLeft, ArrowRight, ChevronRight, Sparkles } from 'lucide-react';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { SectionHeading } from '@/components/marketing/section-heading';
import { useGiftCards } from '@/hooks/use-gift-cards';

const BRAND_THEMES: Record<string, string> = {
  netflix: 'from-[#990000] via-[#E50914] to-[#450A0A]',
  spotify: 'from-[#065F46] via-[#1DB954] to-[#064E3B]',
  steam: 'from-[#171A21] via-[#1B2838] to-[#2A475E]',
  playstation: 'from-[#003087] via-[#0070D1] to-[#001F5B]',
  xbox: 'from-[#0E5A0E] via-[#107C10] to-[#052E05]',
  apple: 'from-[#18181B] via-[#27272A] to-[#09090B]',
  googleplay: 'from-[#0F766E] via-[#0284C7] to-[#1E3A8A]',
  amazon: 'from-[#131921] via-[#232F3E] to-[#9A3412]',
  uber: 'from-[#09090B] via-[#18181B] to-[#27272A]',
  airbnb: 'from-[#BE123C] via-[#FF5A5F] to-[#881337]',
};

function TiltCard({ children, className }: { children: React.ReactNode; className?: string }) {
  const reduced = useReducedMotion();
  const rx = useMotionValue(0);
  const ry = useMotionValue(0);
  const srx = useSpring(rx, { stiffness: 180, damping: 20 });
  const sry = useSpring(ry, { stiffness: 180, damping: 20 });

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reduced) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    ry.set(px * 14);
    rx.set(-py * 10);
  };

  const reset = () => {
    rx.set(0);
    ry.set(0);
  };

  return (
    <div style={{ perspective: 1000 }}>
      <motion.div
        onPointerMove={onMove}
        onPointerLeave={reset}
        style={{ rotateX: srx, rotateY: sry, transformStyle: 'preserve-3d' }}
        className={cn('will-change-transform', className)}
      >
        {children}
      </motion.div>
    </div>
  );
}

export function GiftCardsCarousel() {
  const { t } = useTranslation();
  const { products } = useGiftCards();
  const trackRef = React.useRef<HTMLDivElement>(null);

  const cards = React.useMemo(
    () =>
      products.map((p) => ({
        id: p.id,
        name: p.brand,
        category: p.category,
        tone: BRAND_THEMES[p.id] || 'from-slate-900 via-slate-800 to-slate-950',
        imageUrl: p.imageUrl,
      })),
    [products],
  );

  const scrollBy = (dir: 1 | -1) => {
    const el = trackRef.current;
    if (el) el.scrollBy({ left: dir * 310, behavior: 'smooth' });
  };

  return (
    <section className="relative overflow-hidden border-t border-border/50 bg-surface/40 py-20 sm:py-28">
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
          <SectionHeading
            align="left"
            eyebrow={t('sec_gifts')}
            title={t('gifts_h')}
            titleAccent={t('gifts_h_accent')}
            sub={t('gifts_sub')}
            className="mb-0"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => scrollBy(-1)}
              aria-label={t('gifts_prev')}
              className="inline-flex size-11 items-center justify-center rounded-full border border-border/70 bg-background text-foreground transition-colors hover:bg-accent"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => scrollBy(1)}
              aria-label={t('gifts_next')}
              className="inline-flex size-11 items-center justify-center rounded-full border border-border/70 bg-background text-foreground transition-colors hover:bg-accent"
            >
              <ArrowRight className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="relative overflow-hidden">
          <div
            ref={trackRef}
            className="flex snap-x snap-mandatory gap-4 overflow-x-auto py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {[...cards, ...cards].map((card, i) => (
              <Link
                key={`${card.id}-${i}`}
                href="/gift-cards"
                prefetch={false}
                className="group relative shrink-0 snap-start rounded-[1.85rem] p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <TiltCard>
                  <div
                    className={cn(
                      'relative flex h-56 w-[285px] sm:h-60 sm:w-[305px] flex-col justify-between overflow-hidden rounded-[1.5rem] border border-white/15 bg-gradient-to-br p-5 sm:p-6 text-white shadow-[0_18px_36px_-10px_rgba(0,0,0,0.38)]',
                      card.tone,
                    )}
                  >
                    {/* Subtle diagonal light sheen */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -right-12 -top-12 size-44 rounded-full bg-white/15 blur-2xl"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-[linear-gradient(125deg,rgba(255,255,255,0.18)_0%,rgba(255,255,255,0.02)_45%,transparent_65%)]"
                    />

                    {/* Top badge */}
                    <div className="relative z-10 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-black/45 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-white ring-1 ring-white/25">
                        <Sparkles className="size-3 text-amber-300" aria-hidden="true" />
                        <span>{t('gifts_instant') || 'Instant Delivery'}</span>
                      </span>
                      <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-white">
                        Boxo
                      </span>
                    </div>

                    {/* Seamless transparent white vector emblem (zero white box) */}
                    {card.imageUrl && (
                      <div className="relative z-10 my-auto flex items-center justify-center py-2">
                        <img
                          src={card.imageUrl}
                          alt={`${card.name} gift card`}
                          className="h-14 w-auto max-w-[140px] object-contain brightness-0 invert drop-shadow-[0_6px_14px_rgba(0,0,0,0.45)] transition-transform duration-300 group-hover:scale-110"
                          loading="lazy"
                        />
                      </div>
                    )}

                    {/* Bottom title & CTA */}
                    <div className="relative z-10 flex items-center justify-between gap-2 pt-1">
                      <div className="min-w-0 flex-1">
                        <p className="truncate whitespace-nowrap text-base sm:text-lg font-extrabold tracking-tight text-white drop-shadow-sm">
                          {card.name}
                        </p>
                        <p className="text-xs font-semibold text-white/85">
                          {card.category}
                        </p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/20 px-3 py-1.5 text-xs font-extrabold text-white transition-colors group-hover:bg-white group-hover:text-slate-950">
                        <span>{t('gifts_redeem') || 'Select'}</span>
                        <ChevronRight className="size-3.5" aria-hidden="true" />
                      </span>
                    </div>
                  </div>
                </TiltCard>
              </Link>
            ))}
          </div>
        </div>

        <p className="mt-6 text-center text-sm text-muted-foreground">{t('gifts_note')}</p>
      </div>
    </section>
  );
}

export default GiftCardsCarousel;