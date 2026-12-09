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
    ry.set(px * 16);
    rx.set(-py * 12);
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
        tone: p.gradient,
        imageUrl: p.imageUrl,
        minPrice: p.denominations?.[0] ?? 2000,
      })),
    [products],
  );

  const scrollBy = (dir: 1 | -1) => {
    const el = trackRef.current;
    if (el) el.scrollBy({ left: dir * 320, behavior: 'smooth' });
  };

  return (
    <section className="relative overflow-hidden border-t border-border/50 bg-surface/40 py-20 sm:py-28">
      {/* Subtle ambient spectrum ribbon matching the layered gift card aesthetic */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-[radial-gradient(65%_60%_at_50%_100%,hsl(var(--primary)/0.14),transparent_75%)]"
      />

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
              className="inline-flex size-11 items-center justify-center rounded-full border border-border/70 bg-background text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => scrollBy(1)}
              aria-label={t('gifts_next')}
              className="inline-flex size-11 items-center justify-center rounded-full border border-border/70 bg-background text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <ArrowRight className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="relative overflow-hidden mask-fade-x">
          <div
            ref={trackRef}
            className="flex snap-x snap-mandatory gap-5 overflow-x-auto py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {[...cards, ...cards].map((card, i) => (
              <Link
                key={`${card.id}-${i}`}
                href="/gift-cards"
                prefetch={false}
                className="group relative shrink-0 snap-start rounded-[1.85rem] p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                {/* Layered depth backing card */}
                <div
                  aria-hidden="true"
                  className={cn(
                    'absolute inset-2 -rotate-3 rounded-[1.6rem] bg-gradient-to-br opacity-40 blur-[1px] transition-transform duration-300 group-hover:-rotate-6',
                    card.tone,
                  )}
                />

                <TiltCard>
                  <div
                    className={cn(
                      'relative flex h-60 w-[305px] flex-col justify-between overflow-hidden rounded-[1.5rem] border border-white/20 bg-gradient-to-br p-6 text-white shadow-[0_18px_38px_-10px_rgba(0,0,0,0.42)]',
                      card.tone,
                    )}
                  >
                    {/* Glossy diagonal sheen & soft light orb */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -right-12 -top-12 size-44 rounded-full bg-white/20 blur-2xl"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-[linear-gradient(125deg,rgba(255,255,255,0.22)_0%,rgba(255,255,255,0.03)_42%,transparent_60%)]"
                    />

                    <div className="relative flex items-start justify-between gap-3">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-black/40 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white ring-1 ring-white/25 backdrop-blur-sm">
                        <Sparkles className="size-3" aria-hidden="true" />
                        {t('gifts_instant')}
                      </span>

                      <span className="rounded-lg bg-white/15 px-2.5 py-1 text-xs font-extrabold tracking-tight text-white backdrop-blur-sm">
                        {card.minPrice.toLocaleString()} XAF
                      </span>
                    </div>

                    {/* Crisp brand emblem */}
                    {card.imageUrl && (
                      <div className="relative my-auto flex items-center justify-center">
                        <div className="flex size-20 items-center justify-center rounded-2xl bg-white/15 p-3.5 shadow-inner ring-1 ring-white/25 backdrop-blur-md transition-transform duration-300 group-hover:scale-110">
                          <img
                            src={card.imageUrl}
                            alt={`${card.name} gift card`}
                            className="size-full object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.35)]"
                            loading="lazy"
                          />
                        </div>
                      </div>
                    )}

                    <div className="relative flex items-end justify-between gap-2 pt-2">
                      <div>
                        <p className="text-xl font-extrabold tracking-tight">{card.name}</p>
                        <p className="text-xs font-medium text-white/80 capitalize">{card.category}</p>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-3 py-1.5 text-xs font-bold text-white backdrop-blur-sm transition-colors group-hover:bg-white group-hover:text-slate-950">
                        {t('gifts_redeem')}
                        <ChevronRight
                          className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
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