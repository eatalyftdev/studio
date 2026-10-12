'use client';

import Link from 'next/link';
import { MessageSquare, Quote } from 'lucide-react';
import { useTranslation } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import { Reveal, SectionHeading } from '@/components/marketing/section-heading';

const rows = [
  { from: 0, to: 5, dir: 'animate-marquee' },
  { from: 0, to: 5, dir: 'animate-marquee-reverse' },
] as const;

function TestimonialCard({ index }: { index: number }) {
  const { t } = useTranslation();
  return (
    <figure className="flex w-[320px] shrink-0 flex-col gap-4 rounded-[1.75rem] border border-border/70 bg-background p-6 shadow-sm">
      <Quote className="size-5 text-brand" aria-hidden="true" />
      <blockquote className="text-sm leading-relaxed text-foreground/90">
        {t(`stories_q_${index}`)}
      </blockquote>
      <figcaption className="mt-auto flex items-center gap-3">
        <span className="inline-flex size-10 items-center justify-center rounded-full bg-brand-soft text-sm font-extrabold text-brand-red-text">
          {t(`stories_a_${index}`).charAt(0)}
        </span>
        <div className="leading-tight">
          <p className="text-sm font-bold text-foreground">{t(`stories_a_${index}`)}</p>
          <p className="text-xs text-muted-foreground">{t(`stories_r_${index}`)}</p>
        </div>
      </figcaption>
    </figure>
  );
}

export function Testimonials() {
  const { t } = useTranslation();

  return (
    <section className="overflow-hidden py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow={t('sec_stories')}
          title={t('stories_h')}
          titleAccent={t('stories_h_accent')}
          sub={t('stories_sub')}
        />
      </div>

      <div className="group/rows relative flex flex-col gap-4">
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-background to-transparent sm:w-32" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-background to-transparent sm:w-32" />

        {rows.map(({ from, to, dir }) => (
          <div
            key={dir}
            className="flex w-max gap-4 px-4 motion-reduce:flex-wrap motion-reduce:justify-center"
          >
            <ul className={`flex w-max gap-4 ${dir} motion-reduce:animate-none group-hover/rows:[animation-play-state:paused]`}>
              {Array.from({ length: to - from }).map((_, i) => (
                <li key={`${dir}-a-${i}`}>
                  <TestimonialCard index={from + i} />
                </li>
              ))}
            </ul>
            <ul
              aria-hidden="true"
              className={`flex w-max gap-4 ${dir} motion-reduce:animate-none group-hover/rows:[animation-play-state:paused]`}
            >
              {Array.from({ length: to - from }).map((_, i) => (
                <li key={`${dir}-b-${i}`}>
                  <TestimonialCard index={from + i} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      {/* Next step, placed where doubt is highest: after the social proof and
          before the FAQ absorbs the remaining objections. */}
      <div className="mx-auto mt-16 max-w-3xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="rounded-[2rem] border border-border/70 bg-surface p-8 text-center shadow-sm sm:p-10">
            <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-brand-soft text-brand">
              <MessageSquare className="size-5" aria-hidden="true" />
            </span>
            <h2 className="mt-5 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {t('stories_cta_h')}
            </h2>
            <p className="mx-auto mt-3 max-w-[46ch] text-sm leading-relaxed text-muted-foreground">
              {t('stories_cta_sub')}
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Button
                asChild
                className="h-12 rounded-2xl bg-brand-gradient px-7 text-base font-bold text-white shadow-glow-brand transition-transform hover:-translate-y-0.5 active:translate-y-0"
              >
                <Link href="/contact">
                  <MessageSquare className="mr-2 size-4" aria-hidden="true" />
                  {t('stories_cta_btn')}
                </Link>
              </Button>
              <Button
                variant="outline"
                asChild
                className="h-12 rounded-2xl border-border/70 bg-background/60 px-6 text-sm font-medium text-muted-foreground hover:text-foreground"
              >
                <Link href="/user/signup">{t('stories_cta_secondary')}</Link>
              </Button>
            </div>
            <p className="mt-5 text-xs text-muted-foreground">{t('stories_cta_note')}</p>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

export default Testimonials;