'use client';

import Link from 'next/link';
import { ArrowRight, CheckCircle2, MessageSquare } from 'lucide-react';
import { useTranslation } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import { Reveal } from '@/components/marketing/section-heading';

const trust = ['MTN MoMo', 'Orange Money', 'EataPay', 'Visa', 'Mastercard'];

export function CtaSection() {
  const { t } = useTranslation();

  return (
    <section className="py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="relative overflow-hidden rounded-[2.5rem] bg-brand-gradient px-6 py-16 text-center text-white shadow-glow-brand sm:px-12 lg:py-20">
            <div
              aria-hidden="true"
              className="absolute -left-20 -top-24 size-72 rounded-full bg-white/10 blur-3xl"
            />
            <div
              aria-hidden="true"
              className="absolute -bottom-28 -right-16 size-80 rounded-full bg-black/10 blur-3xl"
            />

            <div className="relative">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-xs font-bold ring-1 ring-white/25">
                <span className="size-1.5 rounded-full bg-white animate-pulse" aria-hidden="true" />
                {t('cta_badge')}
              </span>
              <h2 className="mx-auto mt-6 max-w-2xl text-3xl font-bold leading-tight tracking-tight sm:text-4xl lg:text-5xl lg:leading-[1.1]">
                {t('cta_h')}
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-white/85 sm:text-lg">
                {t('cta_sub')}
              </p>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <Button
                  asChild
                  className="h-12 rounded-2xl border border-white/20 bg-background px-7 text-base font-bold text-brand shadow-lg transition-transform hover:-translate-y-0.5 active:translate-y-0"
                >
                  <Link href="/user/signup">
                    {t('get_started')}
                    <ArrowRight className="ml-2 size-4" aria-hidden="true" />
                  </Link>
                </Button>
                <Button
                  variant="ghost"
                  asChild
                  className="h-12 rounded-2xl border border-white/30 bg-white/10 px-7 text-base font-semibold text-white hover:bg-white/20 hover:text-white"
                >
                  <Link href="/contact">
                    <MessageSquare className="mr-2 size-4" aria-hidden="true" />
                    {t('cta_secondary')}
                  </Link>
                </Button>
              </div>

              <ul className="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
                {trust.map((name) => (
                  <li
                    key={name}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/75"
                  >
                    <CheckCircle2 className="size-3.5 text-white/70" aria-hidden="true" />
                    {name}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

export default CtaSection;