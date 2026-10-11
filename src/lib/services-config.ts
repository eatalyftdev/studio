/**
 * @fileOverview EataLyft — Centralized Service Configuration
 * 
 * Single source of truth for all service definitions.
 * Used by: services hub, marketing pages, nav, footer, sitemap, middleware.
 * 
 * To add a new service: add entry here, create marketing page at /services/{slug}-service,
 * add API routes if needed, and the service will automatically appear in hub, nav, sitemap.
 */

export type ServiceStatus = 'active' | 'inactive' | 'coming_soon';

export type ServiceCategory = 'transport' | 'delivery' | 'services' | 'lifestyle' | 'finance' | 'entertainment' | 'marketplace' | 'travel' | 'tech';

export interface ServiceConfig {
  /** Unique identifier (kebab-case, used in URLs) */
  slug: string;
  /** Human-readable name */
  name: string;
  /** Short description for cards/hub */
  shortDescription: string;
  /** Long description for marketing page */
  longDescription: string;
  /** Icon name (lucide-react icon name) */
  icon: string;
  /** Service category for grouping */
  category: ServiceCategory;
  /** Current status */
  status: ServiceStatus;
  /** Whether service is active and should appear in hub/nav/sitemap */
  isActive: boolean;
  /** URL slug for marketing page (e.g., 'bus-service') */
  marketingSlug: string;
  /** Whether service has a dedicated app route */
  hasAppRoute: boolean;
  /** App route path (e.g., '/bus') */
  appRoute?: string;
  /** Whether service has tracking */
  hasTracking: boolean;
  /** Feature flags */
  features: string[];
  /** Pricing info for marketing */
  pricing?: {
    startingFrom: number;
    currency: string;
    unit: string;
  };
  /** FAQ items for marketing page */
  faq?: Array<{ question: string; answer: string }>;
  /** CTA text for logged-in users */
  ctaLoggedIn?: string;
  /** CTA text for logged-out users */
  ctaLoggedOut?: string;
  /** Tracking route if different from standard */
  trackingRoute?: string;
  /** SEO metadata */
  seo?: {
    title: string;
    description: string;
    keywords: string[];
  };
}

