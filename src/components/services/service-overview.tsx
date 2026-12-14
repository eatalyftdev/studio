import Image from 'next/image';
import type { ComponentType } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, ChevronRight, ShieldCheck } from 'lucide-react';
import SiteNav from '@/components/marketing/site-nav';
import SiteFooter from '@/components/marketing/site-footer';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export type ServiceFeature = { title: string; description: string; icon: ComponentType<{ className?: string; size?: number }> };
export type ServiceStep = { number: string; title: string; description: string };

export type ServiceOverviewProps = {
  eyebrow: string;
  title: string;
  accentTitle: string;
  description: string;
  /** Optional hero photo. Omit and the hero renders a brand gradient instead. */
  heroImage?: string;
  heroAlt: string;
  accentClass: string;
  heroOverlayClass: string;
  primaryLabel: string;
  primaryHref: string;
  secondaryLabel?: string;
  secondaryHref?: string;
  features: ServiceFeature[];
  steps: ServiceStep[];
  partnerLabel: string;
  partnerText: string;
  partnerHref: string;
  partnerCta: string;
};

export function ServiceOverview({
  eyebrow, title, accentTitle, description, heroImage, heroAlt, accentClass, heroOverlayClass,
  primaryLabel, primaryHref, secondaryLabel, secondaryHref, features, steps, partnerLabel, partnerText, partnerHref, partnerCta,
}: ServiceOverviewProps) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteNav />
      <main>
        <section className="relative isolate overflow-hidden bg-foreground px-4 pb-20 pt-28 text-background md:px-8 md:pb-28 md:pt-36">
          {heroImage && (
            <Image src={heroImage} alt={heroAlt} fill priority className="absolute inset-0 -z-20 object-cover opacity-25" sizes="100vw" />
          )}
          <div className={`absolute inset-0 -z-10 bg-gradient-to-r ${heroOverlayClass}`} />
          <div className="absolute -bottom-32 right-0 -z-10 size-96 rounded-full bg-primary/20 blur-3xl" />
          <div className="mx-auto grid max-w-7xl items-end gap-12 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="max-w-3xl">
              <Badge className="border-background/15 bg-background/10 px-4 py-2 text-[10px] font-black uppercase tracking-[0.28em] text-background">{eyebrow}</Badge>
              <h1 className="mt-7 text-5xl font-black uppercase leading-[0.88] tracking-[-0.07em] md:text-8xl">{title}<br /><span className={accentClass}>{accentTitle}</span></h1>
              <p className="mt-7 max-w-2xl text-base font-medium leading-relaxed text-background/70 md:text-xl">{description}</p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                <Button asChild size="lg" className="h-14 rounded-2xl bg-primary px-7 font-black uppercase tracking-widest text-white hover:bg-primary/90"><Link href={primaryHref} prefetch={false}>{primaryLabel}<ArrowRight className="ml-2 size-4" /></Link></Button>
                {secondaryLabel && secondaryHref && <Button asChild size="lg" variant="outline" className="h-14 rounded-2xl border-background/20 bg-transparent px-7 font-black uppercase tracking-widest text-background hover:bg-background/10"><Link href={secondaryHref}>{secondaryLabel}</Link></Button>}
              </div>
            </div>
            <div className="rounded-[2rem] border border-background/10 bg-background/10 p-6 backdrop-blur md:p-8">
              <div className="flex items-center justify-between"><span className="text-[10px] font-black uppercase tracking-[0.24em] text-background/55">EataLyft service flow</span><ShieldCheck className="size-5 text-primary" /></div>
              <p className="mt-8 text-2xl font-black uppercase tracking-tight">Request with clarity.</p>
              <p className="mt-3 text-sm leading-relaxed text-background/60">See the service scope, confirm the details, choose an available payment method, and receive a clear status update.</p>
              <div className="mt-7 flex flex-wrap gap-2 text-[9px] font-black uppercase tracking-widest text-background/70"><span className="rounded-full bg-background/10 px-3 py-2">Verified partners</span><span className="rounded-full bg-background/10 px-3 py-2">XAF payments</span><span className="rounded-full bg-background/10 px-3 py-2">Clear status</span></div>
            </div>
          </div>
        </section>

        <section className="px-4 py-20 md:px-8 md:py-28"><div className="mx-auto max-w-7xl"><div className="max-w-2xl"><p className="text-xs font-black uppercase tracking-[0.28em] text-primary">Why this service</p><h2 className="mt-3 text-4xl font-black uppercase leading-none tracking-[-0.06em] md:text-6xl">Designed around trust and flexibility.</h2></div><div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-4">{features.map(({ icon: Icon, title: featureTitle, description: featureDescription }) => <article key={featureTitle} className="rounded-3xl border border-border/60 bg-card p-6 shadow-sm"><div className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Icon className="size-6" /></div><h3 className="mt-7 text-lg font-black uppercase tracking-tight">{featureTitle}</h3><p className="mt-3 text-sm leading-relaxed text-muted-foreground">{featureDescription}</p></article>)}</div></div></section>

        <section className="bg-secondary/50 px-4 py-20 md:px-8 md:py-28"><div className="mx-auto max-w-7xl"><div className="max-w-2xl"><p className="text-xs font-black uppercase tracking-[0.28em] text-primary">Simple journey</p><h2 className="mt-3 text-4xl font-black uppercase leading-none tracking-[-0.06em] md:text-6xl">From request to confirmation.</h2></div><div className="mt-12 grid gap-4 md:grid-cols-3">{steps.map(step => <div key={step.number} className="rounded-3xl border border-border/60 bg-background p-6"><span className="text-4xl font-black tracking-[-0.08em] text-primary/60">{step.number}</span><h3 className="mt-8 text-lg font-black uppercase tracking-tight">{step.title}</h3><p className="mt-3 text-sm leading-relaxed text-muted-foreground">{step.description}</p></div>)}</div></div></section>

        <section className="px-4 py-20 md:px-8 md:py-28"><div className="mx-auto grid max-w-7xl gap-10 rounded-[2rem] bg-foreground p-7 text-background md:p-12 lg:grid-cols-[1fr_0.7fr] lg:items-center"><div><p className="text-xs font-black uppercase tracking-[0.28em] text-primary">{partnerLabel}</p><h2 className="mt-3 text-4xl font-black uppercase leading-none tracking-[-0.06em] md:text-6xl">Build the network with us.</h2><p className="mt-5 max-w-2xl text-base leading-relaxed text-background/65 md:text-lg">{partnerText}</p></div><Button asChild size="lg" variant="outline" className="h-14 rounded-2xl border-background/20 bg-transparent px-7 font-black uppercase tracking-widest text-background hover:bg-background/10"><Link href={partnerHref}>{partnerCta}<ChevronRight className="ml-2 size-4" /></Link></Button></div></section>

        <section className="border-t border-border/60 px-4 py-14 md:px-8"><div className="mx-auto flex max-w-7xl flex-col gap-4 text-sm text-muted-foreground md:flex-row md:items-center md:justify-between"><span className="inline-flex items-center gap-2 font-semibold"><CheckCircle2 className="size-4 text-emerald-600" />Active focused-core service</span><Link href="/services" className="inline-flex items-center gap-2 font-black uppercase tracking-widest text-primary">All services <ArrowRight className="size-4" /></Link></div></section>
      </main>
      <SiteFooter />
    </div>
  );
}
