import Link from 'next/link';
import SiteNav from '@/components/marketing/site-nav';
import SiteFooter from '@/components/marketing/site-footer';
import { buildMetadata } from '@/lib/seo-config';
import { Building2, Bus, CreditCard, Globe, ShieldCheck, Sparkles, Users } from 'lucide-react';

export const metadata = buildMetadata('about');

export default function AboutPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <SiteNav />
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-16 px-4 py-12 sm:px-6 md:py-20">
        {/* Hero */}
        <section className="space-y-5">
          <span className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3.5 py-1 text-xs font-extrabold uppercase tracking-[0.2em] text-primary">
            <Sparkles className="size-3.5" /> About EataLyft Technologies
          </span>
          <h1 className="max-w-3xl text-3xl font-black tracking-tight sm:text-5xl">
            Building Cameroon&apos;s Connected Super-App for Travel, Stays, Home Care & Digital Payments.
          </h1>
          <p className="max-w-3xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            Founded in Bamenda and engineered for communities across all 10 regions of Cameroon, EataLyft unifies intercity bus reservations, verified hotel stays, real estate listings, trusted handyman and nanny care, Boxo mini-apps, and EatPay XAF digital wallet infrastructure into one dependable platform.
          </p>
        </section>

        {/* Core Pillars */}
        <section className="grid gap-6 md:grid-cols-3">
          {[
            {
              icon: Bus,
              title: 'Intercity Travel & Stays',
              text: 'Real-time seat selection with leading Cameroonian bus agencies, digital QR boarding manifests, and verified hotel and apartment bookings.',
            },
            {
              icon: CreditCard,
              title: 'EatPay XAF Infrastructure',
              text: 'Instant wallet top-ups, peer-to-peer transfers, public bill payments (ENEO, DSTV, CamWater), and Maviance Smobilpay gateway settlement.',
            },
            {
              icon: Users,
              title: 'Home Services & Creators',
              text: 'Background-checked handymen, nannies, realtors, and creator referral programs empowering local entrepreneurs across Cameroon.',
            },
          ].map(({ icon: Icon, title, text }) => (
            <article key={title} className="rounded-3xl border border-border bg-card p-7 shadow-sm">
              <div className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Icon className="size-6" />
              </div>
              <h2 className="text-xl font-extrabold">{title}</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{text}</p>
            </article>
          ))}
        </section>

        {/* Key Operational Facts */}
        <section className="grid gap-4 rounded-3xl border border-border bg-muted/40 p-6 sm:grid-cols-2 lg:grid-cols-4 sm:p-8">
          {[
            { label: 'Headquarters', value: 'Bamenda & Douala, CM' },
            { label: 'Settlement Currency', value: 'Central African CFA (XAF)' },
            { label: 'Payment Rails', value: 'MTN MoMo, Orange, Smobilpay' },
            { label: 'Security & Audit', value: '256-bit TLS & Ledger Audit' },
          ].map((stat) => (
            <div key={stat.label} className="rounded-2xl border border-border/60 bg-background p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{stat.label}</p>
              <p className="mt-1 text-base font-black text-foreground">{stat.value}</p>
            </div>
          ))}
        </section>

        {/* CTA Banner */}
        <section className="rounded-3xl bg-brand-gradient p-8 text-white shadow-glow-brand md:p-12">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
            <div className="space-y-2">
              <h2 className="text-2xl font-black sm:text-3xl">Partner or Connect with EataLyft</h2>
              <p className="max-w-2xl text-sm text-white/85 sm:text-base">
                Whether you operate a bus fleet, hotel, property portfolio, or service business, our team is ready to onboard you.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/contact"
                className="inline-flex h-12 items-center justify-center rounded-full bg-white px-6 text-sm font-extrabold text-slate-950 shadow-md transition-transform hover:-translate-y-0.5"
              >
                Contact Our Team
              </Link>
              <Link
                href="/services"
                className="inline-flex h-12 items-center justify-center rounded-full border border-white/30 bg-white/10 px-6 text-sm font-extrabold text-white"
              >
                Explore Services
              </Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}