'use client';

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { useTranslation } from '@/lib/i18n';
import { SectionHeading } from '@/components/marketing/section-heading';

const ITEMS = 6;

export function FaqSection() {
  const { t } = useTranslation();

  return (
    <section id="faq" className="border-t border-border/50 bg-surface/40 py-20 sm:py-28">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow={t('sec_faq')}
          title={t('faq_h')}
          titleAccent={t('faq_h_accent')}
          sub={t('faq_sub')}
        />

        <Accordion type="single" collapsible className="w-full space-y-3">
          {Array.from({ length: ITEMS }).map((_, i) => (
            <AccordionItem
              key={i}
              value={`item-${i}`}
              className="rounded-2xl border border-border/70 bg-background px-5 shadow-sm data-[state=open]:ring-1 data-[state=open]:ring-brand/25"
            >
              <AccordionTrigger className="py-5 text-left text-sm font-bold text-foreground hover:no-underline [&[data-state=open]>svg]:rotate-180 [&>svg]:shrink-0 [&>svg]:text-brand">
                {t(`faq_q_${i}`)}
              </AccordionTrigger>
              <AccordionContent className="pb-5 text-sm leading-relaxed text-muted-foreground">
                {t(`faq_a_${i}`)}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}

export default FaqSection;