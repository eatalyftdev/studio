import type { Metadata } from 'next';

const BASE_URL = 'https://eatalyft.cm';
const SITE_NAME = 'EataLyft';
const DEFAULT_OG_IMAGE = `${BASE_URL}/favicon.png`;

export type PageSeoKey =
  | 'ride'
  | 'food'
  | 'parcel'
  | 'bus'
  | 'handyman'
  | 'nanny'
  | 'services'
  | 'contact'
  | 'faq'
  | 'track'
  | 'travel'
  | 'blog'
  | 'login'
  | 'signup'
  | 'launch';

export interface PageSeoConfig {
  title: string;
  description: string;
  keywords: string[];
  canonical: string;
  ogImage?: string;
  ogType?: string;
  schemaType?: string;
}

export const PAGE_SEO: Record<PageSeoKey, PageSeoConfig> = {
  ride: {
    title: 'Book a Ride in Cameroon | Moto-Taxi & Car Hailing – EataLyft',
    description:
      'Book affordable moto-taxi, car, and VIP rides across Bamenda, Douala, Yaoundé, and all of Cameroon in seconds. Safe, reliable, and cashless with EataLyft.',
    keywords: [
      'ride hailing Cameroon',
      'book taxi Bamenda',
      'moto taxi Cameroon',
      'taxi app Douala',
      'cab booking Cameroon',
      'EataLyft ride',
      'taxi Yaoundé',
      'VIP car hire Cameroon',
      'affordable ride Bamenda',
      'transport app Cameroon',
    ],
    canonical: `${BASE_URL}/ride`,
    ogImage: DEFAULT_OG_IMAGE,
    ogType: 'website',
  },
  food: {
    title: 'Food Delivery in Bamenda & Cameroon | Order Online – EataLyft',
    description:
      'Order food from the best restaurants and local kitchens in Bamenda, Douala, and across Cameroon. Fast delivery, live tracking, and cashless payment with EataLyft.',
    keywords: [
      'food delivery Cameroon',
      'order food Bamenda',
      'restaurant delivery Douala',
      'livraison nourriture Cameroun',
      'food app Cameroon',
      'EataLyft food',
      'fast food delivery Bamenda',
      'online food order Cameroon',
      'cuisine delivery Yaoundé',
      'restaurant near me Cameroon',
    ],
    canonical: `${BASE_URL}/food`,
    ogImage: DEFAULT_OG_IMAGE,
    ogType: 'website',
  },
  parcel: {
    title: 'Parcel & Package Delivery Cameroon | Same-Day Logistics – EataLyft',
    description:
      'Send parcels, packages, and business deliveries across Cameroon with same-day logistics. Track your shipment in real-time with EataLyft Parcel.',
    keywords: [
      'parcel delivery Cameroon',
      'package delivery Bamenda',
      'same day delivery Cameroon',
      'courier service Cameroon',
      'send parcel Douala',
      'EataLyft parcel',
      'logistics app Cameroon',
      'business delivery Cameroon',
      'express delivery Bamenda',
      'livraison colis Cameroun',
    ],
    canonical: `${BASE_URL}/parcel`,
    ogImage: DEFAULT_OG_IMAGE,
    ogType: 'website',
  },
  bus: {
    title: 'Book Bus Tickets Online in Cameroon | Inter-City Travel – EataLyft',
    description:
      'Book inter-city and regional bus tickets instantly from your phone. Travel comfortably across Cameroon with EataLyft Bus — Bamenda, Douala, Yaoundé, and more.',
    keywords: [
      'bus ticket Cameroon',
      'book bus online Cameroon',
      'inter-city bus Bamenda',
      'bus travel Douala',
      'coach ticket Cameroon',
      'EataLyft bus',
      'transport en commun Cameroun',
      'voyager en bus Cameroun',
      'billet de bus Cameroun',
      'bus Yaoundé Bamenda',
    ],
    canonical: `${BASE_URL}/bus`,
    ogImage: DEFAULT_OG_IMAGE,
    ogType: 'website',
  },
  handyman: {
    title: 'Hire a Handyman in Cameroon | Plumbers, Electricians & More – EataLyft',
    description:
      'Book verified plumbers, electricians, painters, and skilled tradespeople on-demand across Cameroon. Fast, reliable home services with EataLyft Handyman.',
    keywords: [
      'handyman Cameroon',
      'plumber Bamenda',
      'electrician Douala',
      'home repair Cameroon',
      'hire skilled worker Cameroon',
      'EataLyft handyman',
      'artisan Cameroun',
      'réparateur Bamenda',
      'maçon Cameroun',
      'home services Cameroon',
    ],
    canonical: `${BASE_URL}/handyman`,
    ogImage: DEFAULT_OG_IMAGE,
    ogType: 'website',
  },
  nanny: {
    title: 'Find a Trusted Nanny in Cameroon | Childcare Services – EataLyft',
    description:
      'Connect with certified nannies and caregivers for reliable, professional childcare across Cameroon. Background-checked, trusted, and available on-demand with EataLyft Nanny.',
    keywords: [
      'nanny Cameroon',
      'childcare Bamenda',
      'babysitter Douala',
      'caregiver Cameroon',
      'nanny service Yaoundé',
      'EataLyft nanny',
      'garde d enfant Cameroun',
      'nounou Bamenda',
      'babysitter Cameroun',
      'childcare services Cameroon',
    ],
    canonical: `${BASE_URL}/nanny`,
    ogImage: DEFAULT_OG_IMAGE,
    ogType: 'website',
  },
  services: {
    title: 'All Services | Rides, Food, Parcels & More – EataLyft Cameroon',
    description:
      'Discover all EataLyft services in one place — ride-hailing, food delivery, parcel logistics, bus booking, handyman, nanny, and travel services across Cameroon.',
    keywords: [
      'EataLyft services',
      'super app Cameroon',
      'all services Cameroon',
      'ride food parcel Cameroon',
      'on-demand services Bamenda',
      'lifestyle app Cameroon',
      'mobility services Douala',
      'platform services Cameroon',
      'smart services Cameroon',
      'EataLyft platform',
    ],
    canonical: `${BASE_URL}/services`,
    ogImage: DEFAULT_OG_IMAGE,
    ogType: 'website',
  },
  contact: {
    title: 'Contact EataLyft | Support & Help Center – Cameroon',
    description:
      'Get in touch with EataLyft support. We are available 24/7 for help with rides, food orders, deliveries, and all services across Cameroon.',
    keywords: [
      'EataLyft contact',
      'EataLyft support',
      'EataLyft help',
      'contact EataLyft Cameroon',
      'customer service Bamenda',
      'support app Cameroon',
      'EataLyft phone number',
      'contact service livraison Cameroun',
    ],
    canonical: `${BASE_URL}/contact`,
    ogImage: DEFAULT_OG_IMAGE,
    ogType: 'website',
  },
  faq: {
    title: 'Frequently Asked Questions | EataLyft Help – Cameroon',
    description:
      'Find answers to the most common questions about EataLyft — rides, food delivery, parcel logistics, payments, driver registration, and more.',
    keywords: [
      'EataLyft FAQ',
      'EataLyft questions',
      'how does EataLyft work',
      'EataLyft help Cameroon',
      'ride hailing FAQ Cameroon',
      'food delivery FAQ Bamenda',
      'EataLyft payment methods',
      'join EataLyft driver',
    ],
    canonical: `${BASE_URL}/faq`,
    ogImage: DEFAULT_OG_IMAGE,
    ogType: 'website',
  },
  track: {
    title: 'Track Your Order or Ride | Live GPS Tracking – EataLyft',
    description:
      'Track your EataLyft ride, food order, or parcel delivery in real-time with live GPS. Stay informed every step of the way.',
    keywords: [
      'track order Cameroon',
      'live tracking EataLyft',
      'track parcel Cameroon',
      'GPS tracking Bamenda',
      'follow my order Cameroon',
      'real time tracking app',
      'track ride Cameroon',
      'suivi commande Cameroun',
    ],
    canonical: `${BASE_URL}/track`,
    ogImage: DEFAULT_OG_IMAGE,
    ogType: 'website',
  },
  travel: {
    title: 'Book Flights & Hotels in Cameroon | Travel Services – EataLyft',
    description:
      'Plan your trip with EataLyft Travel. Book flights, hotels, and travel packages across Cameroon and beyond — all in one app.',
    keywords: [
      'travel Cameroon',
      'book flight Cameroon',
      'hotel booking Bamenda',
      'travel app Cameroon',
      'flight ticket Douala',
      'EataLyft travel',
      'hôtel Cameroun',
      'voyage Cameroun',
      'flight Yaoundé',
      'travel package Cameroon',
    ],
    canonical: `${BASE_URL}/travel`,
    ogImage: DEFAULT_OG_IMAGE,
    ogType: 'website',
  },
  blog: {
    title: 'Blog | News, Tips & Stories from Cameroon – EataLyft',
    description:
      'Read the latest news, tips, and stories from EataLyft — covering transport, food delivery, logistics, tech, and life across Cameroon.',
    keywords: [
      'EataLyft blog',
      'Cameroon transport news',
      'delivery tips Cameroon',
      'ride hailing news',
      'EataLyft stories',
      'Cameroon tech news',
      'food delivery blog Cameroon',
      'logistics Cameroon blog',
    ],
    canonical: `${BASE_URL}/blog`,
    ogImage: DEFAULT_OG_IMAGE,
    ogType: 'website',
  },
  login: {
    title: 'Sign In to EataLyft | Access Your Account – Cameroon',
    description:
      'Sign in to your EataLyft account to book rides, order food, send parcels, and access all services across Cameroon.',
    keywords: ['EataLyft login', 'sign in EataLyft', 'EataLyft account Cameroon'],
    canonical: `${BASE_URL}/login`,
    ogImage: DEFAULT_OG_IMAGE,
    ogType: 'website',
  },
  signup: {
    title: 'Create an EataLyft Account | Join Cameroon\'s Super App',
    description:
      'Sign up for EataLyft and get access to ride-hailing, food delivery, parcel logistics, and smart services across Cameroon. Free to join.',
    keywords: ['EataLyft signup', 'register EataLyft', 'join EataLyft Cameroon', 'create account EataLyft'],
    canonical: `${BASE_URL}/signup`,
    ogImage: DEFAULT_OG_IMAGE,
    ogType: 'website',
  },
  launch: {
    title: 'EataLyft is Launching | Be the First in Cameroon',
    description:
      "EataLyft's super app is launching across Cameroon. Join the waitlist and be the first to experience the future of mobility, food delivery, and smart services.",
    keywords: [
      'EataLyft launch',
      'EataLyft waitlist',
      'new app Cameroon',
      'super app launch Cameroon',
      'EataLyft coming soon',
    ],
    canonical: `${BASE_URL}/launch`,
    ogImage: DEFAULT_OG_IMAGE,
    ogType: 'website',
  },
};

