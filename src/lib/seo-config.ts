import type { Metadata } from 'next';

const BASE_URL = 'https://eatalyft.cm';
const SITE_NAME = 'EataLyft';

export type PageSeoKey =
  // ── Public pages ──────────────────────────────────────
  | 'ride' | 'food' | 'parcel' | 'bus' | 'handyman' | 'nanny'
  | 'services' | 'contact' | 'faq' | 'track' | 'travel' | 'blog'
  | 'login' | 'signup' | 'launch' | 'forgot_password'
  | 'hotels' | 'terms' | 'privacy' | 'cookie_policy'
  // ── New public verticals ──────────────────────────────
  | 'home' | 'payments' | 'gift_cards' | 'esim' | 'games'
  | 'offers' | 'status' | 'galleries' | 'realty' | 'about'
  // ── Service sub-pages ─────────────────────────────────
  | 'services_ride' | 'services_food' | 'services_parcel' | 'services_bus'
  | 'services_handyman' | 'services_nanny' | 'services_hotel' | 'services_travel'
  | 'services_rentals'
  // ── Driver ────────────────────────────────────────────
  | 'driver_login' | 'driver_signup'
  // ── Vendor / Restaurant ───────────────────────────────
  | 'vendor_login' | 'vendor_signup'
  // ── Delivery Agent ────────────────────────────────────
  | 'agent_login' | 'signup_delivery'
  // ── Bus Agency ────────────────────────────────────────
  | 'signup_agency'
  // ── Handyman ─────────────────────────────────────────
  | 'handyman_login' | 'signup_handyman'
  // ── Nanny ─────────────────────────────────────────────
  | 'nanny_login' | 'signup_nanny'
  // ── Hotel Manager ─────────────────────────────────────
  | 'hotel_login' | 'signup_hotel'
  // ── Influencer ────────────────────────────────────────
  | 'signup_influencer'
  // ── Dispatcher ────────────────────────────────────────
  | 'signup_dispatch'
  // ── Creator ───────────────────────────────────────────
  | 'creator_signup'
  // ── Realtor ────────────────────────────────────────────
  | 'realtor_login' | 'realtor_home';

export interface PageSeoConfig {
  title: string;
  description: string;
  keywords: string[];
  canonical: string;
  ogImage?: string;
  ogType?: string;
  noindex?: boolean;
}

