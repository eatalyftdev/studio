import SiteNav from '@/components/marketing/site-nav';
import SiteFooter from '@/components/marketing/site-footer';
import { Badge } from '@/components/ui/badge';
import { ACTIVE_SERVICES } from '@/lib/services-config';
import { AnimatedServicesGrid } from '@/components/services/AnimatedServicesGrid';
import { BoxoServicesSection } from '@/components/boxo/BoxoServicesSection';

export default function ServicesHubPage() {
  return (
    <div className="flex min-h-screen flex-col bg-background font-display text-foreground">
      <SiteNav />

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
              Travel, digital services, home support, gifts and secure XAF payments — explore each service, see exactly how it works, then open the app when you are ready.
            </p>
          </div>
        </section>

        <section className="overflow-x-clip px-4 py-16 md:px-8 md:py-24">
          <div className="mx-auto max-w-7xl">
            <AnimatedServicesGrid services={ACTIVE_SERVICES} />
          </div>
        </section>

        <BoxoServicesSection />
      </main>

      <SiteFooter />
    </div>
  );
}