/** Master service registry — single source of truth */
export const SERVICES: ServiceConfig[] = [
  // Transport
  {
    slug: 'bus',
    name: 'Bus Booking',
    shortDescription: 'Book intercity bus tickets instantly with real-time seat selection.',
    longDescription: 'Book intercity bus tickets across Cameroon with real-time seat selection, live tracking, and secure payments. Choose from multiple operators, compare prices, and select your preferred seat — all in one app.',
    icon: 'Bus',
    category: 'transport',
    status: 'active',
    isActive: true,
    marketingSlug: 'bus-service',
    appRoute: '/bus',
    features: ['Real-time seat selection', 'Live bus tracking', 'Multiple operators', 'Secure payments', 'Instant confirmation'],
    pricing: { startingFrom: 1500, currency: 'XAF', unit: '/seat' },
    hasTracking: true,
    trackingRoute: '/track',
    hasAppRoute: true,
    faq: [
      { question: 'How do I book a bus ticket?', answer: 'Select your route, choose a date, pick your seat, and pay securely.' },
      { question: 'Can I cancel my booking?', answer: 'Yes, cancellations are allowed up to 2 hours before departure with a full refund.' },
      { question: 'Is my seat guaranteed?', answer: 'Yes, your selected seat is guaranteed once payment is confirmed.' },
    ],
    seo: {
      title: 'Book Bus Tickets Online | EataLyft Bus Booking',
      description: 'Book intercity bus tickets across Cameroon with real-time seat selection and live tracking.',
      keywords: ['bus booking', 'bus tickets', 'intercity travel', 'Cameroon transport'],
    },
  },
  {
    slug: 'parcel',
    name: 'Parcel Delivery',
    shortDescription: 'Send packages across Cameroon with real-time tracking and door-to-door delivery.',
    longDescription: 'Send parcels anywhere in Cameroon with door-to-door pickup and delivery. Real-time tracking, secure handling, and cash-on-delivery options available.',
    icon: 'Package',
    category: 'delivery',
    status: 'active',
    isActive: true,
    marketingSlug: 'parcel-service',
    appRoute: '/parcel',
    features: ['Door-to-door delivery', 'Real-time tracking', 'Cash on delivery', 'Insurance available', 'Express option'],
    pricing: { startingFrom: 1000, currency: 'XAF', unit: '/parcel' },
    hasTracking: true,
    trackingRoute: '/track',
    hasAppRoute: true,
    faq: [
      { question: 'How long does delivery take?', answer: 'Same-day within city, 1-3 days intercity.' },
      { question: 'What is the maximum weight?', answer: 'Up to 30kg per parcel. Heavier items require special arrangement.' },
      { question: 'Is my package insured?', answer: 'Basic insurance included. Additional coverage available for valuable items.' },
    ],
    seo: {
      title: 'Parcel Delivery Service | EataLyft',
      description: 'Send parcels across Cameroon with door-to-door delivery and real-time tracking.',
      keywords: ['parcel delivery', 'package delivery', 'courier service', 'Cameroon'],
    },
  },
  {
    slug: 'food',
    name: 'Food Delivery',
    shortDescription: 'Order from your favorite restaurants with real-time tracking.',
    longDescription: 'Order from hundreds of restaurants across major cities. Real-time order tracking, multiple payment options, and scheduled delivery.',
    icon: 'Utensils',
    category: 'delivery',
    status: 'active',
    isActive: true,
    marketingSlug: 'food-service',
    appRoute: '/food',
    features: ['Real-time order tracking', 'Multiple restaurants', 'Scheduled delivery', 'Contactless delivery', 'Group orders'],
    pricing: { startingFrom: 500, currency: 'XAF', unit: '/delivery' },
    hasTracking: true,
    trackingRoute: '/track',
    hasAppRoute: true,
    faq: [
      { question: 'How long does delivery take?', answer: 'Average 30-45 minutes depending on restaurant and location.' },
      { question: 'Can I schedule an order?', answer: 'Yes, schedule up to 24 hours in advance.' },
    ],
    seo: {
      title: 'Food Delivery | EataLyft',
      description: 'Order food from top restaurants with real-time tracking and fast delivery.',
      keywords: ['food delivery', 'restaurant delivery', 'online food order', 'Cameroon'],
    },
  },

  // Services
  {
    slug: 'handyman',
    name: 'Handyman Services',
    shortDescription: 'Book verified handymen for repairs, installations, and home maintenance.',
    longDescription: 'Book verified professionals for plumbing, electrical, carpentry, painting, and general repairs. All handymen are verified and rated.',
    icon: 'Wrench',
    category: 'services',
    status: 'active',
    isActive: true,
    marketingSlug: 'handyman-service',
    appRoute: '/handyman',
    features: ['Verified professionals', 'Upfront pricing', 'Quality guarantee', 'Same-day service', 'Insurance covered'],
    pricing: { startingFrom: 3000, currency: 'XAF', unit: '/hour' },
    hasAppRoute: true,
    hasTracking: false,
    faq: [
      { question: 'Are handymen verified?', answer: 'Yes, all professionals undergo background checks and skill verification.' },
      { question: 'What if I\'m not satisfied?', answer: 'We offer a satisfaction guarantee — we\'ll make it right or refund you.' },
    ],
    seo: {
      title: 'Handyman Services | EataLyft',
      description: 'Book verified handymen for repairs and home maintenance.',
      keywords: ['handyman', 'home repair', 'plumbing', 'electrical', 'Cameroon'],
    },
  },
  {
    slug: 'nanny',
    name: 'Nanny & Childcare',
    shortDescription: 'Find trusted nannies and childcare providers.',
    longDescription: 'Find verified nannies and childcare providers with background checks, references, and verified experience.',
    icon: 'Baby',
    category: 'services',
    status: 'active',
    isActive: true,
    marketingSlug: 'nanny-service',
    appRoute: '/nanny',
    features: ['Background-checked nannies', 'Verified references', 'Flexible scheduling', 'Live updates', 'Emergency backup'],
    pricing: { startingFrom: 50000, currency: 'XAF', unit: '/month' },
    hasAppRoute: true,
    hasTracking: false,
    faq: [
      { question: 'Are nannies verified?', answer: 'Yes, all professionals undergo background checks and skill verification.' },
      { question: 'What if I\'m not satisfied?', answer: 'We offer a satisfaction guarantee — we\'ll make it right or refund you.' },
    ],
    seo: {
      title: 'Nanny & Childcare Services | EataLyft',
      description: 'Find trusted nannies and childcare providers with background checks.',
      keywords: ['nanny', 'childcare', 'babysitter', 'Cameroon'],
    },
  },

  // Lifestyle
  {
    slug: 'hotel',
    name: 'Hotel Booking',
    shortDescription: 'Book hotels and accommodations across Cameroon.',
    longDescription: 'Book hotels, guesthouses, and apartments with verified reviews, photos, and flexible cancellation.',
    icon: 'Hotel',
    category: 'lifestyle',
    status: 'active',
    isActive: true,
    marketingSlug: 'hotel-service',
    appRoute: '/hotels',
    features: ['Verified listings', 'Free cancellation', 'Best price guarantee', '24/7 support', 'Loyalty rewards'],
    pricing: { startingFrom: 15000, currency: 'XAF', unit: '/night' },
    hasAppRoute: true,
    hasTracking: false,
    seo: {
      title: 'Hotel Booking | EataLyft',
      description: 'Book hotels and accommodations across Cameroon with verified reviews.',
      keywords: ['hotel booking', 'accommodation', 'travel', 'Cameroon'],
    },
  },

  // Finance
  {
    slug: 'wallet',
    name: 'EataPay Wallet',
    shortDescription: 'Digital wallet for payments, transfers, and savings.',
    longDescription: 'Secure digital wallet for payments, money transfers, bill payments, and savings with competitive interest rates.',
    icon: 'Wallet',
    category: 'finance',
    status: 'active',
    isActive: true,
    marketingSlug: 'wallet-service',
    appRoute: '/profile/wallet',
    features: ['Instant transfers', 'Bill payments', 'Savings with interest', 'Virtual cards', 'Transaction history'],
    hasAppRoute: true,
    hasTracking: false,
    seo: {
      title: 'EataPay Digital Wallet | EataLyft',
      description: 'Secure digital wallet for payments, transfers, and savings.',
      keywords: ['digital wallet', 'mobile money', 'payments', 'Cameroon'],
    },
  },

  // Entertainment
  {
    slug: 'games',
    name: 'Games & Entertainment',
    shortDescription: 'Play casual games and earn rewards.',
    longDescription: 'Play casual games, enter tournaments, and earn rewards redeemable for rides, food, and more.',
    icon: 'Gamepad2',
    category: 'entertainment',
    status: 'active',
    isActive: true,
    marketingSlug: 'games-service',
    appRoute: '/games',
    features: ['Casual games', 'Tournaments', 'Reward points', 'Leaderboards', 'Social features'],
    hasAppRoute: true,
    hasTracking: false,
    seo: {
      title: 'Games & Rewards | EataLyft',
      description: 'Play games, earn rewards, and redeem for rides, food, and more.',
      keywords: ['games', 'rewards', 'entertainment', 'Cameroon'],
    },
  },

  // Marketplace
  {
    slug: 'shop',
    name: 'Marketplace',
    shortDescription: 'Buy and sell products locally.',
    longDescription: 'Buy and sell new and used items locally. Verified sellers, secure payments, and local pickup/delivery.',
    icon: 'Store',
    category: 'marketplace',
    status: 'active',
    isActive: true,
    marketingSlug: 'shop-service',
    appRoute: '/shop',
    features: ['Verified sellers', 'Secure payments', 'Local pickup/delivery', 'Buyer protection', 'Chat with sellers'],
    hasAppRoute: true,
    hasTracking: false,
    seo: {
      title: 'Marketplace | EataLyft',
      description: 'Buy and sell locally with secure payments and buyer protection.',
      keywords: ['marketplace', 'buy sell', 'online shopping', 'Cameroon'],
    },
  },

  // Travel
  {
    slug: 'travel',
    name: 'Travel & Tours',
    shortDescription: 'Book tours, experiences, and travel packages.',
    longDescription: 'Discover and book unique experiences, tours, and travel packages across Cameroon.',
    icon: 'Compass',
    category: 'travel',
    status: 'coming_soon',
    isActive: false,
    marketingSlug: 'travel-service',
    appRoute: '/travel',
    features: ['Guided tours', 'Custom packages', 'Local guides', 'Flexible booking'],
    hasAppRoute: false,
    hasTracking: false,
    seo: {
      title: 'Travel & Tours | EataLyft',
      description: 'Book tours and travel experiences across Cameroon.',
      keywords: ['travel', 'tours', 'vacation', 'Cameroon'],
    },
  },

  // Finance
  {
    slug: 'money-transfer',
    name: 'Money Transfer',
    shortDescription: 'Send money instantly to friends and family.',
    longDescription: 'Instant money transfers to any phone number in Cameroon. Low fees, instant delivery, and multiple pickup options.',
    icon: 'Send',
    category: 'finance',
    status: 'active',
    isActive: true,
    marketingSlug: 'money-transfer-service',
    appRoute: '/profile/wallet/send',
    features: ['Instant transfers', 'Low fees', 'Multiple networks', 'Transaction history', 'Recurring transfers'],
    pricing: { startingFrom: 100, currency: 'XAF', unit: '/transfer' },
    hasAppRoute: true,
    hasTracking: false,
    seo: {
      title: 'Money Transfer | EataPay',
      description: 'Send money instantly to anyone in Cameroon with low fees.',
      keywords: ['money transfer', 'send money', 'mobile money', 'Cameroon'],
    },
  },

  // Other
  {
    slug: 'esim',
    name: 'eSIM & Data Plans',
    shortDescription: 'Instant eSIM activation for travelers.',
    longDescription: 'Instant eSIM activation for travelers. Data plans for Cameroon and international roaming.',
    icon: 'Smartphone',
    category: 'tech',
    status: 'active',
    isActive: true,
      marketingSlug: 'esim-service',
      appRoute: '/esim',
      features: ['Instant activation', 'Multiple countries', 'No physical SIM', 'Flexible plans'],
      // Public guest page (no session) — not a protected app route.
      hasAppRoute: false,
    hasTracking: false,
    seo: {
      title: 'eSIM Data Plans | EataLyft',
      description: 'Instant eSIM activation for travelers with flexible data plans.',
      keywords: ['eSIM', 'data plans', 'travel', 'roaming'],
    },
  },
  {
    slug: 'gift-cards',
    name: 'Gift Cards',
    shortDescription: 'Digital gift cards for any occasion.',
    longDescription: 'Send digital gift cards instantly for any occasion. Redeemable across all EataLyft services.',
    icon: 'Gift',
    category: 'lifestyle',
    status: 'active',
    isActive: true,
      marketingSlug: 'gift-cards-service',
      appRoute: '/gift-cards',
      features: ['Instant delivery', 'Custom amounts', 'Personal messages', 'No expiry'],
      // Public guest page (no session) — not a protected app route.
      hasAppRoute: false,
    hasTracking: false,
    seo: {
      title: 'Gift Cards | EataLyft',
      description: 'Send digital gift cards for rides, food, and more.',
      keywords: ['gift cards', 'digital gifts', 'presents'],
    },
  },
  {
    slug: 'plane-tickets',
    name: 'Plane Tickets',
    shortDescription: 'Book domestic and international flights.',
    longDescription: 'Book domestic and international flights with flexible dates, multiple airlines, and best prices.',
    icon: 'Plane',
    category: 'travel',
    status: 'coming_soon',
    isActive: false,
    marketingSlug: 'plane-tickets-service',
    appRoute: '/flights',
    features: ['Multiple airlines', 'Flexible dates', 'Price alerts', 'Multi-city trips'],
    hasAppRoute: false,
    hasTracking: false,
    seo: {
      title: 'Plane Tickets | EataLyft',
      description: 'Book domestic and international flights at the best prices.',
      keywords: ['flight booking', 'plane tickets', 'airline tickets', 'travel'],
    },
  },
  {
    slug: 'delivery',
    name: 'Delivery Services',
    shortDescription: 'On-demand delivery for anything.',
    longDescription: 'Get anything delivered — groceries, pharmacy, documents, or anything else.',
    icon: 'Truck',
    category: 'delivery',
    status: 'coming_soon',
    isActive: false,
    marketingSlug: 'delivery-service',
    appRoute: '/delivery',
    features: ['Any item delivery', 'Real-time tracking', 'Scheduled delivery', 'Insured items'],
    hasAppRoute: false,
    hasTracking: false,
    seo: {
      title: 'Delivery Services | EataLyft',
      description: 'Get anything delivered on demand.',
      keywords: ['delivery', 'on-demand', 'courier', 'Cameroon'],
    },
  },
];

