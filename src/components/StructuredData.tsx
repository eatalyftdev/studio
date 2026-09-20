import React from 'react';

/**
 * @fileOverview EataLyft — Global Structured Data (JSON-LD)
 * Emits only brand-level, page-visible schema (applied on every page):
 *  • Organization  — brand identity + social handles + contact + logo
 *  • WebSite       — site identity (no fake sitelinks-search actions)
 *  • MobileApplication — PWA signals (feature list only, no fabricated ratings)
 *  • SiteNavigationElement — primary navigation (visible in every header)
 *  • ItemList      — featured services (mirrors the homepage/services hub)
 *
 * Per-page schema (Service, BreadcrumbList, FAQPage, Article) is emitted by
 * page layouts and route files — see src/components/seo/jsonld.tsx.
 * No fabricated reviews, ratings, or reviewCounts are emitted anywhere.
 */
export default function StructuredData() {
  const BASE_URL = 'https://eatalyft.cm';

  const graph = [
    // ── 1. Organization ────────────────────────────────────────────────────
    {
      '@type': 'Organization',
      '@id': `${BASE_URL}/#organization`,
      name: 'EataLyft Technologies Ltd',
      legalName: 'EataLyft Technologies Ltd',
      url: BASE_URL,
      logo: {
        '@type': 'ImageObject',
        '@id': `${BASE_URL}/#logo`,
        url: `${BASE_URL}/icons/icon-512x512.png`,
        contentUrl: `${BASE_URL}/icons/icon-512x512.png`,
        width: 512,
        height: 512,
        caption: 'EataLyft Technologies Ltd',
      },
      image: {
        '@type': 'ImageObject',
        url: `${BASE_URL}/opengraph-image`,
        width: 1200,
        height: 630,
      },
      description:
        "Cameroon's premier integrated smart mobility super app. One platform for rides, food delivery, parcel logistics, bus tickets, and smart home services across Bamenda, Douala, and Yaoundé.",
      foundingDate: '2024',
      foundingLocation: { '@type': 'Place', name: 'Bamenda, Cameroon' },
      address: {
        '@type': 'PostalAddress',
        streetAddress: 'Bamenda Commercial Avenue',
        addressLocality: 'Bamenda',
        addressRegion: 'North West',
        postalCode: '00237',
        addressCountry: 'CM',
      },
      contactPoint: [
        {
          '@type': 'ContactPoint',
          telephone: '+237676998732',
          contactType: 'customer service',
          areaServed: 'CM',
          availableLanguage: ['French', 'English'],
        },
        {
          '@type': 'ContactPoint',
          contactType: 'technical support',
          url: `${BASE_URL}/contact`,
          areaServed: 'CM',
          availableLanguage: ['French', 'English'],
        },
      ],
      sameAs: [
        'https://facebook.com/eatalyft',
        'https://twitter.com/eatalyft',
        'https://instagram.com/eatalyft',
        'https://linkedin.com/company/eatalyft',
        'https://tiktok.com/@eatalyft',
        'https://youtube.com/@eatalyft',
      ],
      knowsAbout: [
        'Ride-hailing',
        'Food Delivery',
        'Parcel Logistics',
        'Bus Booking',
        'Home Services',
        'Childcare',
        'Smart Mobility',
        'Cameroon Transport',
      ],
    },

    // ── 2. WebSite ─────────────────────────────────────────────────────────
    {
      '@type': 'WebSite',
      '@id': `${BASE_URL}/#website`,
      url: BASE_URL,
      name: 'EataLyft',
      alternateName: ['EataLyft Cameroon', 'EataLyft Super App'],
      description: "Cameroon's smart mobility super app — rides, food, parcels, bus tickets, and smart services in one tap",
      publisher: { '@id': `${BASE_URL}/#organization` },
      inLanguage: ['en-CM', 'fr-CM'],
      copyrightYear: '2024',
      copyrightHolder: { '@id': `${BASE_URL}/#organization` },
    },

    // ── 3. MobileApplication ───────────────────────────────────────────────
    {
      '@type': 'MobileApplication',
      '@id': `${BASE_URL}/#app`,
      name: 'EataLyft',
      operatingSystem: 'Android, iOS',
      applicationCategory: 'LifestyleApplication',
      applicationSubCategory: 'Transportation',
      description: 'Book rides, order food, send parcels, buy bus tickets, and hire home services — all in one Cameroon super app.',
      url: BASE_URL,
      downloadUrl: BASE_URL,
      featureList: [
        'Ride Hailing',
        'Food Delivery',
        'Parcel Logistics',
        'Bus Ticket Booking',
        'Handyman Services',
        'Nanny Services',
        'Real-time GPS Tracking',
        'Mobile Money Payments',
      ],
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'XAF',
        availability: 'https://schema.org/InStock',
      },
      publisher: { '@id': `${BASE_URL}/#organization` },
      author: { '@id': `${BASE_URL}/#organization` },
    },

    // ── 4. SiteNavigationElement ───────────────────────────────────────────
    {
      '@type': 'SiteNavigationElement',
      '@id': `${BASE_URL}/#navigation`,
      name: 'EataLyft Main Navigation',
      url: BASE_URL,
      hasPart: [
        { '@type': 'WebPage', name: 'Book a Ride', url: `${BASE_URL}/ride` },
        { '@type': 'WebPage', name: 'Order Food', url: `${BASE_URL}/food` },
        { '@type': 'WebPage', name: 'Send Parcel', url: `${BASE_URL}/parcel` },
        { '@type': 'WebPage', name: 'Bus Tickets', url: `${BASE_URL}/bus` },
        { '@type': 'WebPage', name: 'Handyman', url: `${BASE_URL}/handyman` },
        { '@type': 'WebPage', name: 'Nanny', url: `${BASE_URL}/nanny` },
        { '@type': 'WebPage', name: 'Travel', url: `${BASE_URL}/travel` },
        { '@type': 'WebPage', name: 'Hotels', url: `${BASE_URL}/hotels` },
        { '@type': 'WebPage', name: 'Gift Cards', url: `${BASE_URL}/gift-cards` },
        { '@type': 'WebPage', name: 'eSIM', url: `${BASE_URL}/esim` },
        { '@type': 'WebPage', name: 'Blog', url: `${BASE_URL}/blog` },
        { '@type': 'WebPage', name: 'Contact', url: `${BASE_URL}/contact` },
        { '@type': 'WebPage', name: 'FAQ', url: `${BASE_URL}/faq` },
      ],
    },

    // ── 5. ItemList — Featured Services ────────────────────────────────────
    {
      '@type': 'ItemList',
      '@id': `${BASE_URL}/#services-list`,
      name: 'EataLyft Services',
      description: 'All services offered by EataLyft across Cameroon',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Ride Hailing', url: `${BASE_URL}/ride` },
        { '@type': 'ListItem', position: 2, name: 'Food Delivery', url: `${BASE_URL}/food` },
        { '@type': 'ListItem', position: 3, name: 'Parcel Delivery', url: `${BASE_URL}/parcel` },
        { '@type': 'ListItem', position: 4, name: 'Bus Booking', url: `${BASE_URL}/bus` },
        { '@type': 'ListItem', position: 5, name: 'Handyman Services', url: `${BASE_URL}/handyman` },
        { '@type': 'ListItem', position: 6, name: 'Nanny & Childcare', url: `${BASE_URL}/nanny` },
        { '@type': 'ListItem', position: 7, name: 'Travel & Flights', url: `${BASE_URL}/travel` },
        { '@type': 'ListItem', position: 8, name: 'Gift Cards', url: `${BASE_URL}/gift-cards` },
        { '@type': 'ListItem', position: 9, name: 'eSIM & Data Plans', url: `${BASE_URL}/esim` },
      ],
    },
  ];

  const jsonLd = { '@context': 'https://schema.org', '@graph': graph };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd, null, 0) }}
    />
  );
}