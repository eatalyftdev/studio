/**
 * @fileOverview EataLyft — public service marketing page (ONE per ACTIVE service).
 *
 * `/services/{slug}-service` is generated from the service registry
 * (`src/lib/services-config.ts`) and `src/lib/service-content.ts`. Adding a
 * service to that config is all it takes to get a page, metadata and a sitemap
 * entry — no new route folder.
 *
 * Old, non-`-service` URLs of an ACTIVE service 308 to the canonical one.
 * A known but inactive service renders a noindex "coming soon" page instead of
 * a 404 (search engines do not index a dead end they can keep re-visiting).
 */
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { ServiceOverview } from '@/components/services/service-overview';
import {
  SERVICES,
  getServiceByMarketingSlug,
  getServiceBySlug,
  type ServiceConfig,
} from '@/lib/services-config';
import { SERVICE_CONTENT } from '@/lib/service-content';

const APEX = 'https://eatalyft.cm';

// Statically generated per slug below; unknown slugs 404 at the router without
// invoking the page at all — this is what guarantees HTTP 404 instead of a 200
// soft-404 (notFound() thrown after streaming starts can no longer change a
// committed 200 status). No force-dynamic: the registry is build-time source
// code, so content freshness tracks deploys; ISR revalidates every 5 minutes.
export const dynamicParams = false;
export const revalidate = 300;

export function generateStaticParams() {
  // Every slug that may render: active services AND known-inactive ones (which
  // get the noindex "coming soon" UI, not a 404).
  return SERVICES.filter((s) => s.marketingSlug).map((s) => ({ slug: s.marketingSlug }));
}

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const service = getServiceByMarketingSlug(slug);
  // A missing entity must 404 from generateMetadata, not just from the page.
  // Next streams metadata ahead of the page body, so by the time the page's
  // notFound() throws the 200 is already committed and the browser receives a
  // soft-404. Keep the legacy-redirect check first: an old URL moved, it is not
  // a missing page.
  if (!service) {
    const legacy = getServiceBySlug(slug);
    if (legacy) permanentRedirect(`/services/${legacy.marketingSlug}`);
    notFound();
  }
  if (!service.isActive || service.status !== 'active') {
    return { title: `${service.name} — coming soon`, robots: { index: false, follow: false } };
  }

  const title = service.seo?.title ?? `${service.name} | EataLyft`;
  const description = service.seo?.description ?? service.shortDescription;

  return {
    title: { absolute: title },
    description,
    keywords: service.seo?.keywords,
    alternates: { canonical: `${APEX}/services/${service.marketingSlug}` },
    openGraph: {
      title,
      description,
      url: `${APEX}/services/${service.marketingSlug}`,
      type: 'website',
      siteName: 'EataLyft',
    },
    twitter: { card: 'summary_large_image', title, description },
    other: {
      // `Service` schema schema.org. anchored to the canonical URL.
      // eslint-disable-next-line
    },
  };
}

function ServiceJsonLd({ service }: { service: ServiceConfig }) {
  const faq = service.faq ?? [];
  const graph: Record<string, unknown>[] = [
    {
      '@type': 'Service',
      name: service.name,
      description: service.longDescription,
      url: `${APEX}/services/${service.marketingSlug}`,
      serviceType: service.category,
      areaServed: { '@type': 'Country', name: 'Cameroon' },
      provider: { '@type': 'Organization', name: 'EataLyft', url: APEX },
      ...(service.pricing
        ? {
            offers: {
              '@type': 'Offer',
              price: service.pricing.startingFrom,
              priceCurrency: service.pricing.currency,
              description: `From ${service.pricing.startingFrom} ${service.pricing.currency} ${service.pricing.unit}`,
            },
          }
        : {}),
    },
  ];

  if (faq.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      mainEntity: faq.map((f) => ({
        '@type': 'Question',
        name: f.question,
        acceptedAnswer: { '@type': 'Answer', text: f.answer },
      })),
    });
  }

  return (
    <script
      type="application/ld+json"
      // eslint-disable-next-line react/no-danger
      dangerouslySetInnerHTML={{ __html: JSON.stringify(graph) }}
    />
  );
}

export default async function ServiceSlugPage({ params }: Params) {
  const { slug } = await params;
  const service = getServiceByMarketingSlug(slug);

  // Legacy short URL (/services/bus) → canonical /services/bus-service.
  // This MUST be checked before giving up: an old URL is not a missing page,
  // it is a page that moved.
  if (!service) {
    const legacy = getServiceBySlug(slug);
    if (legacy) permanentRedirect(`/services/${legacy.marketingSlug}`);
    notFound();
  }

  // Known but inactive service → honest "coming soon", not indexed.
  if (!service!.isActive || service!.status !== 'active') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-6 text-center">
        <h1 className="text-3xl font-black uppercase tracking-tighter text-foreground md:text-5xl">
          {service.name}
          <br />
          <span className="text-primary">is on the way</span>
        </h1>
        <p className="max-w-md text-sm font-medium leading-relaxed text-muted-foreground md:text-base">
          {service.shortDescription} We are preparing the network and will open it here as soon as it is ready.
        </p>
      </div>
    );
  }

  const content = SERVICE_CONTENT[service.slug];
  if (!content) notFound();

  return (
    <>
      <ServiceJsonLd service={service} />
      <ServiceOverview
        eyebrow={content.eyebrow}
        title={content.title}
        accentTitle={content.accentTitle}
        description={content.description}
        heroImage={content.heroImage}
        heroAlt={content.heroAlt ?? service.name}
        accentClass="text-primary"
        heroOverlayClass={content.heroOverlayClass}
        primaryLabel={content.primaryLabel}
        primaryHref={
          service.hasAppRoute && service.appRoute
            ? `${service.appRoute}?redirect=${encodeURIComponent(`/services/${service.marketingSlug}`)}`
            : '/services'
        }
        secondaryLabel={content.secondaryLabel}
        secondaryHref={content.secondaryHref}
        features={content.features}
        steps={content.steps}
        partnerLabel={content.partnerLabel}
        partnerText={content.partnerText}
        partnerHref={content.partnerHref}
        partnerCta={content.partnerCta}
      />
    </>
  );
}