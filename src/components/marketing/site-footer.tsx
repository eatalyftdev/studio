'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  Lock,
  ShieldCheck,
  Mail,
  MapPin,
  Phone,
} from 'lucide-react';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { BrandMark } from '@/components/marketing/brand-mark';
import {
  APP_STORE_IOS,
  COMPANY_ADDRESS,
  PLAY_STORE_ANDROID,
  SUPPORT_EMAIL,
  SUPPORT_PHONE,
} from '@/lib/app-links';

// Width/height hints mirror each file's intrinsic size so the reserved box has
// the right aspect ratio. They are laid out at a uniform height rather than a
// uniform box: the wordmarks (Visa 151×48, MeSomb 200×60) are naturally wide and
// letterboxing them into a square next to the 48×48 MTN mark makes them unreadable.
const PAYMENT_LOGOS = [
  { src: '/logos/mtn.png', alt: 'MTN Mobile Money', w: 110, h: 36 },
  { src: '/logos/orangemoney.png', alt: 'Orange Money', w: 110, h: 36 },
  { src: '/logos/mastercard.png', alt: 'Mastercard', w: 110, h: 36 },
  { src: '/logos/visacard.png', alt: 'Visa Card', w: 110, h: 36 },
  { src: '/logos/smobilpay.svg', alt: 'Maviance Smobilpay', w: 150, h: 36 },
  { src: '/logos/bitcoin.svg', alt: 'Bitcoin', w: 130, h: 36 },
] as const;

const linkColumns = [
  {
    title: 'footer_company',
    links: [
      { href: '/about', label: 'footer_about' },
      { href: '/#how', label: 'footer_how_it_works' },
      { href: '/contact', label: 'footer_careers' },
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
      { href: '/services/bus-service', label: 'mm_buses' },
      { href: '/realty', label: 'mm_homes' },
      { href: '/services/games-service', label: 'mm_games' },
      { href: 'https://zeego.cm', label: 'mm_delivery' },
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

/* ── Store badges ─────────────────────────────────────────────────────────── */

/**
 * Official-style store badges. Plain text links get skipped over; a badge reads
 * as "this is a real app you can install".
 */
function StoreBadge({
  href,
  label,
  children,
}: {
  href: string;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      className="inline-flex h-12 items-center gap-2.5 rounded-2xl border border-border/70 bg-black px-4 text-white transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
    >
      {children}
    </Link>
  );
}

function AppleGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="size-6 shrink-0" fill="currentColor" aria-hidden="true">
      <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.53 4.09ZM12.03 7.25c-.15-2.23 1.66-4.25 3.74-4.25.29 2.58-2.34 4.32-3.74 4.25Z" />
    </svg>
  );
}

function GooglePlayGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="size-6 shrink-0" aria-hidden="true">
      <path d="M3.6 1.8 13.4 12 3.6 22.2A1.8 1.8 0 0 1 3 20.8V3.2c0-.55.22-1.05.6-1.4Z" fill="#34a853" />
      <path d="M17.5 8.1 13.4 12 3.6 1.8a1.8 1.8 0 0 1 1.53-.01l12.37 6.31Z" fill="#4285f4" />
      <path d="M21.4 10.9c.73.38.73 1.88 0 2.26l-3.9 1.96-4.1-4.11 4.1-4.11 3.9 1.99Z" fill="#fbbc04" />
      <path d="M5.13 22.21a1.8 1.8 0 0 1-1.53-.01L17.5 15.9l3.9 1.96L5.13 22.21Z" fill="#ea4335" />
    </svg>
  );
}

function StoreBadges() {
  const { t } = useTranslation();
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      <StoreBadge href={APP_STORE_IOS} label={t('ft_app_ios')}>
        <AppleGlyph />
        <span className="text-left leading-tight">
          <span className="block text-[9px] font-medium uppercase tracking-wider text-white/70">
            Download on the
          </span>
          <span className="block text-sm font-bold">App Store</span>
        </span>
      </StoreBadge>
      <StoreBadge href={PLAY_STORE_ANDROID} label={t('ft_app_android')}>
        <GooglePlayGlyph />
        <span className="text-left leading-tight">
          <span className="block text-[9px] font-medium uppercase tracking-wider text-white/70">
            Get it on
          </span>
          <span className="block text-sm font-bold">Google Play</span>
        </span>
      </StoreBadge>
    </div>
  );
}

/* ── Trust marks ──────────────────────────────────────────────────────────── */

function PaymentLogos() {
  const { t } = useTranslation();
  return (
    <div className="mt-8">
      <p className="text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">
        {t('ft_payments_title')}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {PAYMENT_LOGOS.map(({ src, alt, w, h }) => (
          <img
            key={src}
            src={src}
            alt={alt}
            width={w}
            height={h}
            loading="lazy"
            decoding="async"
            className="h-7 w-auto rounded-md border border-border/60 bg-background px-2"
          />
        ))}
      </div>
      <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
        <Lock className="size-3.5 text-brand" aria-hidden="true" />
        {t('footer_payments_note')}
      </p>
    </div>
  );
}

/* ── Newsletter ───────────────────────────────────────────────────────────── */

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
      <label
        htmlFor="footer-newsletter-email"
        className="block text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground"
      >
        {t('ft_newsletter_label')}
      </label>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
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
          className="h-12 shrink-0 rounded-2xl bg-brand-gradient px-6 text-sm font-bold text-white shadow-card"
        >
          {t('ft_newsletter_cta')}
          <ArrowRight className="ml-2 size-4" aria-hidden="true" />
        </Button>
      </div>
      <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
        <ShieldCheck className="size-3.5 shrink-0 text-brand" aria-hidden="true" />
        {t('ft_newsletter_privacy')}{' '}
        <Link href="/privacy" className="font-semibold text-foreground underline hover:text-brand">
          {t('footer_privacy')}
        </Link>
      </p>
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

/* ── Contact ──────────────────────────────────────────────────────────────── */

function FooterContact() {
  const { t } = useTranslation();
  return (
    <div className="mt-8">
      <p className="text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">
        {t('ft_contact_title')}
      </p>
      <ul className="mt-3 space-y-2.5">
        <li className="flex items-start gap-2.5 text-sm text-muted-foreground">
          <MapPin className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
          {t('ft_address')}
        </li>
        <li>
          <a
            href={`tel:${SUPPORT_PHONE}`}
            className="inline-flex items-center gap-2.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <Phone className="size-4 shrink-0 text-brand" aria-hidden="true" />
            {t('ft_phone')}
          </a>
        </li>
        <li>
          <a
            href={`mailto:${SUPPORT_EMAIL}`}
            className="inline-flex items-center gap-2.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <Mail className="size-4 shrink-0 text-brand" aria-hidden="true" />
            {t('ft_email')}
          </a>
        </li>
      </ul>
    </div>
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
              <StoreBadges />
            </div>

            <FooterContact />
            <PaymentLogos />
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
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            {t('made_in')}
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
            className="h-11 text-xs font-semibold text-muted-foreground hover:text-foreground"
          >
            {t('prompt_cookie_settings')}
          </button>
        </div>
      </div>
    </footer>
  );
}

export default SiteFooter;