'use client';

import React from 'react';

/**
 * @fileOverview High-Fidelity JSON-LD Structured Data Node.
 * Injects LocalBusiness and Organization schema into the head to
 * trigger rich search results and enhance grid presence.
 */
export default function StructuredData() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    "name": "EataLyft Technologies Ltd",
    "url": "https://eatalyft.cm",
    "logo": "https://eatalyft.cm/favicon.png",
    "image": "https://eatalyft.cm/og-image.png",
    "description": "Cameroon's premier integrated smart mobility ecosystem. One app for rides, food, parcels, and smart services.",
    "telephone": "+237676998732",
    "address": {
      "@type": "PostalAddress",
      "streetAddress": "Akwa Hub",
      "addressLocality": "Douala",
      "addressRegion": "Littoral",
      "addressCountry": "CM"
    },
    "geo": {
      "@type": "GeoCoordinates",
      "latitude": 4.04827,
      "longitude": 9.70428
    },
    "sameAs": [
      "https://facebook.com/eatalyft",
      "https://twitter.com/eatalyft",
      "https://instagram.com/eatalyft",
      "https://linkedin.com/company/eatalyft"
    ],
    "priceRange": "₣₣"
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
    />
  );
}
