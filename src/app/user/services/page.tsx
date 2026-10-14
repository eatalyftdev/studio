'use client';

/**
 * In-app services hub for logged-in users — driven by the shared SERVICES
 * config. Active services link straight to their app page; coming_soon
 * entries render labelled and inert. Public marketing keeps /services/*.
 */
import Link from 'next/link';
import { useUser } from '@/firebase';
import { useTranslation } from '@/lib/i18n';
import LoadingSpinner from '@/components/loading-spinner';
import BottomNav from '@/components/bottom-nav';
import { SERVICES } from '@/lib/services-config';
import { cn } from '@/lib/utils';

const ART: Record<string, string> = {
  bus: '/dashboard-assets/illustrations/service-bus.svg',
  hotel: '/dashboard-assets/illustrations/service-hotel.svg',
  handyman: '/dashboard-assets/illustrations/service-handyman.svg',
  nanny: '/dashboard-assets/illustrations/service-nanny.svg',
};

export default function UserServicesPage() {
  const { user, isUserLoading } = useUser();
  const { t, language } = useTranslation();

  if (isUserLoading || !user) return <LoadingSpinner />;

  const active = SERVICES.filter((s) => s.isActive && s.status === 'active' && s.appRoute);
  const soon = SERVICES.filter((s) => s.status === 'coming_soon');

  return (
    <div className="min-h-screen bg-background pb-28 lg:pb-12">
      <div className="mx-auto w-full max-w-4xl space-y-6 px-4 pt-4 sm:px-6">
        <div>
          <h1 className="text-xl font-black tracking-tight text-foreground sm:text-2xl">{t('services_title')}</h1>
          <p className="mt-0.5 text-xs text-muted-foreground">Book straight into the app — no marketing pages.</p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {active.map((svc) => (
            <Link
              key={svc.slug}
              href={svc.appRoute!}
              prefetch={false}
              className="ey-card group flex items-center gap-4 rounded-[1.25rem] border border-border/60 bg-card p-4 shadow-sm"
            >
              <span className="relative block h-20 w-28 shrink-0 overflow-hidden rounded-2xl bg-secondary/40" aria-hidden>
                {ART[svc.slug] && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={ART[svc.slug]} alt="" aria-hidden loading="lazy" className="h-full w-full object-cover" />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-foreground">
                  {language === 'fr' ? svc.nameFr : svc.name}
                </span>
                <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">
                  {language === 'fr' ? svc.shortDescriptionFr : svc.shortDescription}
                </span>
              </span>
              <span className="shrink-0 font-black text-brand" aria-hidden>→</span>
            </Link>
          ))}
        </div>

        {soon.length > 0 && (
          <div className="space-y-3">
            <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-muted-foreground">Coming soon</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {soon.map((svc) => (
                <div
                  key={svc.slug}
                  aria-disabled="true"
                  className={cn('flex items-center gap-4 rounded-[1.25rem] border border-dashed border-border/70 bg-secondary/30 p-4 opacity-70')}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-foreground">
                      {language === 'fr' ? svc.nameFr : svc.name}
                    </span>
                    <span className="mt-1 inline-block rounded-md bg-secondary px-2 py-0.5 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                      Coming soon
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      <BottomNav />
    </div>
  );
}
