'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, CalendarClock, Check, Copy, Tag } from 'lucide-react';
import { collection, limit, query, where } from 'firebase/firestore';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { useTranslation } from '@/lib/i18n';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Reveal, SectionHeading } from '@/components/marketing/section-heading';
import { cn } from '@/lib/utils';

type PromoCode = {
  id: string;
  code?: string;
  name?: string;
  discountType?: 'percentage' | 'fixed';
  discountValue?: number;
  applicableServices?: string[];
  isActive?: boolean;
  validUntil?: any;
  createdAt?: any;
};

function toMillis(value: any): number | null {
  if (!value) return null;
  if (typeof value?.toMillis === 'function') return value.toMillis();
  if (typeof value?.toDate === 'function') return value.toDate().getTime();
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : null;
}

export function PromoCodesSection() {
  const firestore = useFirestore();
  const { t } = useTranslation();
  const { toast } = useToast();
  const [copied, setCopied] = React.useState<string | null>(null);

  const promosQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(
      collection(firestore, 'promo_codes'),
      where('isActive', '==', true),
      limit(12),
    );
  }, [firestore]);

  const { data: promos, isLoading } = useCollection<PromoCode>(promosQuery);

  const activePromos = React.useMemo(() => {
    const now = Date.now();
    return (promos || [])
      .filter((promo) => {
        if (!promo || promo.id === '_init' || !promo.code) return false;
        const until = toMillis(promo.validUntil);
        return until === null || until > now;
      })
      .sort((a, b) => (toMillis(b.createdAt) ?? 0) - (toMillis(a.createdAt) ?? 0))
      .slice(0, 6);
  }, [promos]);

  const handleCopy = React.useCallback(
    async (code: string) => {
      try {
        await navigator.clipboard.writeText(code);
        setCopied(code);
        toast({ title: t('promo_copied'), description: code });
        window.setTimeout(() => setCopied((current) => (current === code ? null : current)), 2000);
      } catch {
        toast({ variant: 'destructive', title: t('promo_copy'), description: code });
      }
    },
    [t, toast],
  );

  if (!isLoading && activePromos.length === 0) return null;

  return (
    <section id="promos" className="py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow={t('sec_promos')}
          title={t('promos_h')}
          titleAccent={t('promos_h_accent')}
          sub={t('promos_sub')}
        />

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {isLoading
            ? Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={i}
                  className="h-[196px] animate-pulse rounded-[1.5rem] border border-border/70 bg-surface"
                />
              ))
            : activePromos.map((promo, i) => {
                const value =
                  promo.discountType === 'fixed'
                    ? `₣${(promo.discountValue ?? 0).toLocaleString()}`
                    : `${promo.discountValue ?? 0}%`;
                const isCopied = copied === promo.code;
                const code = promo.code as string;
                const services = (promo.applicableServices || []).filter(Boolean);
                const until = toMillis(promo.validUntil);

                return (
                  <Reveal key={promo.id} delay={0.05 * i}>
                    <div className="group relative flex h-full flex-col overflow-hidden rounded-[1.5rem] border border-dashed border-border bg-surface p-4 shadow-sm transition-shadow hover:shadow-card sm:p-5">
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -right-10 -top-10 size-28 rounded-full bg-brand-soft/60 blur-2xl"
                      />

                      <div className="relative flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand sm:size-11">
                            <Tag className="size-5" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-foreground sm:text-base">
                              {promo.name || code}
                            </p>
                            <p className="truncate text-xs font-medium text-muted-foreground">
                              {value} {t('promo_off')}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 rounded-full bg-brand-gradient px-3 py-1 text-xs font-extrabold text-white">
                          {value}
                        </span>
                      </div>

                      <div className="relative mt-4">
                        <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                          {t('promo_code_label')}
                        </p>
                        <button
                          type="button"
                          onClick={() => handleCopy(code)}
                          aria-label={`${t('promo_copy')} ${code}`}
                          className="mt-1 flex w-full items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-background px-3.5 py-3 text-left transition-colors hover:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                        >
                          <span className="truncate font-mono text-lg font-black uppercase tracking-widest text-foreground">
                            {code}
                          </span>
                          <span
                            className={cn(
                              'inline-flex shrink-0 items-center gap-1.5 text-xs font-bold uppercase tracking-wide',
                              isCopied ? 'text-success' : 'text-brand',
                            )}
                          >
                            {isCopied ? (
                              <Check className="size-4" aria-hidden="true" />
                            ) : (
                              <Copy className="size-4" aria-hidden="true" />
                            )}
                            {isCopied ? t('promo_copied') : t('promo_copy')}
                          </span>
                        </button>
                      </div>

                      <div className="relative mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-4 text-[11px] text-muted-foreground">
                        {(services.length ? services : [t('promo_services_all')]).slice(0, 3).map((service) => (
                          <span key={service} className="rounded-full bg-muted/50 px-2 py-0.5 font-semibold">
                            {service}
                          </span>
                        ))}
                        {until && (
                          <span className="inline-flex items-center gap-1">
                            <CalendarClock className="size-3.5" aria-hidden="true" />
                            {t('promo_until')} {new Date(until).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                    </div>
                  </Reveal>
                );
              })}
        </div>

        <Reveal className="mt-8 flex justify-center" delay={0.1}>
          <Button variant="outline" asChild className="h-12 rounded-2xl px-7 text-sm font-semibold">
            <Link href="/offers">
              {t('promo_view_all')}
              <ArrowRight className="ml-2 size-4" aria-hidden="true" />
            </Link>
          </Button>
        </Reveal>
      </div>
    </section>
  );
}

export default PromoCodesSection;