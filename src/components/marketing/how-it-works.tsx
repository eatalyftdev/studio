'use client';

import Link from 'next/link';
import { ArrowRight, UserPlus, Wallet, Zap } from 'lucide-react';
import { useTranslation } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import { SectionHeading, Reveal } from '@/components/marketing/section-heading';

const steps = [
  { icon: UserPlus, title: 'how_1_title', desc: 'how_1_desc' },
  { icon: Wallet, title: 'how_2_title', desc: 'how_2_desc' },
  { icon: Zap, title: 'how_3_title', desc: 'how_3_desc' },
] as const;

export function HowItWorks() {
  const { t } = useTranslation();

  return (
    <section id="how" className="relative border-t border-border/50 bg-surface/50 py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow={t('sec_how')}
          title={t('how_h')}
          titleAccent={t('how_h_accent')}
          sub={t('how_sub')}
        />

        <div className="relative grid gap-6 md:grid-cols-3">
          <div
            aria-hidden="true"
            className="absolute left-[16.66%] right-[16.66%] top-10 hidden border-t-2 border-dashed border-border md:block"
          />
          {steps.map(({ icon: Icon, title, desc }, i) => (
            <Reveal key={title} delay={0.1 * i}>
              <div className="relative flex h-full flex-col items-center gap-4 rounded-[1.75rem] border border-border/70 bg-background p-8 text-center shadow-sm">
                <span className="relative inline-flex size-20 items-center justify-center rounded-3xl bg-brand-soft text-brand shadow-glow-brand ring-1 ring-brand/15">
                  <Icon className="size-8" aria-hidden="true" />
                  <span className="absolute -right-2 -top-2 inline-flex size-7 items-center justify-center rounded-xl bg-brand-gradient text-[11px] font-extrabold text-white shadow-glow-brand">
                    0{i + 1}
                  </span>
                </span>
                <h3 className="text-lg font-bold text-foreground">{t(title)}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{t(desc)}</p>
              </div>
            </Reveal>
          ))}
        </div>

        <Reveal className="mt-10 flex justify-center" delay={0.15}>
          <Button asChild className="h-12 rounded-2xl px-7 text-base font-semibold shadow-card">
            <Link href="/user/signup">
              {t('get_started')}
              <ArrowRight className="ml-2 size-4" aria-hidden="true" />
            </Link>
          </Button>
        </Reveal>
      </div>
    </section>
  );
}

export default HowItWorks;