export function buildMetadata(key: PageSeoKey, overrides?: Partial<PageSeoConfig>): Metadata {
  const cfg = { ...PAGE_SEO[key], ...overrides };
  return {
    title: cfg.title,
    description: cfg.description,
    keywords: cfg.keywords,
    alternates: { canonical: cfg.canonical },
    metadataBase: new URL(BASE_URL),
    openGraph: {
      type: (cfg.ogType as any) ?? 'website',
      locale: 'en_CM',
      alternateLocale: ['fr_CM'],
      url: cfg.canonical,
      siteName: SITE_NAME,
      title: cfg.title,
      description: cfg.description,
      images: [
        {
          url: cfg.ogImage ?? DEFAULT_OG_IMAGE,
          width: 1200,
          height: 630,
          alt: `${SITE_NAME} – ${cfg.title}`,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: cfg.title,
      description: cfg.description,
      images: [cfg.ogImage ?? DEFAULT_OG_IMAGE],
      creator: '@eatalyft',
    },
    robots: {
      index: true,
      follow: true,
      googleBot: { index: true, follow: true, 'max-video-preview': -1, 'max-image-preview': 'large', 'max-snippet': -1 },
    },
  };
}

export const FAQ_SCHEMA = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: [
    {
      '@type': 'Question',
      name: 'How do I book a ride with EataLyft?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Download the EataLyft app or visit eatalyft.cm, enter your pickup and destination, choose your vehicle type, and confirm. A driver will be assigned within seconds.',
      },
    },
    {
      '@type': 'Question',
      name: 'Which cities does EataLyft serve in Cameroon?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'EataLyft operates in Bamenda, Douala, Yaoundé, Buea, Bafoussam, and is continuously expanding to more cities across Cameroon.',
      },
    },
    {
      '@type': 'Question',
      name: 'How do I order food on EataLyft?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Go to the Food section in the EataLyft app, browse restaurants near you, add items to your cart, and place your order. You can pay with Mobile Money or cash.',
      },
    },
    {
      '@type': 'Question',
      name: 'What payment methods does EataLyft accept?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'EataLyft accepts MTN Mobile Money, Orange Money, and cash payments for most services.',
      },
    },
    {
      '@type': 'Question',
      name: 'How do I become an EataLyft driver?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Visit eatalyft.cm/driver and complete the registration form. You will need a valid driving licence, vehicle documents, and to pass a background check.',
      },
    },
    {
      '@type': 'Question',
      name: 'Can I send a parcel with EataLyft?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Yes! EataLyft Parcel offers same-day package and document delivery across Cameroon with real-time GPS tracking.',
      },
    },
    {
      '@type': 'Question',
      name: 'How do I track my EataLyft order or ride?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'You can track your ride, food order, or parcel delivery in real-time from the EataLyft app or by visiting eatalyft.cm/track.',
      },
    },
    {
      '@type': 'Question',
      name: 'Is EataLyft available in French?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Oui! EataLyft est disponible en français et en anglais pour servir toutes les régions du Cameroun.',
      },
    },
  ],
};

export const BREADCRUMB_SCHEMA = (items: { name: string; url: string }[]) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map((item, i) => ({
    '@type': 'ListItem',
    position: i + 1,
    name: item.name,
    item: item.url,
  })),
});
