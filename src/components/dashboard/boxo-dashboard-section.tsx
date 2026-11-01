'use client';

/**
 * Boxo dashboard section — prominent first-class mini apps entry point.
 * Categories are derived from the actual Boxo host-app configuration
 * (esim, giftcards, games, billpay, hotels). Each card links to the
 * corresponding Boxo mini app via /user/boxo/:category.
 */
import Link from 'next/link';
import { useTranslation } from '@/lib/i18n';
import { Plus, Globe, Gift, Gamepad2, Building2, CreditCard } from 'lucide-react';
import { cn } from '@/lib/utils';

type BoxoCategory = {
  key: 'esim' | 'giftcards' | 'games' | 'billpay' | 'hotels';
  labelKey: string;
  descKey: string;
  href: string;
  Icon: React.ComponentType<{ className?: string }>;
  gradient: string;
};

const CATEGORIES: BoxoCategory[] = [
  {
    key: 'esim',
    labelKey: 'boxo_esim',
    descKey: 'boxo_esim_desc',
    href: '/user/boxo/esim',
    Icon: Globe,
    gradient: 'from-blue-500 via-purple-600 to-indigo-900',
  },
  {
    key: 'giftcards',
    labelKey: 'boxo_giftcards',
    descKey: 'boxo_giftcards_desc',
    href: '/user/boxo/giftcards',
    Icon: Gift,
    gradient: 'from-rose-500 via-fuchsia-600 to-violet-900',
  },
  {
    key: 'games',
    labelKey: 'boxo_games',
    descKey: 'boxo_games_desc',
    href: '/user/boxo/games',
    Icon: Gamepad2,
    gradient: 'from-emerald-400 via-teal-600 to-cyan-900',
  },
  {
    key: 'billpay',
    labelKey: 'boxo_bills',
    descKey: 'boxo_bills_desc',
    href: '/user/boxo/billpay',
    Icon: CreditCard,
    gradient: 'from-amber-400 via-orange-600 to-red-900',
  },
  {
    key: 'hotels',
    labelKey: 'boxo_hotels',
    descKey: 'boxo_hotels_desc',
    href: '/user/boxo/hotels',
    Icon: Building2,
    gradient: 'from-indigo-400 via-blue-600 to-slate-900',
  },
];

export function BoxoDashboardSection() {
  const { t, language } = useTranslation();
  return (
    <section aria-label={t('boxo_title')} className="space-y-4">
      <div className="flex items-center justify-between px-1">
        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          {t('boxo_title')}
        </h3>
        <Link
          href="/user/boxo"
          prefetch={false}
          className="text-xs font-bold text-brand no-underline flex items-center gap-1"
        >
          {t('boxo_view_all')} <Plus size={14} aria-hidden />
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {CATEGORIES.map((cat) => (
          <Link
            key={cat.key}
            href={cat.href}
            prefetch={false}
            className="ey-card overflow-hidden rounded-[1.25rem] border border-border/60 bg-card shadow-sm group"
          >
            <span className="relative block aspect-[4/3] overflow-hidden bg-gradient-to-br from-white/5 via-transparent to-white/2">
              <cat.Icon className="absolute inset-0 flex items-center justify-center size-4 text-white/60 group-hover:text-brand/90 transition-colors" aria-hidden />
            </span>
            <span className="block p-3">
              <span className="block truncate text-sm font-bold text-foreground">
                {language === 'fr' ? t(cat.labelKey + '_fr') : t(cat.labelKey)}
              </span>
              <span className="mt-0.5 line-clamp-1 block text-xs text-muted-foreground">
                {language === 'fr' ? t(cat.descKey + '_fr') : t(cat.descKey)}
              </span>
              <span className="mt-2 flex items-center justify-between opacity-0 group-hover:opacity-100 transition-opacity">
                <span className="text-[11px] font-bold text-muted-foreground">{t('boxo_open')}</span>
                <span className="font-black text-brand" aria-hidden>→</span>
              </span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