export const PAGE_SEO: Record<PageSeoKey, PageSeoConfig> = {

  // ══════════════════════════════════════════════════════════
  // PUBLIC CORE PAGES
  // ══════════════════════════════════════════════════════════
  ride: {
    title: 'Book a Ride in Cameroon | Moto-Taxi & Car Hailing – EataLyft',
    description: 'Book affordable moto-taxi, car, and VIP rides across Bamenda, Douala, Yaoundé, and all of Cameroon in seconds. Safe, reliable, and cashless with EataLyft.',
    keywords: ['ride hailing Cameroon', 'book taxi Bamenda', 'moto taxi Cameroon', 'taxi app Douala', 'cab booking Cameroon', 'EataLyft ride', 'taxi Yaoundé', 'VIP car hire Cameroon', 'affordable ride Bamenda', 'transport app Cameroon'],
    canonical: `${BASE_URL}/ride`,
  },
  food: {
    title: 'Food Delivery in Bamenda & Cameroon | Order Online – EataLyft',
    description: 'Order food from the best restaurants and local kitchens in Bamenda, Douala, and across Cameroon. Fast delivery, live tracking, and cashless payment with EataLyft.',
    keywords: ['food delivery Cameroon', 'order food Bamenda', 'restaurant delivery Douala', 'livraison nourriture Cameroun', 'food app Cameroon', 'EataLyft food', 'fast food delivery Bamenda', 'online food order Cameroon', 'cuisine delivery Yaoundé', 'restaurant near me Cameroon'],
    canonical: `${BASE_URL}/food`,
  },
  parcel: {
    title: 'Parcel & Package Delivery Cameroon | Same-Day Logistics – EataLyft',
    description: 'Send parcels, packages, and business deliveries across Cameroon with same-day logistics. Track your shipment in real-time with EataLyft Parcel.',
    keywords: ['parcel delivery Cameroon', 'package delivery Bamenda', 'same day delivery Cameroon', 'courier service Cameroon', 'send parcel Douala', 'EataLyft parcel', 'logistics app Cameroon', 'business delivery Cameroon', 'express delivery Bamenda', 'livraison colis Cameroun'],
    canonical: `${BASE_URL}/parcel`,
  },
  bus: {
    title: 'Book Bus Tickets Online in Cameroon | Inter-City Travel – EataLyft',
    description: 'Book inter-city and regional bus tickets instantly from your phone. Travel comfortably across Cameroon with EataLyft Bus — Bamenda, Douala, Yaoundé, and more.',
    keywords: ['bus ticket Cameroon', 'book bus online Cameroon', 'inter-city bus Bamenda', 'bus travel Douala', 'coach ticket Cameroon', 'EataLyft bus', 'transport en commun Cameroun', 'voyager en bus Cameroun', 'billet de bus Cameroun', 'bus Yaoundé Bamenda'],
    canonical: `${BASE_URL}/bus`,
  },
  handyman: {
    title: 'Hire a Handyman in Cameroon | Plumbers, Electricians & More – EataLyft',
    description: 'Book verified plumbers, electricians, painters, and skilled tradespeople on-demand across Cameroon. Fast, reliable home services with EataLyft Handyman.',
    keywords: ['handyman Cameroon', 'plumber Bamenda', 'electrician Douala', 'home repair Cameroon', 'hire skilled worker Cameroon', 'EataLyft handyman', 'artisan Cameroun', 'réparateur Bamenda', 'maçon Cameroun', 'home services Cameroon'],
    canonical: `${BASE_URL}/handyman`,
  },
  nanny: {
    title: 'Find a Trusted Nanny in Cameroon | Childcare Services – EataLyft',
    description: 'Connect with certified nannies and caregivers for reliable, professional childcare across Cameroon. Background-checked, trusted, and available on-demand with EataLyft Nanny.',
    keywords: ['nanny Cameroon', 'childcare Bamenda', 'babysitter Douala', 'caregiver Cameroon', 'nanny service Yaoundé', 'EataLyft nanny', 'garde d enfant Cameroun', 'nounou Bamenda', 'babysitter Cameroun', 'childcare services Cameroon'],
    canonical: `${BASE_URL}/nanny`,
  },
  services: {
    title: 'All Services | Rides, Food, Parcels & More – EataLyft Cameroon',
    description: 'Discover all EataLyft services in one place — ride-hailing, food delivery, parcel logistics, bus booking, handyman, nanny, and travel services across Cameroon.',
    keywords: ['EataLyft services', 'super app Cameroon', 'all services Cameroon', 'ride food parcel Cameroon', 'on-demand services Bamenda', 'lifestyle app Cameroon', 'mobility services Douala', 'platform services Cameroon', 'smart services Cameroon', 'EataLyft platform'],
    canonical: `${BASE_URL}/services`,
  },
  contact: {
    title: 'Contact EataLyft | Support & Help Center – Cameroon',
    description: 'Get in touch with EataLyft support. We are available 24/7 for help with rides, food orders, deliveries, and all services across Cameroon.',
    keywords: ['EataLyft contact', 'EataLyft support', 'EataLyft help', 'contact EataLyft Cameroon', 'customer service Bamenda', 'support app Cameroon', 'EataLyft phone number', 'contact service livraison Cameroun'],
    canonical: `${BASE_URL}/contact`,
  },
  faq: {
    title: 'Frequently Asked Questions | EataLyft Help – Cameroon',
    description: 'Find answers to the most common questions about EataLyft — rides, food delivery, parcel logistics, payments, driver registration, and more.',
    keywords: ['EataLyft FAQ', 'EataLyft questions', 'how does EataLyft work', 'EataLyft help Cameroon', 'ride hailing FAQ Cameroon', 'food delivery FAQ Bamenda', 'EataLyft payment methods', 'join EataLyft driver'],
    canonical: `${BASE_URL}/faq`,
  },
  track: {
    title: 'Track Your Order or Ride | Live GPS Tracking – EataLyft',
    description: 'Track your EataLyft ride, food order, or parcel delivery in real-time with live GPS. Stay informed every step of the way.',
    keywords: ['track order Cameroon', 'live tracking EataLyft', 'track parcel Cameroon', 'GPS tracking Bamenda', 'follow my order Cameroon', 'real time tracking app', 'track ride Cameroon', 'suivi commande Cameroun'],
    canonical: `${BASE_URL}/track`,
  },
  travel: {
    title: 'Book Flights & Hotels in Cameroon | Travel Services – EataLyft',
    description: 'Plan your trip with EataLyft Travel. Book flights, hotels, and travel packages across Cameroon and beyond — all in one app.',
    keywords: ['travel Cameroon', 'book flight Cameroon', 'hotel booking Bamenda', 'travel app Cameroon', 'flight ticket Douala', 'EataLyft travel', 'hôtel Cameroun', 'voyage Cameroun', 'flight Yaoundé', 'travel package Cameroon'],
    canonical: `${BASE_URL}/travel`,
  },
  blog: {
    title: 'Blog | News, Tips & Stories from Cameroon – EataLyft',
    description: 'Read the latest news, tips, and stories from EataLyft — covering transport, food delivery, logistics, tech, and life across Cameroon.',
    keywords: ['EataLyft blog', 'Cameroon transport news', 'delivery tips Cameroon', 'ride hailing news', 'EataLyft stories', 'Cameroon tech news', 'food delivery blog Cameroon', 'logistics Cameroon blog'],
    canonical: `${BASE_URL}/blog`,
  },
  login: {
    title: 'Sign In to EataLyft | Access Your Account – Cameroon',
    description: 'Sign in to your EataLyft account to book rides, order food, send parcels, and access all services across Cameroon.',
    keywords: ['EataLyft login', 'sign in EataLyft', 'EataLyft account Cameroon', 'connexion EataLyft'],
    canonical: `${BASE_URL}/user/login`,
    noindex: true,
  },
  signup: {
    title: 'Create an EataLyft Account | Join Cameroon\'s Super App',
    description: 'Sign up for EataLyft and get access to ride-hailing, food delivery, parcel logistics, and smart services across Cameroon. Free to join.',
    keywords: ['EataLyft signup', 'register EataLyft', 'join EataLyft Cameroon', 'create account EataLyft', 'inscription EataLyft'],
    canonical: `${BASE_URL}/user/signup`,
    noindex: true,
  },
  launch: {
    title: 'EataLyft is Launching | Be the First in Cameroon',
    description: "EataLyft's super app is launching across Cameroon. Join the waitlist and be the first to experience the future of mobility, food delivery, and smart services.",
    keywords: ['EataLyft launch', 'EataLyft waitlist', 'new app Cameroon', 'super app launch Cameroon', 'EataLyft coming soon'],
    canonical: `${BASE_URL}/launch`,
  },
  forgot_password: {
    title: 'Reset Your Password | EataLyft Account Recovery',
    description: 'Forgot your EataLyft password? Reset it quickly and securely to regain access to rides, food delivery, and all EataLyft services.',
    keywords: ['EataLyft forgot password', 'reset password EataLyft', 'EataLyft account recovery', 'recuperer compte EataLyft'],
    canonical: `${BASE_URL}/forgot-password`,
    noindex: true,
  },
  hotels: {
    title: 'Book Hotels in Cameroon | Find the Best Stays – EataLyft',
    description: 'Browse and book the best hotels, guesthouses, and lodges across Cameroon. Great rates, instant confirmation, and verified properties with EataLyft.',
    keywords: ['hotels Cameroon', 'book hotel Bamenda', 'hotel Douala', 'guesthouse Cameroon', 'lodging Yaoundé', 'EataLyft hotels', 'hôtel Cameroun', 'réservation hôtel Cameroun', 'cheap hotel Cameroon', 'hotel near me Cameroon'],
    canonical: `${BASE_URL}/hotels`,
  },
  terms: {
    title: 'Terms of Service | EataLyft – Cameroon',
    description: 'Read the EataLyft terms of service — the rules, rights, and responsibilities that govern your use of our platform across Cameroon.',
    keywords: ['EataLyft terms', 'terms of service EataLyft', 'EataLyft conditions', 'conditions utilisation EataLyft'],
    canonical: `${BASE_URL}/terms`,
  },
  privacy: {
    title: 'Privacy Policy | EataLyft – Cameroon',
    description: 'Learn how EataLyft collects, uses, and protects your personal data. Your privacy is our priority across all services in Cameroon.',
    keywords: ['EataLyft privacy policy', 'data protection EataLyft', 'vie privée EataLyft Cameroun', 'EataLyft GDPR'],
    canonical: `${BASE_URL}/privacy`,
  },
  cookie_policy: {
    title: 'Cookie Policy | EataLyft – Cameroon',
    description: 'Understand how EataLyft uses cookies to improve your experience across our platform.',
    keywords: ['EataLyft cookie policy', 'cookies EataLyft', 'politique cookies EataLyft'],
    canonical: `${BASE_URL}/cookie-policy`,
  },

  // ══════════════════════════════════════════════════════════
  // NEW PUBLIC VERTICALS
  // ══════════════════════════════════════════════════════════
  home: {
    title: "EataLyft – Cameroon's Super App for Rides, Food & More",
    description: 'Book buses, find hotel stays, request home services, coordinate Agent fulfillment, and pay securely in XAF — all in one Cameroon super app.',
    keywords: ['EataLyft', 'Cameroon super app', 'bus booking Cameroon', 'hotel booking Cameroon', 'handyman Bamenda', 'EataPay XAF', 'transport Cameroon'],
    canonical: `${BASE_URL}/`,
  },
  payments: {
    title: 'EataPay Mobile Money & Wallet Payments | Cameroon – EataLyft',
    description: 'Learn how EataPay powers secure XAF payments, wallet transfers, MTN MoMo and Orange Money gateways, and international corridors across EataLyft.',
    keywords: ['EataPay', 'mobile money payments Cameroon', 'wallet transfers Cameroon', 'MTN MoMo EataLyft', 'Orange Money Cameroon', 'secure payments XAF'],
    canonical: `${BASE_URL}/payments`,
  },
  gift_cards: {
    title: 'Buy Gift Cards in Cameroon | Netflix, Steam, Amazon & More – EataLyft',
    description: 'Buy digital gift cards for Netflix, Steam, Amazon, and more in Cameroon. Instant delivery, secure checkout, and XAF payment with EataPay.',
    keywords: ['gift cards Cameroon', 'buy Netflix gift card Cameroon', 'Steam gift card Cameroon', 'Amazon gift card Cameroon', 'digital gift cards', 'EataLyft gift cards'],
    canonical: `${BASE_URL}/gift-cards`,
  },
  esim: {
    title: 'Buy eSIM & Data Plans in Cameroon | Connect Anywhere – EataLyft',
    description: 'Buy travel eSIMs and data plans online for Cameroon — instant activation, reliable coverage, and simple XAF checkout with EataPay.',
    keywords: ['eSIM Cameroon', 'travel eSIM Cameroon', 'data plan Cameroon', 'buy eSIM online', 'eSIM for travel', 'EataLyft eSIM'],
    canonical: `${BASE_URL}/esim`,
  },
  games: {
    title: 'Games & Rewards | EataLyft Loyalty in Cameroon',
    description: 'EataLyft loyalty and engagement rewards, designed without wagering or cash-out mechanics. Earn points and streaks across your EataLyft services.',
    keywords: ['EataLyft games', 'loyalty rewards Cameroon', 'EataLyft points', 'scratchers Cameroon', 'free to play rewards', 'EataLyft rewards'],
    canonical: `${BASE_URL}/games`,
  },
  offers: {
    title: 'Offers & Promotions in Cameroon | Save with EataLyft – Eatalyft',
    description: 'Discover active EataLyft offers and promotions on rides, food delivery, bus tickets, hotels, parcels, and gift cards across Cameroon.',
    keywords: ['EataLyft offers', 'promotions Cameroon', 'discount codes Cameroon', 'ride deals Douala', 'food deal Bamenda', 'bus offer Cameroon'],
    canonical: `${BASE_URL}/offers`,
  },
  status: {
    title: 'EataLyft Service Status | Live Platform Health – Cameroon',
    description: 'Check live status and incident updates for EataLyft services — rides, food, parcels, buses, payments, and home services across Cameroon.',
    keywords: ['EataLyft status', 'service status Cameroon', 'EataLyft uptime', 'platform health', 'incidents EataLyft'],
    canonical: `${BASE_URL}/status`,
  },
  galleries: {
    title: 'EataLyft Photo Gallery | See Our Services in Action – Cameroon',
    description: 'See how EataLyft helps customers and partners move from request to completed service — hotels, agent fulfillment, and on-demand home repair.',
    keywords: ['EataLyft gallery', 'photo gallery Cameroon', 'EataLyft services photos', 'hotel stays Cameroon'],
    canonical: `${BASE_URL}/gallery`,
  },
  realty: {
    title: 'Homes & Realty in Cameroon | Browse Properties – EataLyft',
    description: 'Browse homes, apartments, and real estate listings across Cameroon. Explore verified properties and connect with trusted listings on EataLyft Realty.',
    keywords: ['real estate Cameroon', 'homes and realty Cameroon', 'browse properties Cameroon', 'apartments Bamenda', 'houses Douala', 'EataLyft realty'],
    canonical: `${BASE_URL}/realty`,
  },
  about: {
    title: 'About EataLyft | Our Story & Mission – Cameroon',
    description: 'Learn about EataLyft — Cameroon\'s integrated smart mobility and services platform. Our story, values, and mission to move Cameroon forward.',
    keywords: ['about EataLyft', 'EataLyft story', 'who is EataLyft', 'EataLyft mission', 'Cameroon tech company'],
    canonical: `${BASE_URL}/about`,
  },

  // ══════════════════════════════════════════════════════════
  // SERVICE SUB-PAGES  (/services/*)
  // ══════════════════════════════════════════════════════════
  services_ride: {
    title: 'EataLyft Ride | Affordable Ride-Hailing Across Cameroon',
    description: 'Book safe, fast, and affordable rides across Cameroon. Moto-taxi, regular cars, and VIP vehicles available 24/7 in Bamenda, Douala, Yaoundé and beyond.',
    keywords: ['ride service Cameroon', 'moto taxi service Bamenda', 'taxi booking Cameroon', 'ride hailing service Douala', 'EataLyft ride service', 'VTC Cameroun', 'transport Bamenda'],
    canonical: `${BASE_URL}/services/ride`,
  },
  services_food: {
    title: 'EataLyft Food | Restaurant & Food Delivery Across Cameroon',
    description: 'Order from hundreds of restaurants and local kitchens. Fast, reliable food delivery across Cameroon with live order tracking and Mobile Money payments.',
    keywords: ['food delivery service Cameroon', 'restaurant service Bamenda', 'livraison repas Cameroun', 'EataLyft food service', 'order meal Douala', 'cuisine livraison Yaoundé'],
    canonical: `${BASE_URL}/services/food`,
  },
  services_parcel: {
    title: 'EataLyft Parcel | Same-Day Package Delivery in Cameroon',
    description: 'Fast, tracked parcel and package delivery for individuals and businesses. Same-day logistics service across all major cities in Cameroon.',
    keywords: ['parcel service Cameroon', 'courier service Bamenda', 'package delivery service Douala', 'EataLyft parcel service', 'express courier Cameroon', 'livraison colis service Cameroun'],
    canonical: `${BASE_URL}/services/parcel`,
  },
  services_bus: {
    title: 'EataLyft Bus | Book Inter-City Bus Tickets Online in Cameroon',
    description: 'Book bus tickets for travel between all major cities in Cameroon — Bamenda, Douala, Yaoundé, Buea, Bafoussam, and more. Instant booking from your phone.',
    keywords: ['bus booking service Cameroon', 'inter-city bus service Bamenda', 'billet bus service Cameroun', 'EataLyft bus service', 'travel by bus Cameroon', 'voyage interurbain Cameroun'],
    canonical: `${BASE_URL}/services/bus`,
  },
  services_handyman: {
    title: 'EataLyft Handyman | On-Demand Home Services in Cameroon',
    description: 'Book trusted plumbers, electricians, carpenters, and all home service professionals. Verified, background-checked handymen available across Cameroon.',
    keywords: ['handyman service Cameroon', 'plumber service Bamenda', 'electrician service Douala', 'home repair service Cameroon', 'artisan service Cameroun', 'EataLyft handyman service'],
    canonical: `${BASE_URL}/services/handyman`,
  },
  services_nanny: {
    title: 'EataLyft Nanny | Trusted Childcare Services in Cameroon',
    description: 'Connect with certified, background-checked nannies and caregivers for professional childcare across Cameroon. Safe, reliable, and available on-demand.',
    keywords: ['nanny service Cameroon', 'childcare service Bamenda', 'babysitter service Douala', 'caregiver service Cameroon', 'EataLyft nanny service', 'garde enfant service Cameroun'],
    canonical: `${BASE_URL}/services/nanny`,
  },
  services_hotel: {
    title: 'EataLyft Hotels | Book & Manage Hotel Rooms in Cameroon',
    description: 'Discover and book verified hotels, guesthouses, and lodges across Cameroon. Secure online booking with instant confirmation.',
    keywords: ['hotel booking service Cameroon', 'book room Bamenda', 'lodging service Cameroon', 'hotel service Douala', 'EataLyft hotel service', 'hébergement Cameroun'],
    canonical: `${BASE_URL}/services/hotel`,
  },
  services_travel: {
    title: 'EataLyft Travel | Flights, Hotels & Trips in Cameroon',
    description: 'Book flights, hotels, and complete travel packages across Cameroon and beyond. Plan your perfect trip with EataLyft Travel.',
    keywords: ['travel service Cameroon', 'flight booking Cameroon', 'travel package Cameroon', 'EataLyft travel service', 'holiday Cameroon', 'voyage service Cameroun'],
    canonical: `${BASE_URL}/services/travel`,
  },
  services_rentals: {
    title: 'EataLyft Rentals | Rent Cars & Vehicles in Cameroon',
    description: 'Rent cars, bikes, and vehicles for any occasion across Cameroon. Flexible rental options with secure booking and easy pickup.',
    keywords: ['vehicle rental Cameroon', 'car rental Bamenda', 'rent a car Douala', 'EataLyft rentals service', 'location voiture Cameroun', 'bike rental Cameroon'],
    canonical: `${BASE_URL}/services/rentals`,
  },

  // ══════════════════════════════════════════════════════════
  // DRIVER  (/driver/*)
  // ══════════════════════════════════════════════════════════
  driver_login: {
    title: 'Driver Login | EataLyft Pilot Terminal – Cameroon',
    description: 'Sign in to the EataLyft Driver portal. Access your ride requests, earnings, trip history, and driver profile across Cameroon.',
    keywords: ['EataLyft driver login', 'driver portal EataLyft', 'chauffeur connexion EataLyft', 'pilot terminal EataLyft', 'driver sign in Cameroon', 'EataLyft chauffeur Cameroon'],
    canonical: `${BASE_URL}/driver/login`,
    noindex: true,
  },
  driver_signup: {
    title: 'Become an EataLyft Driver | Register & Earn in Cameroon',
    description: 'Join EataLyft as a driver and earn money on your own schedule. Register your vehicle, complete verification, and start accepting ride requests across Cameroon.',
    keywords: ['become EataLyft driver', 'driver registration Cameroon', 'EataLyft driver signup', 'earn driving Cameroon', 'chauffeur inscription EataLyft', 'driver job Bamenda', 'taxi driver Cameroon', 'VTC driver Douala', 'moto taxi register Cameroon', 'driver app Cameroon'],
    canonical: `${BASE_URL}/driver/signup`,
    noindex: true,
  },

  // ══════════════════════════════════════════════════════════
  // VENDOR / RESTAURANT  (/vendor/*)
  // ══════════════════════════════════════════════════════════
  vendor_login: {
    title: 'Restaurant & Vendor Login | EataLyft Merchant Portal – Cameroon',
    description: 'Sign in to your EataLyft Vendor account. Manage your menu, orders, payouts, and restaurant profile from one dashboard.',
    keywords: ['EataLyft vendor login', 'restaurant portal EataLyft', 'vendor sign in Cameroon', 'merchant login EataLyft', 'restaurant login Cameroon', 'commerçant connexion EataLyft'],
    canonical: `${BASE_URL}/vendor/login`,
    noindex: true,
  },
  vendor_signup: {
    title: 'List Your Restaurant on EataLyft | Vendor Registration – Cameroon',
    description: 'Register your restaurant or food business on EataLyft. Reach thousands of hungry customers across Bamenda, Douala, and all of Cameroon.',
    keywords: ['list restaurant EataLyft', 'vendor registration Cameroon', 'restaurant signup EataLyft', 'sell food online Cameroon', 'restaurant partenaire EataLyft', 'EataLyft merchant Cameroon', 'food vendor Bamenda', 'restaurant app Douala', 'become vendor EataLyft', 'restaurant en ligne Cameroun'],
    canonical: `${BASE_URL}/vendor/signup`,
    noindex: true,
  },

  // ══════════════════════════════════════════════════════════
  // DELIVERY AGENT  (/agent/*)
  // ══════════════════════════════════════════════════════════
  agent_login: {
    title: 'Delivery Agent Login | EataLyft Mission Radar – Cameroon',
    description: 'Sign in to your EataLyft Delivery Agent account. Accept delivery tasks, track earnings, and manage your missions across Cameroon.',
    keywords: ['EataLyft agent login', 'delivery agent portal EataLyft', 'livreur connexion EataLyft', 'agent sign in Cameroon', 'delivery login Cameroon', 'EataLyft livreur Cameroon'],
    canonical: `${BASE_URL}/agent/login`,
    noindex: true,
  },
  signup_delivery: {
    title: 'Become an EataLyft Delivery Agent | Register & Earn – Cameroon',
    description: 'Join EataLyft as a delivery agent. Accept food, parcel, and ride missions. Flexible hours, fast payouts, and work across Bamenda, Douala, and all of Cameroon.',
    keywords: ['delivery agent EataLyft', 'livreur inscription EataLyft', 'become delivery agent Cameroon', 'EataLyft agent signup', 'delivery job Bamenda', 'courier registration Cameroon', 'agent livraison Cameroun', 'earn delivery Cameroon', 'rider registration EataLyft', 'logisticien Cameroun'],
    canonical: `${BASE_URL}/signup/delivery`,
    noindex: true,
  },

  // ══════════════════════════════════════════════════════════
  // REALTOR  (/realtor/*)
  // ══════════════════════════════════════════════════════════
  realtor_login: {
    title: 'Realtor Login | EataLyft Realty Workspace – Cameroon',
    description: 'Sign in to your EataLyft Realtor workspace. Manage listings, answer inquiries, host viewings, and track your verified rating.',
    keywords: ['EataLyft realtor login', 'agent immobilier connexion', 'realtor portal Cameroon', 'realty workspace login EataLyft'],
    canonical: `${BASE_URL}/realtor/login`,
    noindex: true,
  },
  realtor_home: {
    title: 'EataLyft Realty for Realtors | List Properties – Cameroon',
    description: 'Join EataLyft Realty as a realtor. Publish verified listings, receive inquiries instantly, schedule viewings, and build your rating across Cameroon.',
    keywords: ['realtor EataLyft', 'list property Cameroon', 'agent immobilier Cameroun', 'publish listing Douala', 'real estate partner EataLyft'],
    canonical: `${BASE_URL}/realtor`,
    noindex: false,
  },

  // ══════════════════════════════════════════════════════════
  // BUS AGENCY  (/signup/agency)
  // ══════════════════════════════════════════════════════════
  signup_agency: {
    title: 'Register Your Bus Agency on EataLyft | Partner with Us – Cameroon',
    description: 'Partner with EataLyft to sell your bus tickets online. List routes, manage fleets, and reach passengers across all of Cameroon through our platform.',
    keywords: ['bus agency EataLyft', 'register bus company Cameroon', 'agence bus EataLyft', 'partner bus agency Cameroon', 'sell bus tickets online Cameroon', 'transport agency registration Cameroon', 'compagnie transport Cameroun EataLyft', 'bus operator Cameroon', 'inter-city agency Cameroon', 'voyageur agence Cameroun'],
    canonical: `${BASE_URL}/signup/agency`,
    noindex: true,
  },

  // ══════════════════════════════════════════════════════════
  // HANDYMAN  (/login/handyman, /signup/handyman)
  // ══════════════════════════════════════════════════════════
  handyman_login: {
    title: 'Handyman Login | EataLyft Professional Portal – Cameroon',
    description: 'Sign in to your EataLyft Handyman account. View job requests, manage your profile, and track your earnings from your professional dashboard.',
    keywords: ['EataLyft handyman login', 'artisan connexion EataLyft', 'handyman portal Cameroon', 'professional login EataLyft', 'plumber login Cameroon', 'electrician login EataLyft'],
    canonical: `${BASE_URL}/login/handyman`,
    noindex: true,
  },
  signup_handyman: {
    title: 'Become an EataLyft Handyman | Register as a Professional – Cameroon',
    description: 'Join EataLyft as a handyman and grow your client base. Register as a plumber, electrician, painter, or any skilled tradesperson and receive job requests across Cameroon.',
    keywords: ['become handyman EataLyft', 'artisan inscription EataLyft', 'plumber registration Cameroon', 'electrician signup Cameroon', 'EataLyft handyman register', 'skilled worker Cameroon', 'professional services signup Cameroon', 'technicien inscription EataLyft', 'handyman job Bamenda', 'artisan Douala EataLyft'],
    canonical: `${BASE_URL}/signup/handyman`,
    noindex: true,
  },

  // ══════════════════════════════════════════════════════════
  // NANNY  (/login/nanny, /signup/nanny)
  // ══════════════════════════════════════════════════════════
  nanny_login: {
    title: 'Nanny Login | EataLyft Caregiver Portal – Cameroon',
    description: 'Sign in to your EataLyft Nanny account. View childcare requests, manage your schedule, and track your earnings through your professional portal.',
    keywords: ['EataLyft nanny login', 'nounou connexion EataLyft', 'caregiver portal Cameroon', 'nanny sign in EataLyft', 'childcare login Cameroon', 'garde enfant connexion EataLyft'],
    canonical: `${BASE_URL}/login/nanny`,
    noindex: true,
  },
  signup_nanny: {
    title: 'Become an EataLyft Nanny | Register as a Caregiver – Cameroon',
    description: 'Join EataLyft as a professional nanny or caregiver. Get background-checked, build your profile, and connect with families across Bamenda, Douala, and all of Cameroon.',
    keywords: ['become nanny EataLyft', 'caregiver registration Cameroon', 'nanny signup EataLyft', 'babysitter inscription Cameroon', 'EataLyft nanny register', 'childcare professional Cameroon', 'nounou inscription EataLyft', 'garde enfant Cameroun inscription', 'nanny job Bamenda', 'caregiver Douala EataLyft'],
    canonical: `${BASE_URL}/signup/nanny`,
    noindex: true,
  },

  // ══════════════════════════════════════════════════════════
  // HOTEL MANAGER  (/login/hotel, /signup/hotel)
  // ══════════════════════════════════════════════════════════
  hotel_login: {
    title: 'Hotel Manager Login | EataLyft Hospitality Portal – Cameroon',
    description: 'Sign in to your EataLyft Hotel Manager account. Manage rooms, bookings, reviews, and revenue for your property across Cameroon.',
    keywords: ['EataLyft hotel login', 'hotel manager portal EataLyft', 'gestionnaire hôtel EataLyft', 'hotel sign in Cameroon', 'property manager login EataLyft', 'hôtelier connexion Cameroun'],
    canonical: `${BASE_URL}/login/hotel`,
    noindex: true,
  },
  signup_hotel: {
    title: 'List Your Hotel on EataLyft | Hotel Registration – Cameroon',
    description: 'Register your hotel, guesthouse, or lodge on EataLyft. Reach thousands of travellers across Cameroon and grow your bookings with our platform.',
    keywords: ['list hotel EataLyft', 'hotel registration Cameroon', 'hôtel inscription EataLyft', 'guesthouse registration Cameroon', 'EataLyft hotel partner', 'hotel partner Cameroon', 'become hotel partner EataLyft', 'hôtelier Cameroun EataLyft', 'lodge registration Cameroon', 'property listing EataLyft'],
    canonical: `${BASE_URL}/signup/hotel`,
    noindex: true,
  },

  // ══════════════════════════════════════════════════════════
  // INFLUENCER  (/signup/influencer)
  // ══════════════════════════════════════════════════════════
  signup_influencer: {
    title: 'Join EataLyft as an Influencer | Creator Program – Cameroon',
    description: 'Join the EataLyft Influencer Program. Promote services, earn commissions, and grow your audience as a brand partner in Cameroon.',
    keywords: ['EataLyft influencer', 'influencer program Cameroon', 'brand partner EataLyft', 'creator program Cameroon', 'earn as influencer Cameroon', 'EataLyft ambassador Cameroon', 'influenceur Cameroun EataLyft', 'partenaire marque Cameroun', 'social media partner EataLyft', 'influencer registration Cameroon'],
    canonical: `${BASE_URL}/signup/influencer`,
    noindex: true,
  },

  // ══════════════════════════════════════════════════════════
  // DISPATCHER  (/signup/dispatch)
  // ══════════════════════════════════════════════════════════
  signup_dispatch: {
    title: 'Join EataLyft as a Dispatcher | Operations Team – Cameroon',
    description: 'Apply to join the EataLyft operations and dispatch team. Help coordinate rides, deliveries, and logistics across Cameroon.',
    keywords: ['EataLyft dispatcher', 'dispatch team Cameroon', 'operations role EataLyft', 'dispatcher signup Cameroon', 'EataLyft operations Cameroon', 'coordinateur livraison Cameroun'],
    canonical: `${BASE_URL}/signup/dispatch`,
    noindex: true,
  },

  // ══════════════════════════════════════════════════════════
  // CREATOR  (/creator/signup)
  // ══════════════════════════════════════════════════════════
  creator_signup: {
    title: 'Join EataLyft as a Creator | Content Creator Program – Cameroon',
    description: 'Register as an EataLyft content creator. Share your passion, promote services, and earn commissions through the EataLyft Creator Program in Cameroon.',
    keywords: ['EataLyft creator', 'content creator program Cameroon', 'creator signup EataLyft', 'créateur contenu Cameroun', 'EataLyft creator program', 'earn as creator Cameroon', 'brand deals Cameroon', 'influencer creator EataLyft'],
    canonical: `${BASE_URL}/creator/signup`,
    noindex: true,
  },
};

