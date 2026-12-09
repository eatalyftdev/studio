'use client';

import * as React from 'react';
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from 'framer-motion';
import { ArrowLeft, ArrowRight, ChevronRight, Clock } from 'lucide-react';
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
    ry.set(px * 14);
    rx.set(-py * 10);
  };

  const reset = () => {
    rx.set(0);
    ry.set(0);
  };

  return (
    <div style={{ perspective: 900 }}>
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

  // Brand tiles follow the admin-managed catalog (name + tone); when the
  // endpoint is unreachable the hook serves the static list, so this never
  // renders empty and stays in sync with /gift-cards.
  const cards = React.useMemo(
    () => products.map((p) => ({ name: p.brand, tone: p.gradient, imageUrl: p.imageUrl })),
    [products],
  );

  const scrollBy = (dir: 1 | -1) => {
    const el = trackRef.current;
    if (el) el.scrollBy({ left: dir * 300, behavior: 'smooth' });
  };

  return (
    <section className="relative border-t border-border/50 bg-surface/40 py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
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
            className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {[...cards, ...cards].map((card, i) => (
              <a
                key={`${card.name}-${i}`}
                href="/payments"
                className="group shrink-0 snap-start rounded-[1.75rem] border border-border/70 bg-background p-1.5 shadow-sm transition-shadow duration-200 hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <TiltCard>
                  <div
                    className={cn(
                      'relative flex h-56 w-[300px] flex-col justify-between overflow-hidden rounded-[1.4rem] bg-gradient-to-br p-6 text-white',
                      card.tone,
                    )}
                  >
                    <div
                      aria-hidden="true"
                      className="absolute -right-10 -top-10 size-40 rounded-full bg-white/15 blur-2xl"
                    />
                    {card.imageUrl && (
                      <div className="absolute top-4 right-4 size-16 opacity-60 transition-opacity group-hover:opacity-100">
                        <img src={card.imageUrl} alt={`${card.name} logo`} className="size-full object-contain" loading="lazy" />
                      </div>
                    )}
                    <span className="relative inline-flex w-fit items-center gap-1.5 rounded-full bg-black/45 px-3 py-1 text-[11px] font-bold ring-1 ring-white/25">
                      <Clock className="size-3" aria-hidden="true" />
                      {t('gifts_instant')}
                    </span>
                    <div className="relative">
                      <p className="text-2xl font-bold tracking-tight">{card.name}</p>
                      <p className="mt-2 text-sm font-semibold">
                        from 2 000 XAF
                      </p>
                      <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-white/90">
                        {t('gifts_redeem')}
                        <ChevronRight
                          className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
                      </span>
                    </div>
                  </div>
                </TiltCard>
              </a>
            ))}
          </div>
        </div>

        <p className="mt-6 text-center text-sm text-muted-foreground">{t('gifts_note')}</p>
      </div>
    </section>
  );
}

export default GiftCardsCarousel;