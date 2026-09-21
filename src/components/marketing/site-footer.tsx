'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  Lock,
  ShieldCheck,
  Smartphone,
  Download,
  MapPin,
} from 'lucide-react';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { BrandMark } from '@/components/marketing/brand-mark';

const linkColumns = [
  {
    title: 'footer_company',
    links: [
      { href: '/about', label: 'footer_about' },
      { href: '/#how', label: 'footer_how_it_works' },
      { href: '/about', label: 'footer_careers' },
      { href: '/blog', label: 'footer_blog' },
    ],
  },
  {
    title: 'footer_services',
    links: [
      { href: '/payments', label: 'mm_send' },
      { href: '/gift-cards', label: 'mm_giftcards' },
      { href: '/esim', label: 'mm_esim' },
      { href: '/travel', label: 'mm_flights' },
      { href: '/bus', label: 'mm_buses' },
      { href: '/realty', label: 'mm_homes' },
      { href: '/games', label: 'mm_games' },
      { href: '/parcel', label: 'mm_delivery' },
    ],
  },
  {
    title: 'footer_support',
    links: [
      { href: '/faq', label: 'footer_help' },
      { href: '/track', label: 'footer_track' },
      { href: '/contact', label: 'footer_contact' },
    ],
  },
  {
    title: 'footer_legal',
    links: [
      { href: '/privacy', label: 'footer_privacy' },
      { href: '/terms', label: 'footer_terms' },
      { href: '/cookie-policy', label: 'footer_cookie' },
    ],
  },
];

function NewsletterForm() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'success' | 'invalid'>('idle');

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
    setStatus(valid ? 'success' : 'invalid');
  };

  return (
    <form onSubmit={onSubmit} noValidate className="w-full">
      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="sr-only" htmlFor="footer-newsletter-email">
          {t('ft_newsletter_placeholder')}
        </label>
        <input
          id="footer-newsletter-email"
          type="email"
          required
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (status !== 'idle') setStatus('idle');
          }}
          placeholder={t('ft_newsletter_placeholder')}
          aria-invalid={status === 'invalid'}
          className={cn(
            'h-12 w-full rounded-2xl border bg-background px-4 text-sm text-foreground shadow-sm transition-colors',
            'placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
            status === 'invalid' ? 'border-error ring-1 ring-error' : 'border-border',
          )}
        />
        <Button
          type="submit"
          className="h-12 shrink-0 rounded-2xl px-6 text-sm font-semibold shadow-card"
        >
          {t('ft_newsletter_cta')}
          <ArrowRight className="ml-2 size-4" aria-hidden="true" />
        </Button>
      </div>
      <AnimatePresence mode="wait" initial={false}>
        {status === 'success' && (
          <motion.p
            key="success"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-success"
          >
            <CheckCircle2 className="size-4" aria-hidden="true" />
            {t('ft_newsletter_success')}
          </motion.p>
        )}
        {status === 'invalid' && (
          <motion.p
            key="invalid"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="mt-3 text-sm font-medium text-error"
          >
            {t('ft_newsletter_invalid')}
          </motion.p>
        )}
      </AnimatePresence>
    </form>
  );
}

export function SiteFooter() {
  const { t } = useTranslation();
  const prefersReducedMotion = useReducedMotion();
  const year = new Date().getFullYear();

  const fadeUp = {
    initial: prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 16 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, margin: '-60px' },
    transition: { duration: prefersReducedMotion ? 0 : 0.3, ease: 'easeOut' as const },
  };

  return (
    <footer className="relative mt-20 overflow-hidden border-t border-border/70 bg-surface">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_0%,hsl(var(--brand)/0.08),transparent_70%)]"
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          {...fadeUp}
          className="grid items-center gap-8 border-b border-border/70 py-12 lg:grid-cols-2"
        >
          <div>
            <h2 className="max-w-[20ch] text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {t('ft_newsletter_title')}
            </h2>
            <p className="mt-2 max-w-[46ch] text-sm leading-relaxed text-muted-foreground">
              {t('ft_newsletter_desc')}
            </p>
          </div>
          <div className="lg:justify-self-end lg:w-full lg:max-w-md">
            <NewsletterForm />
          </div>
        </motion.div>

        <div className="grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-12">
          <motion.div {...fadeUp} className="sm:col-span-2 lg:col-span-5">
            <BrandMark />
            <p className="mt-5 max-w-[42ch] text-sm leading-relaxed text-muted-foreground">
              {t('footer_tagline')}
            </p>
            <p className="mt-5 inline-flex items-center gap-2 rounded-full border border-border/70 bg-muted/40 px-3.5 py-2 text-xs font-semibold text-muted-foreground">
              <MapPin className="size-3.5 text-brand" aria-hidden="true" />
              {t('made_in')}
            </p>

            <div className="mt-8">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">
                {t('ft_getapp')}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  asChild
                  className="h-11 rounded-2xl border-border/70 bg-background/60 px-4 text-xs font-semibold"
                >
                  <Link href="/app-entry">
                    <Smartphone className="mr-2 size-4 text-brand" aria-hidden="true" />
                    EataLyft for iOS
                  </Link>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  asChild
                  className="h-11 rounded-2xl border-border/70 bg-background/60 px-4 text-xs font-semibold"
                >
                  <Link href="/app-entry">
                    <Download className="mr-2 size-4 text-brand" aria-hidden="true" />
                    EataLyft for Android
                  </Link>
                </Button>
              </div>
            </div>
          </motion.div>

          {linkColumns.map((col) => (
            <motion.nav
              key={col.title}
              {...fadeUp}
              aria-label={t(col.title)}
              className="lg:col-span-2"
            >
              <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">
                {t(col.title)}
              </h3>
              <ul className="mt-4 space-y-2.5">
                {col.links.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="text-sm text-muted-foreground transition-colors duration-200 hover:text-foreground focus-visible:outline-none focus-visible:text-foreground"
                    >
                      {t(link.label)}
                    </Link>
                  </li>
                ))}
              </ul>
            </motion.nav>
          ))}
        </div>

        <div className="flex flex-col items-center justify-between gap-4 border-t border-border/70 py-8 md:flex-row">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
            <Lock className="size-3.5 text-brand" aria-hidden="true" />
            {t('footer_payments_note')}
          </p>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <ShieldCheck className="size-3.5 text-brand" aria-hidden="true" />
            {t('footer_copyright').replace(/{{\s*year\s*}}/, String(year))}
          </p>
          <button
            type="button"
            onClick={() => {
              import('@/lib/consent').then((m) => m.openCookieSettings()).catch(() => {});
            }}
            className="h-11 text-xs font-semibold text-muted-foreground underline hover:text-foreground"
          >
            {t('prompt_cookie_settings')}
          </button>
        </div>
      </div>
    </footer>
  );
}

export default SiteFooter;