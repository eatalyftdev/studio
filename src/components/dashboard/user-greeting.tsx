'use client';

/**
 * Dashboard greeting header on the skyline backdrop (pack art, light/dark).
 * First name from the profile; verification chip from the REAL KYC mirror
 * status — never an invented tier.
 */
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export function UserGreeting({ firstName, kycStatus }: { firstName: string; kycStatus?: string }) {
  const { t, language } = useTranslation();
  const hour = new Date().getHours();
  const part = hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
  const greeting =
    language === 'fr'
      ? part === 'morning' ? 'Bonjour' : part === 'afternoon' ? 'Bon après-midi' : 'Bonsoir'
      : part === 'morning' ? 'Good morning' : part === 'afternoon' ? 'Good afternoon' : 'Good evening';

  const verified = kycStatus === 'approved';
  const inReview = kycStatus === 'pending' || kycStatus === 'in_review';

  return (
    <section aria-label={t('dashboard_greeting')} className="relative overflow-hidden rounded-[1.75rem] border border-border/60">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/dashboard-assets/header/skyline-light.svg" alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover dark:hidden" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/dashboard-assets/header/skyline-dark.svg" alt="" aria-hidden className="absolute inset-0 hidden h-full w-full object-cover dark:block" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-black/10 to-transparent dark:from-black/60" aria-hidden />
      <div className="relative flex items-center justify-between gap-3 p-5 sm:p-6">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-white/70">{greeting}</p>
          <h2 className="mt-1 truncate text-xl font-black tracking-tight text-white sm:text-2xl">{firstName}</h2>
        </div>
        <span
          className={cn(
            'shrink-0 rounded-full px-3 py-1.5 text-[10px] font-black uppercase tracking-widest backdrop-blur-md',
            verified && 'bg-emerald-500/90 text-white',
            inReview && 'bg-amber-500/90 text-white',
            !verified && !inReview && 'bg-white/20 text-white',
          )}
        >
          {verified ? t('kyc_verified') : inReview ? t('kyc_in_review') : t('kyc_not_verified')}
        </span>
      </div>
    </section>
  );
}