/** Active services only (for hub, nav, sitemap) */
export const ACTIVE_SERVICES = SERVICES.filter(s => s.isActive && s.status === 'active');

/** Get service by slug */
export function getServiceBySlug(slug: string) {
  return SERVICES.find(s => s.slug === slug);
}

/** Get service by marketing slug */
export function getServiceByMarketingSlug(marketingSlug: string) {
  return SERVICES.find(s => s.marketingSlug === marketingSlug);
}

/** Get services by category */
export function getServicesByCategory(category: ServiceConfig['category']) {
  return SERVICES.filter(s => s.category === category && s.isActive);
}

/** Get all active marketing slugs for sitemap/routing */
export function getActiveMarketingSlugs(): string[] {
  return ACTIVE_SERVICES.map(s => s.marketingSlug);
}

/** Get all active app routes for middleware protection */
export function getActiveAppRoutes(): string[] {
  return ACTIVE_SERVICES
    .filter(s => s.hasAppRoute && s.appRoute)
    .map(s => s.appRoute!);
}

/** Check if a service is active */
export function isServiceActive(slug: string): boolean {
  const service = getServiceBySlug(slug);
  return service?.isActive === true && service?.status === 'active';
}

/** Get service category for grouping */
export function getServiceCategories() {
  const categories = new Map<string, ServiceConfig[]>();
  ACTIVE_SERVICES.forEach(s => {
    if (!categories.has(s.category)) categories.set(s.category, []);
    categories.get(s.category)!.push(s);
  });
  return Array.from(categories.entries()).map(([key, services]) => ({ key, services }));
}