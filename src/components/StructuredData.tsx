import React from 'react';

/**
 * @fileOverview EataLyft Horizon — Comprehensive Structured Data (JSON-LD)
 * Emits a rich schema graph for maximum SEO presence and rich results:
 *  • Organization  — brand identity + social handles + contact
 *  • LocalBusiness — physical location / geo / ratings
 *  • WebSite       — sitelinks search box eligibility
 *  • MobileApplication — PWA signals + feature list + ratings
 *  • Service × 6   — ride, food, parcel, bus, handyman, nanny (with offers)
 *  • SiteNavigationElement — primary navigation
 *  • ItemList      — featured services ordered list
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
        url: `${BASE_URL}/favicon.png`,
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
          contactOption: 'TollFree',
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

    // ── 2. LocalBusiness ───────────────────────────────────────────────────
    {
      '@type': ['LocalBusiness', 'TransportationCompany'],
      '@id': `${BASE_URL}/#localbusiness`,
      name: 'EataLyft Technologies Ltd',
      url: BASE_URL,
      telephone: '+237676998732',
      email: 'support@eatalyft.cm',
      priceRange: '₣₣',
      currenciesAccepted: 'XAF',
      paymentAccepted: 'Mobile Money, Cash, MTN MoMo, Orange Money',
      image: `${BASE_URL}/favicon.png`,
      logo: `${BASE_URL}/icons/icon-512x512.png`,
      address: {
        '@type': 'PostalAddress',
        streetAddress: 'Bamenda Commercial Avenue',
        addressLocality: 'Bamenda',
        addressRegion: 'North West',
        postalCode: '00237',
        addressCountry: 'CM',
      },
      geo: {
        '@type': 'GeoCoordinates',
        latitude: 5.9631,
        longitude: 10.1591,
      },
      hasMap: 'https://maps.google.com/?q=Bamenda,Cameroon',
      openingHoursSpecification: {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
        opens: '00:00',
        closes: '23:59',
      },
      areaServed: [
        { '@type': 'City', name: 'Bamenda' },
        { '@type': 'City', name: 'Douala' },
        { '@type': 'City', name: 'Yaoundé' },
        { '@type': 'City', name: 'Bafoussam' },
        { '@type': 'City', name: 'Buea' },
        { '@type': 'Country', name: 'Cameroon' },
      ],
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: '4.7',
        reviewCount: '1250',
        bestRating: '5',
        worstRating: '1',
      },
    },

    // ── 3. WebSite — SearchAction for sitelinks search box ────────────────
    {
      '@type': 'WebSite',
      '@id': `${BASE_URL}/#website`,
      url: BASE_URL,
      name: 'EataLyft',
      alternateName: ['EataLyft Horizon', 'EataLyft Cameroon'],
      description: "Cameroon's smart mobility super app — rides, food, parcels, bus tickets, and smart services in one tap",
      publisher: { '@id': `${BASE_URL}/#organization` },
      potentialAction: [
        {
          '@type': 'SearchAction',
          target: { '@type': 'EntryPoint', urlTemplate: `${BASE_URL}/food?q={search_term_string}` },
          'query-input': 'required name=search_term_string',
        },
        {
          '@type': 'OrderAction',
          target: { '@type': 'EntryPoint', urlTemplate: `${BASE_URL}/ride` },
          name: 'Book a Ride',
        },
      ],
      inLanguage: ['en-CM', 'fr-CM'],
      copyrightYear: '2024',
      copyrightHolder: { '@id': `${BASE_URL}/#organization` },
    },

    // ── 4. MobileApplication ───────────────────────────────────────────────
    {
      '@type': 'MobileApplication',
      '@id': `${BASE_URL}/#app`,
      name: 'EataLyft',
      operatingSystem: 'Android, iOS, Windows',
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
      screenshot: `${BASE_URL}/favicon.png`,
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'XAF',
        availability: 'https://schema.org/InStock',
      },
      publisher: { '@id': `${BASE_URL}/#organization` },
      author: { '@id': `${BASE_URL}/#organization` },
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: '4.7',
        reviewCount: '1250',
        bestRating: '5',
      },
    },

    // ── 5. Services ────────────────────────────────────────────────────────
    {
      '@type': 'Service',
      '@id': `${BASE_URL}/ride#service`,
      name: 'EataLyft Ride',
      description: 'Affordable ride-hailing across Cameroon — book a motorbike, car, or VIP vehicle in seconds. Available 24/7 in Bamenda, Douala, and Yaoundé.',
      url: `${BASE_URL}/ride`,
      image: `${BASE_URL}/favicon.png`,
      provider: { '@id': `${BASE_URL}/#organization` },
      areaServed: { '@type': 'Country', name: 'Cameroon' },
      serviceType: 'Ride Hailing',
      category: 'Transportation',
      offers: { '@type': 'Offer', priceCurrency: 'XAF', availability: 'https://schema.org/InStock' },
    },
    {
      '@type': 'Service',
      '@id': `${BASE_URL}/food#service`,
      name: 'EataLyft Food',
      description: 'Order from top restaurants and local kitchens with fast delivery to your door across Cameroon.',
      url: `${BASE_URL}/food`,
      image: `${BASE_URL}/favicon.png`,
      provider: { '@id': `${BASE_URL}/#organization` },
      areaServed: { '@type': 'Country', name: 'Cameroon' },
      serviceType: 'Food Delivery',
      category: 'Food & Beverage',
      offers: { '@type': 'Offer', priceCurrency: 'XAF', availability: 'https://schema.org/InStock' },
    },
    {
      '@type': 'Service',
      '@id': `${BASE_URL}/parcel#service`,
      name: 'EataLyft Parcel',
      description: 'Same-day parcel and logistics delivery for individuals and businesses across Cameroon with real-time GPS tracking.',
      url: `${BASE_URL}/parcel`,
      image: `${BASE_URL}/favicon.png`,
      provider: { '@id': `${BASE_URL}/#organization` },
      areaServed: { '@type': 'Country', name: 'Cameroon' },
      serviceType: 'Parcel Delivery',
      category: 'Logistics',
      offers: { '@type': 'Offer', priceCurrency: 'XAF', availability: 'https://schema.org/InStock' },
    },
    {
      '@type': 'Service',
      '@id': `${BASE_URL}/bus#service`,
      name: 'EataLyft Bus',
      description: 'Book inter-city and regional bus tickets from your phone. Travel between Bamenda, Douala, Yaoundé, and across Cameroon.',
      url: `${BASE_URL}/bus`,
      image: `${BASE_URL}/favicon.png`,
      provider: { '@id': `${BASE_URL}/#organization` },
      areaServed: { '@type': 'Country', name: 'Cameroon' },
      serviceType: 'Bus Booking',
      category: 'Transportation',
      offers: { '@type': 'Offer', priceCurrency: 'XAF', availability: 'https://schema.org/InStock' },
    },
    {
      '@type': 'Service',
      '@id': `${BASE_URL}/handyman#service`,
      name: 'EataLyft Handyman',
      description: 'Book verified plumbers, electricians, painters, and other skilled tradespeople on-demand across Cameroon.',
      url: `${BASE_URL}/handyman`,
      image: `${BASE_URL}/favicon.png`,
      provider: { '@id': `${BASE_URL}/#organization` },
      areaServed: { '@type': 'Country', name: 'Cameroon' },
      serviceType: 'Home Services',
      category: 'Home & Garden',
      offers: { '@type': 'Offer', priceCurrency: 'XAF', availability: 'https://schema.org/InStock' },
    },
    {
      '@type': 'Service',
      '@id': `${BASE_URL}/nanny#service`,
      name: 'EataLyft Nanny',
      description: 'Connect with certified nannies and caregivers for reliable, professional childcare across Cameroon.',
      url: `${BASE_URL}/nanny`,
      image: `${BASE_URL}/favicon.png`,
      provider: { '@id': `${BASE_URL}/#organization` },
      areaServed: { '@type': 'Country', name: 'Cameroon' },
      serviceType: 'Childcare',
      category: 'Personal Services',
      offers: { '@type': 'Offer', priceCurrency: 'XAF', availability: 'https://schema.org/InStock' },
    },

    // ── 6. SiteNavigationElement ───────────────────────────────────────────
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
        { '@type': 'WebPage', name: 'Blog', url: `${BASE_URL}/blog` },
        { '@type': 'WebPage', name: 'Contact', url: `${BASE_URL}/contact` },
        { '@type': 'WebPage', name: 'FAQ', url: `${BASE_URL}/faq` },
      ],
    },

    // ── 7. ItemList — Featured Services ────────────────────────────────────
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
