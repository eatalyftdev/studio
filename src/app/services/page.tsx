/**
 * @fileOverview EataLyft — public services hub.
 *
 * Open to everyone and SEO-indexed. The card set is driven entirely by
 * `src/lib/services-config.ts`, so an inactive service disappears from here
 * the moment it is switched off — there is no second list to keep in sync.
 */
import Link from 'next/link';
import {
  Baby,
  BedDouble,
  Bus,
  Gift,
  Gamepad2,
  Package,
  Send,
  ShieldCheck,
  Smartphone,
  Store,
  Utensils,
  Wallet,
  Wrench,
  ArrowRight,
} from 'lucide-react';
import type { ComponentType } from 'react';
import Header from '@/components/header';
import Footer from '@/components/footer';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { ACTIVE_SERVICES, type ServiceConfig } from '@/lib/services-config';

const ICONS: Record<string, ComponentType<{ className?: string }>> = {
  Bus,
  Package,
  Utensils,
  Wrench,
  Baby,
  Hotel: BedDouble,
  Wallet,
  Gamepad2,
  Store,
  Send,
  Smartphone,
  Gift,
};

export default function ServicesHubPage() {
  return (
    <div className="flex min-h-screen flex-col bg-background font-display text-foreground">
      <Header />

      <main className="flex-1">
        <section className="border-b border-border/60 px-4 pb-16 pt-28 md:px-8 md:pb-20 md:pt-36">
          <div className="mx-auto max-w-7xl">
            <Badge className="border-primary/20 bg-primary/10 px-4 py-2 text-[10px] font-black uppercase tracking-[0.28em] text-primary">
              The EataLyft network
            </Badge>
            <h1 className="mt-6 text-5xl font-black uppercase leading-[0.88] tracking-[-0.07em] md:text-8xl">
              Every service.
              <br />
              <span className="text-primary">One network.</span>
            </h1>
            <p className="mt-6 max-w-2xl text-base font-medium leading-relaxed text-muted-foreground md:text-xl">
              Travel, food, delivery, home support, gifts and secure XAF payments — explore each service, see exactly how it works, then open the app when you are ready.
            </p>
          </div>
        </section>

        <section className="px-4 py-16 md:px-8 md:py-24">
          <div className="mx-auto max-w-7xl">
            {ACTIVE_SERVICES.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">
                Services are being updated. Please check back soon.
              </p>
            ) : (
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {ACTIVE_SERVICES.map((service) => (
                  <ServiceCard key={service.slug} service={service} />
                ))}
              </div>
            )}
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}

function ServiceCard({ service }: { service: ServiceConfig }) {
  const Icon = ICONS[service.icon] ?? Bus;
  const marketingHref = `/services/${service.marketingSlug}`;

  return (
    <Link
      href={marketingHref}
      className="group flex flex-col items-start gap-6 rounded-[2.5rem] border border-border/50 bg-card p-8 shadow-sm transition-all duration-500 hover:border-primary/30 hover:bg-secondary/50 active:scale-[0.98]"
    >
      <div className="flex size-16 shrink-0 items-center justify-center rounded-[1.5rem] bg-primary/10 text-primary shadow-xl transition-all duration-500 group-hover:scale-110">
        <Icon className="size-8" />
      </div>
      <div className="space-y-2">
        <h2 className="text-xl font-black uppercase tracking-tighter leading-none text-foreground">
          {service.name}
        </h2>
        <p className="text-xs font-medium leading-relaxed text-muted-foreground transition-colors group-hover:text-foreground">
          {service.shortDescription}
        </p>
        {service.pricing && (
          <p className="text-xs font-black text-primary">
            From {service.pricing.startingFrom.toLocaleString()} {service.pricing.currency} {service.pricing.unit}
          </p>
        )}
      </div>
      <span className="mt-2 inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-primary">
        How it works
        <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-1" />
      </span>
    </Link>
  );
}