export function buildMetadata(key: PageSeoKey, overrides?: Partial<PageSeoConfig>): Metadata {
  const cfg = { ...PAGE_SEO[key], ...overrides };
  return {
    title: { absolute: cfg.title },
    description: cfg.description,
    keywords: cfg.keywords,
    alternates: {
      canonical: cfg.canonical,
      languages: {
        'en-CM': cfg.canonical,
        'fr-CM': cfg.canonical,
        'x-default': cfg.canonical,
      },
    },
    metadataBase: new URL(BASE_URL),
    robots: cfg.noindex
      ? { index: false, follow: false, googleBot: { index: false, follow: false } }
      : {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
            'max-video-preview': -1,
            'max-image-preview': 'large',
            'max-snippet': -1,
          },
        },
    openGraph: {
      type: (cfg.ogType as any) ?? 'website',
      locale: 'en_CM',
      alternateLocale: ['fr_CM'],
      url: cfg.canonical,
      siteName: SITE_NAME,
      title: cfg.title,
      description: cfg.description,
      ...(cfg.ogImage
        ? { images: [{ url: cfg.ogImage, width: 1200, height: 630, alt: `${SITE_NAME} – ${cfg.title}` }] }
        : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title: cfg.title,
      description: cfg.description,
      ...(cfg.ogImage ? { images: [cfg.ogImage] } : {}),
      creator: '@eatalyft',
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
        text: 'Visit eatalyft.cm/ride or open the EataLyft app, enter your pickup and destination, choose your vehicle type, and confirm. A driver will be assigned within seconds.',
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
        text: 'Go to the Food section at eatalyft.cm/food, browse restaurants near you, add items to your cart, and place your order. Pay with Mobile Money or cash.',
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
        text: 'Visit eatalyft.cm/driver/signup and complete the registration form. You will need a valid driving licence, vehicle documents, and to pass a background check.',
      },
    },
    {
      '@type': 'Question',
      name: 'Can I send a parcel with EataLyft?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Yes! EataLyft Parcel offers same-day package and document delivery across Cameroon with real-time GPS tracking. Visit eatalyft.cm/parcel.',
      },
    },
    {
      '@type': 'Question',
      name: 'How do I track my EataLyft order or ride?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Track your ride, food order, or parcel delivery in real-time from the EataLyft app or by visiting eatalyft.cm/track.',
      },
    },
    {
      '@type': 'Question',
      name: 'How do I list my restaurant on EataLyft?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Visit eatalyft.cm/vendor/signup to register your restaurant. Once approved, your menu will be visible to thousands of customers across Cameroon.',
      },
    },
    {
      '@type': 'Question',
      name: 'How do I become an EataLyft Handyman?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Register at eatalyft.cm/signup/handyman. Submit your trade credentials, pass a background check, and start receiving job requests from customers across Cameroon.',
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

const serviceBase = (key: string, name: string, serviceType: string, category: string, description: string) => ({
  '@type': 'Service',
  '@id': `${BASE_URL}/${key}#service`,
  name,
  serviceType,
  category,
  description,
  url: `${BASE_URL}/${key}`,
  provider: { '@id': `${BASE_URL}/#organization` },
  areaServed: { '@type': 'Country', name: 'Cameroon' },
  offers: { '@type': 'Offer', priceCurrency: 'XAF', availability: 'https://schema.org/InStock' },
});

export const SERVICE_SCHEMAS: Record<string, Record<string, unknown>> = {
  ride: serviceBase('ride', 'EataLyft Ride', 'Ride Hailing', 'Transportation', 'Affordable ride-hailing across Cameroon — book a motorbike, car, or VIP vehicle in seconds. Available 24/7 in Bamenda, Douala, and Yaoundé.'),
  food: serviceBase('food', 'EataLyft Food', 'Food Delivery', 'Food & Beverage', 'Order from top restaurants and local kitchens across Cameroon with fast delivery to your door.'),
  parcel: serviceBase('parcel', 'EataLyft Parcel', 'Parcel Delivery', 'Logistics', 'Same-day parcel and logistics delivery for individuals and businesses across Cameroon with real-time tracking.'),
  bus: serviceBase('bus', 'EataLyft Bus', 'Bus Booking', 'Transportation', 'Book inter-city and regional bus tickets from your phone across Cameroon — Bamenda, Douala, Yaoundé, and more.'),
  handyman: serviceBase('handyman', 'EataLyft Handyman', 'Home Services', 'Home & Garden', 'Book verified plumbers, electricians, painters, and other skilled tradespeople on-demand across Cameroon.'),
  nanny: serviceBase('nanny', 'EataLyft Nanny', 'Childcare', 'Personal Services', 'Connect with certified nannies and caregivers for reliable, professional childcare across Cameroon.'),
  travel: serviceBase('travel', 'EataLyft Travel', 'Travel Agency', 'Travel & Tourism', 'Book flights, hotels, and travel packages across Cameroon and beyond — all in one app.'),
  hotels: serviceBase('hotels', 'EataLyft Hotels', 'Hotel Booking', 'Travel & Tourism', 'Browse and book verified hotels, guesthouses, and lodges across Cameroon with instant confirmation.'),
  realty: serviceBase('realty', 'EataLyft Realty', 'Real Estate', 'Real Estate', 'Browse homes, apartments, and real estate listings across Cameroon and connect with trusted properties.'),
  payments: serviceBase('payments', 'EataPay', 'Payment Processing', 'Financial Services', 'Secure XAF payments, wallet transfers, MTN MoMo and Orange Money gateways, and international corridors with EataPay.'),
  gift_cards: serviceBase('gift-cards', 'EataLyft Gift Cards', 'Digital Gift Cards', 'Retail', 'Buy digital gift cards for Netflix, Steam, Amazon, and more in Cameroon with instant delivery via EataPay.'),
  esim: serviceBase('esim', 'EataLyft eSIM', 'Telecommunications', 'Telecommunications', 'Buy travel eSIMs and data plans online for Cameroon with instant activation and reliable coverage.'),
  games: serviceBase('games', 'EataLyft Games & Rewards', 'Loyalty Program', 'Entertainment', 'EataLyft loyalty and engagement rewards designed without wagering or cash-out mechanics.'),
};

export const serviceSchema = (key: string) => ({
  '@context': 'https://schema.org',
  ...(SERVICE_SCHEMAS[key] ?? { '@type': 'Service' }),
});
