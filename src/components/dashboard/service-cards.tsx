'use client';

/**
 * Our Services — four cards from the shared SERVICES config (active only),
 * each with its pack illustration (SVG fallback; admin can later override
 * with a real photo) + pack icon badge + chevron. Logged-in users go
 * straight to the app page; press/hover animation only (.ey-card).
 */
import Link from 'next/link';
import { useTranslation } from '@/lib/i18n';
import { ACTIVE_SERVICES } from '@/lib/services-config';

const ART: Record<string, string> = {
  bus: '/dashboard-assets/illustrations/service-bus.svg',
  hotel: '/dashboard-assets/illustrations/service-hotel.svg',
  handyman: '/dashboard-assets/illustrations/service-handyman.svg',
  nanny: '/dashboard-assets/illustrations/service-nanny.svg',
};

const BADGE: Record<string, string> = {
  bus: '/dashboard-assets/icons/bus.svg',
  hotel: '/dashboard-assets/icons/hotel.svg',
  handyman: '/dashboard-assets/icons/handyman.svg',
  nanny: '/dashboard-assets/icons/nanny.svg',
};

const WANT = ['bus', 'hotel', 'handyman', 'nanny'] as const;

export function ServiceCards() {
  const { t, language } = useTranslation();
  const cards = WANT.map((slug) => ACTIVE_SERVICES.find((s) => s.slug === slug)).filter(
    (s): s is (typeof ACTIVE_SERVICES)[number] => Boolean(s),
  );
  if (cards.length === 0) return null;
  return (
    <section aria-label={t('services_title')} className="space-y-3">
      <div className="flex items-center justify-between px-1">
        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{t('services_title')}</h3>
        <Link href="/user/services" prefetch={false} className="text-xs font-bold text-brand no-underline">
          {t('services_view_all')} →
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((svc) => (
          <Link
            key={svc.slug}
            href={svc.appRoute || `/services/${svc.marketingSlug || svc.slug}`}
            prefetch={false}
            className="ey-card group overflow-hidden rounded-[1.25rem] border border-border/60 bg-card shadow-sm"
          >
            <span className="relative block aspect-[16/10] overflow-hidden bg-secondary/40">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={ART[svc.slug]} alt="" aria-hidden loading="lazy" className="h-full w-full object-cover" />
              <span className="absolute bottom-2 left-2 flex size-9 items-center justify-center rounded-xl bg-white/90 shadow-md dark:bg-black/60" aria-hidden>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={BADGE[svc.slug]} alt="" aria-hidden className="size-5" loading="lazy" />
              </span>
            </span>
            <span className="block p-3">
              <span className="block truncate text-sm font-bold text-foreground">
                {language === 'fr' ? svc.nameFr : svc.name}
              </span>
              <span className="mt-0.5 line-clamp-1 block text-xs text-muted-foreground">
                {language === 'fr' ? svc.shortDescriptionFr : svc.shortDescription}
              </span>
              <span className="mt-2 flex items-center justify-between">
                <span className="text-[11px] font-bold text-muted-foreground">
                  {svc.pricing ? `From ${svc.pricing.startingFrom.toLocaleString('en-US')} ${svc.pricing.currency}` : ''}
                </span>
                <span className="font-black text-brand" aria-hidden>→</span>
              </span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
