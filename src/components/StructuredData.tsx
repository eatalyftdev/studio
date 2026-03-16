'use client';

import React from 'react';

/**
 * @fileOverview EataLyft Horizon — Structured Data (JSON-LD)
 * Emits a rich schema graph for maximum SEO presence:
 *  • Organization — brand identity + social handles
 *  • LocalBusiness — physical location / geo
 *  • WebSite — sitelinks search box eligibility
 *  • MobileApplication — Play Store / App Store signals
 *  • Service × 6 — ride, food, parcel, bus, handyman, nanny
 */
export default function StructuredData() {
  const BASE_URL = 'https://eatalyft.cm';

  const graph = [
    // ── 1. Organization ────────────────────────────────────────────────────
    {
      '@type': 'Organization',
      '@id': `${BASE_URL}/#organization`,
      name: 'EataLyft Technologies Ltd',
      url: BASE_URL,
      logo: {
        '@type': 'ImageObject',
        url: `${BASE_URL}/icons/icon-512x512.png`,
        width: 512,
        height: 512,
      },
      image: `${BASE_URL}/og-image.png`,
      description:
        "Cameroon's premier integrated smart mobility super app. One platform for rides, food delivery, parcel logistics, and smart home services.",
      foundingDate: '2023',
      foundingLocation: {
        '@type': 'Place',
        name: 'Douala, Cameroon',
      },
      address: {
        '@type': 'PostalAddress',
        streetAddress: 'Akwa Hub',
        addressLocality: 'Douala',
        addressRegion: 'Littoral',
        addressCountry: 'CM',
      },
      contactPoint: {
        '@type': 'ContactPoint',
        telephone: '+237676998732',
        contactType: 'customer service',
        areaServed: 'CM',
        availableLanguage: ['French', 'English'],
      },
      sameAs: [
        'https://facebook.com/eatalyft',
        'https://twitter.com/eatalyft',
        'https://instagram.com/eatalyft',
        'https://linkedin.com/company/eatalyft',
        'https://tiktok.com/@eatalyft',
      ],
    },

    // ── 2. LocalBusiness ───────────────────────────────────────────────────
    {
      '@type': 'LocalBusiness',
      '@id': `${BASE_URL}/#localbusiness`,
      name: 'EataLyft Technologies Ltd',
      url: BASE_URL,
      telephone: '+237676998732',
      priceRange: '₣₣',
      image: `${BASE_URL}/og-image.png`,
      address: {
        '@type': 'PostalAddress',
        streetAddress: 'Akwa Hub',
        addressLocality: 'Douala',
        addressRegion: 'Littoral',
        addressCountry: 'CM',
      },
      geo: {
        '@type': 'GeoCoordinates',
        latitude: 4.04827,
        longitude: 9.70428,
      },
      openingHoursSpecification: {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
        opens: '00:00',
        closes: '23:59',
      },
      areaServed: {
        '@type': 'Country',
        name: 'Cameroon',
      },
    },

    // ── 3. WebSite — SearchAction for sitelinks search box ────────────────
    {
      '@type': 'WebSite',
      '@id': `${BASE_URL}/#website`,
      url: BASE_URL,
      name: 'EataLyft Horizon',
      description: "Cameroon's smart mobility super app — rides, food, parcels, services in one tap",
      publisher: { '@id': `${BASE_URL}/#organization` },
      potentialAction: {
        '@type': 'SearchAction',
        target: { '@type': 'EntryPoint', urlTemplate: `${BASE_URL}/food?q={search_term_string}` },
        'query-input': 'required name=search_term_string',
      },
      inLanguage: ['en', 'fr'],
    },

    // ── 4. MobileApplication ───────────────────────────────────────────────
    {
      '@type': 'MobileApplication',
      '@id': `${BASE_URL}/#app`,
      name: 'EataLyft',
      operatingSystem: 'Android, iOS',
      applicationCategory: 'LifestyleApplication',
      description: 'Book rides, order food, send parcels and hire home services — all in one super app.',
      url: BASE_URL,
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'XAF',
      },
      publisher: { '@id': `${BASE_URL}/#organization` },
    },

    // ── 5. Services ────────────────────────────────────────────────────────
    {
      '@type': 'Service',
      name: 'EataLyft Ride',
      description: 'Affordable ride-hailing across Cameroon — book a motorbike, car, or VIP vehicle in seconds.',
      url: `${BASE_URL}/ride`,
      provider: { '@id': `${BASE_URL}/#organization` },
      areaServed: { '@type': 'Country', name: 'Cameroon' },
      serviceType: 'Ride Hailing',
    },
    {
      '@type': 'Service',
      name: 'EataLyft Food',
      description: 'Order from top restaurants and local kitchens with fast delivery to your door.',
      url: `${BASE_URL}/food`,
      provider: { '@id': `${BASE_URL}/#organization` },
      areaServed: { '@type': 'Country', name: 'Cameroon' },
      serviceType: 'Food Delivery',
    },
    {
      '@type': 'Service',
      name: 'EataLyft Parcel',
      description: 'Same-day parcel and logistics delivery for individuals and businesses.',
      url: `${BASE_URL}/parcel`,
      provider: { '@id': `${BASE_URL}/#organization` },
      areaServed: { '@type': 'Country', name: 'Cameroon' },
      serviceType: 'Parcel Delivery',
    },
    {
      '@type': 'Service',
      name: 'EataLyft Bus',
      description: 'Book inter-city and regional bus tickets from your phone.',
      url: `${BASE_URL}/bus`,
      provider: { '@id': `${BASE_URL}/#organization` },
      areaServed: { '@type': 'Country', name: 'Cameroon' },
      serviceType: 'Bus Booking',
    },
    {
      '@type': 'Service',
      name: 'EataLyft Handyman',
      description: 'Book verified plumbers, electricians, and other skilled tradespeople on-demand.',
      url: `${BASE_URL}/handyman`,
      provider: { '@id': `${BASE_URL}/#organization` },
      areaServed: { '@type': 'Country', name: 'Cameroon' },
      serviceType: 'Home Services',
    },
    {
      '@type': 'Service',
      name: 'EataLyft Nanny',
      description: 'Connect with certified nannies and caregivers for reliable childcare.',
      url: `${BASE_URL}/nanny`,
      provider: { '@id': `${BASE_URL}/#organization` },
      areaServed: { '@type': 'Country', name: 'Cameroon' },
      serviceType: 'Childcare',
    },
  ];

  const jsonLd = { '@context': 'https://schema.org', '@graph': graph };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
    />
  );
}
