'use client';

/**
 * Boxo landing page — first-class mini apps hub.
 * Categorized mini apps derived from actual Boxo host-app configuration.
 * Each card links to a functional Boxo mini app route.
 */
import Link from 'next/link';
import { useTranslation } from '@/lib/i18n';
import { ArrowUpRight, Globe, Gift, Gamepad2, CreditCard, Building2, Bus, Wifi, HandCoins, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DashboardShell } from '@/components/dashboard/shell';

type BoxoMiniApp = {
  key: string;
  labelKey: string;
  descKey: string;
  href: string;
  categoryKey: string;
  Icon: React.ComponentType<{ className?: string }>;
  gradient: string;
};

type BoxoCategory = {
  key: string;
  labelKey: string;
  apps: BoxoMiniApp[];
};

const CATEGORIES: BoxoCategory[] = [
  {
    key: 'travel',
    labelKey: 'boxo_cat_travel',
    apps: [
      {
        key: 'esim',
        labelKey: 'boxo_esim',
        descKey: 'boxo_esim_desc',
        href: '/user/boxo/esim',
        categoryKey: 'travel',
        Icon: Globe,
        gradient: 'from-blue-500 via-purple-600 to-indigo-900',
      },
      {
        key: 'bus',
        labelKey: 'boxo_bus',
        descKey: 'boxo_bus_desc',
        href: '/bus',
        categoryKey: 'travel',
        Icon: Bus,
        gradient: 'from-rose-500 via-fuchsia-600 to-violet-900',
      },
    ],
  },
  {
    key: 'payments',
    labelKey: 'boxo_cat_payments',
    apps: [
      {
        key: 'billpay',
        labelKey: 'boxo_bills',
        descKey: 'boxo_bills_desc',
        href: '/user/boxo/billpay',
        categoryKey: 'payments',
        Icon: CreditCard,
        gradient: 'from-amber-400 via-orange-600 to-red-900',
      },
      {
        key: 'giftcards',
        labelKey: 'boxo_giftcards',
        descKey: 'boxo_giftcards_desc',
        href: '/gift-cards',
        categoryKey: 'payments',
        Icon: Gift,
        gradient: 'from-emerald-400 via-teal-600 to-cyan-900',
      },
    ],
  },
  {
    key: 'entertainment',
    labelKey: 'boxo_cat_entertainment',
    apps: [
      {
        key: 'games',
        labelKey: 'boxo_games',
        descKey: 'boxo_games_desc',
        href: '/games',
        categoryKey: 'entertainment',
        Icon: Gamepad2,
        gradient: 'from-indigo-400 via-blue-600 to-slate-900',
      },
    ],
  },
  {
    key: 'services',
    labelKey: 'boxo_cat_services',
    apps: [
      {
        key: 'handyman',
        labelKey: 'boxo_handyman',
        descKey: 'boxo_handyman_desc',
        href: '/handyman',
        categoryKey: 'services',
        Icon: HandCoins,
        gradient: 'from-emerald-500 via-teal-600 to-cyan-900',
      },
      {
        key: 'nanny',
        labelKey: 'boxo_nanny',
        descKey: 'boxo_nanny_desc',
        href: '/nanny',
        categoryKey: 'services',
        Icon: Sparkles,
        gradient: 'from-rose-500 via-fuchsia-600 to-violet-900',
      },
    ],
  },
];

export default function BoxoPage() {
  const { t, language } = useTranslation();
  return (
    <DashboardShell>
      <div className="mx-auto w-full max-w-4xl space-y-6 px-4 pt-6 sm:px-6 lg:max-w-5xl">
        {/* Boxo header */}
        <section className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-brand via-brand/90 to-brand/80 p-6 sm:p-8 text-white shadow-xl">
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-3xl font-black tracking-tighter uppercase sm:text-4xl">{t('boxo_title')}</h1>
              <p className="mt-2 text-brand-soft/90 text-sm sm:text-base">{t('boxo_subtitle')}</p>
            </div>
            <div className="flex items-end gap-3">
              <Link
                href="/user/boxo"
                className="flex h-11 min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-white font-black text-[11px] uppercase tracking-[0.2em] text-brand no-underline transition-transform active:scale-[0.98]"
              >
                <ArrowUpRight size={16} aria-hidden /> {t('boxo_explore_all')}
              </Link>
            </div>
          </div>
        </section>

        {/* Categorized mini apps */}
        <div className="space-y-5">
          {CATEGORIES.map((cat) => (
            <section key={cat.key} className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                {language === 'fr' ? t(cat.labelKey + '_fr') : t(cat.labelKey)}
              </h3>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {cat.apps.map((app) => (
                  <Link
                    key={app.key}
                    href={app.href}
                    prefetch={false}
                    className="ey-card overflow-hidden rounded-[1.25rem] border border-border/60 bg-card shadow-sm group hover:shadow-md transition-shadow"
                  >
                    <span className="relative block aspect-[4/3] overflow-hidden bg-gradient-to-br from-white/5 via-transparent to-white/2">
                      <app.Icon className="absolute inset-0 flex items-center justify-center size-4 text-white/60 group-hover:text-brand/90 transition-colors" aria-hidden />
                    </span>
                    <span className="block p-3">
                      <span className="block truncate text-sm font-bold text-foreground">
                        {language === 'fr' ? t(app.labelKey + '_fr') : t(app.labelKey)}
                      </span>
                      <span className="mt-0.5 line-clamp-1 block text-xs text-muted-foreground">
                        {language === 'fr' ? t(app.descKey + '_fr') : t(app.descKey)}
                      </span>
                    </span>
                    <div className="absolute inset-0 flex items-end px-3 pb-3">
                      <span className="inline-flex items-center gap-1 rounded-lg bg-black/60 px-2 py-1 text-[10px] font-bold text-white opacity-0 group-hover:opacity-100 transition-opacity">
                        {t('boxo_open_miniapp')} <ArrowUpRight size={10} aria-hidden />
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </DashboardShell>
  );
}
