/**
 * @fileOverview EataLyft — Public service marketing content (ONE source).
 *
 * The `{slug}-service` pages are generated from this map + services-config.ts.
 * Copy for bus/parcel/handyman/hotel/nanny is carried over verbatim from the
 * previous static pages so nothing regressed; the rest is derived from the
 * service registry.
 *
 * `heroImage` is optional: when absent the hero renders a brand gradient
 * instead of a photo (see ServiceOverview), so a service needs no image asset
 * to ship.
 */

import {
  Activity,
  Baby,
  BedDouble,
  Bus,
  CheckCircle2,
  ClipboardList,
  Compass,
  CreditCard,
  Gamepad2,
  Gift,
  Globe2,
  Hammer,
  Hotel,
  Package,
  PackageCheck,
  Percent,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Store,
  Ticket,
  Utensils,
  Wallet,
  Wrench,
} from 'lucide-react';
import type { ServiceFeature, ServiceStep } from '@/components/services/service-overview';
import { PlaceHolderImages } from '@/lib/placeholder-images';

export interface ServiceContent {
  eyebrow: string;
  title: string;
  accentTitle: string;
  description: string;
  heroImage?: string;
  /** Only used when `heroImage` is set. */
  heroAlt?: string;
  heroOverlayClass: string;
  primaryLabel: string;
  secondaryLabel?: string;
  secondaryHref?: string;
  features: ServiceFeature[];
  steps: ServiceStep[];
  partnerLabel: string;
  partnerText: string;
  partnerHref: string;
  partnerCta: string;
}

const OVERLAY = 'from-black via-black/80 to-primary/20';

function partner(role: string, text: string, href: string, cta: string) {
  return { partnerLabel: role, partnerText: text, partnerHref: href, partnerCta: cta };
}

export const SERVICE_CONTENT: Record<string, ServiceContent> = {
  bus: {
    eyebrow: 'Core travel service',
    title: 'Bus booking',
    accentTitle: 'made simple',
    description:
      'Book inter-city travel across Cameroon with trusted bus agencies, clear departure details, digital tickets, and secure XAF payment.',
    heroImage: '/images/services/bus-booking.jpg',
    heroAlt: 'Inter-city bus ready for travel',
    heroOverlayClass: OVERLAY,
    primaryLabel: 'Find a bus',
    secondaryLabel: 'Partner with us',
    secondaryHref: '/agency',
    features: [
      { title: 'Clear departures', description: 'Review trip times, agencies, routes, and available seats before you book.', icon: Activity },
      { title: 'Digital ticket', description: 'Keep your booking details and boarding information in one simple flow.', icon: Ticket },
      { title: 'Trusted agencies', description: 'Travel with partner agencies reviewed through the EataLyft network.', icon: ShieldCheck },
      { title: 'Connected routes', description: 'Discover inter-city corridors across Cameroon and plan with confidence.', icon: Globe2 },
    ],
    steps: [
      { number: '01', title: 'Choose your route', description: 'Select your origin, destination, date, agency, and available trip.' },
      { number: '02', title: 'Reserve your seat', description: 'Add passenger details and choose an available seat with clear seat states.' },
      { number: '03', title: 'Board with confidence', description: 'Pay through an available method and keep your digital ticket ready.' },
    ],
    ...partner('Bus agencies', 'List your routes, departures, seat inventory, and agency information so more customers can discover and book your service.', '/agency', 'Become a bus partner'),
  },

  parcel: {
    eyebrow: 'Agent fulfillment',
    title: 'Request and',
    accentTitle: 'fulfill with clarity',
    description:
      'Use the Agent network for delivery, shopping, and everyday requests through a request → assign → fulfill → confirm flow without driver-style live GPS matching.',
    heroImage: '/images/services/agent-delivery.jpg',
    heroAlt: 'Parcel prepared for Agent fulfillment',
    heroOverlayClass: OVERLAY,
    primaryLabel: 'Start an Agent request',
    secondaryLabel: 'Explore Agent shopping',
    secondaryHref: '/shop',
    features: [
      { title: 'Clear request brief', description: 'Describe what you need, where it should go, and the preferred timing.', icon: ClipboardList },
      { title: 'Agent assignment', description: 'An available Agent accepts the request and coordinates the fulfillment steps.', icon: Send },
      { title: 'Proof and confirmation', description: 'Keep handoff details visible and confirm completion when the request is done.', icon: CheckCircle2 },
      { title: 'Trusted custody', description: 'Use clear status updates and supported payment flows for each request.', icon: ShieldCheck },
    ],
    steps: [
      { number: '01', title: 'Create the request', description: 'Add the items, destination, contact details, and any special instructions.' },
      { number: '02', title: 'Assign an Agent', description: 'Review the request as it moves from assignment to active fulfillment.' },
      { number: '03', title: 'Confirm delivery', description: 'Review proof, confirm handoff, and keep the receipt in your service history.' },
    ],
    ...partner('Agent network', 'Join the Agent fulfillment network to help customers with delivery, shopping, and practical requests through a clear, accountable workflow.', '/agent/signup', 'Join as an Agent'),
  },
  ride: {
    eyebrow: 'Core mobility service',
    title: 'Ride hailing',
    accentTitle: 'made simple',
    description:
      'Book moto and car rides across town with upfront pricing, live driver tracking, and secure cashless payment.',
    heroOverlayClass: OVERLAY,
    primaryLabel: 'Book a ride',
    secondaryLabel: 'Drive with us',
    secondaryHref: '/driver/signup',
    features: [
      { title: 'Upfront pricing', description: 'See the exact fare before you confirm — no surprises, no haggling.', icon: CreditCard },
      { title: 'Live tracking', description: 'Watch your driver arrive in real time with clear pickup details.', icon: Activity },
      { title: 'Cashless payment', description: 'Pay securely through the app with EataPay or mobile money.', icon: Wallet },
      { title: 'Safety toolkit', description: 'Share your trip, verify your driver, and reach support anytime.', icon: ShieldCheck },
    ],
    steps: [
      { number: '01', title: 'Set your destination', description: 'Enter pickup and drop-off to see upfront pricing.' },
      { number: '02', title: 'Meet your driver', description: 'Match with a nearby verified driver in minutes.' },
      { number: '03', title: 'Ride and pay', description: 'Track the trip live and pay cashlessly on arrival.' },
    ],
    ...partner('Drivers', 'Earn on your schedule with transparent fares and instant payouts across Cameroon.', '/driver/signup', 'Drive with EataLyft'),
  },

  handyman: {
    eyebrow: 'Core home service',
    title: 'Handyman help',
    accentTitle: 'when you need it',
    description: 'Request trusted help for repairs and maintenance with clear service stages, verified professionals, and secure XAF settlement.',
    heroImage: '/images/services/handyman-repair.jpg',
    heroAlt: 'Handyman professional repairing a home fixture',
    heroOverlayClass: OVERLAY,
    primaryLabel: 'Request a handyman',
    secondaryLabel: 'Join as a professional',
    secondaryHref: '/handyman/signup',
    features: [
      { title: 'Verified professionals', description: 'Partner profiles are reviewed before they serve customers through the network.', icon: ShieldCheck },
      { title: 'Clear service scope', description: 'Share what needs attention and confirm the work requested before it begins.', icon: CheckCircle2 },
      { title: 'Practical skills', description: 'Find support across plumbing, electrical, carpentry, painting, and maintenance.', icon: Wrench },
      { title: 'Quality confirmation', description: 'Keep updates clear and confirm completion before a request is closed.', icon: Hammer },
    ],
    steps: [
      { number: '01', title: 'Describe the work', description: 'Choose a category, add the details, location, and preferred schedule.' },
      { number: '02', title: 'Assign a professional', description: 'Review the request and receive support from an available verified partner.' },
      { number: '03', title: 'Confirm the result', description: 'Complete the service, review the outcome, and settle through the supported flow.' },
    ],
    ...partner('Home-service professionals', 'Bring your repair and maintenance skills to customers who need dependable local support, with clear requests and transparent service stages.', '/handyman/signup', 'Join the handyman network'),
  },

  nanny: {
    eyebrow: 'Core home service',
    title: 'Nanny & care',
    accentTitle: 'you can trust',
    description: 'Find dependable home-care support for your family with reviewed profiles, clear service stages, and secure XAF settlement.',
    heroImage: '/images/services/nanny-care.jpg',
    heroAlt: 'Care professional supporting a family',
    heroOverlayClass: OVERLAY,
    primaryLabel: 'Find childcare support',
    secondaryLabel: 'Join as a caregiver',
    secondaryHref: '/nanny/signup',
    features: [
      { title: 'Reviewed profiles', description: 'Profiles and references are reviewed before they serve families through the network.', icon: ShieldCheck },
      { title: 'Flexible support', description: 'Arrange occasional or recurring help around your schedule and needs.', icon: Activity },
      { title: 'Safety first', description: 'Keep clear expectations and confirm details before care begins.', icon: CheckCircle2 },
      { title: 'Consistent updates', description: 'Stay informed and confirm each completed engagement.', icon: Baby },
    ],
    steps: [
      { number: '01', title: 'Share your needs', description: 'Describe the support required, the schedule, and any preferences.' },
      { number: '02', title: 'Meet a caregiver', description: 'Review available caregivers and confirm the right match for your family.' },
      { number: '03', title: 'Confirm the arrangement', description: 'Agree the schedule, keep updates clear, and settle through the supported flow.' },
    ],
    ...partner('Care professionals', 'Bring dependable childcare experience to families looking for trusted local support, with clear engagements and transparent stages.', '/nanny/signup', 'Join the care network'),
  },

  hotel: {
    eyebrow: 'Core travel service',
    title: 'Hotel stays',
    accentTitle: 'booked with ease',
    description: 'Find and book comfortable stays across Cameroon with clear room details, verified partners, and secure XAF payment.',
    heroImage: '/images/services/hotel-stay.jpg',
    heroAlt: 'Comfortable hotel room prepared for a guest',
    heroOverlayClass: OVERLAY,
    primaryLabel: 'Find a stay',
    secondaryLabel: 'List your property',
    secondaryHref: '/hotel/signup',
    features: [
      { title: 'Verified stays', description: 'Review partner properties with clear room details and amenities.', icon: ShieldCheck },
      { title: 'Clear availability', description: 'Check dates, room options, and total pricing before you book.', icon: BedDouble },
      { title: 'Flexible booking', description: 'Manage reservations and cancellations through one travel flow.', icon: Hotel },
      { title: 'Connected travel', description: 'Pair your stay with bus and Agent fulfillment in one network.', icon: Globe2 },
    ],
    steps: [
      { number: '01', title: 'Search your stay', description: 'Choose a destination, dates, and the amenities you need.' },
      { number: '02', title: 'Confirm the room', description: 'Review room options, total pricing, and cancellation terms.' },
      { number: '03', title: 'Travel ready', description: 'Pay through an available method and keep your reservation details to hand.' },
    ],
    ...partner('Property partners', 'List your rooms, availability, and rates so travellers across Cameroon can discover and book your property.', '/hotel/signup', 'Become a property partner'),
  },

  food: {
    eyebrow: 'Culinary network',
    title: 'Eatz',
    accentTitle: 'gourmet delivered',
    description:
      'Discover the finest kitchen nodes in your city. Our culinary network ensures meals are prepared with precision and delivered with thermal integrity.',
    heroImage: PlaceHolderImages.find((img) => img.id === 'restaurant-1')?.imageUrl,
    heroAlt: 'Gourmet meal prepared by a partner kitchen',
    heroOverlayClass: 'from-black via-emerald-950/90 to-emerald-900/40',
    primaryLabel: 'Explore kitchens',
    features: [
      { title: 'Verified partners', description: 'Every partner hub is reviewed for health and safety standards.', icon: ShieldCheck },
      { title: 'Real-time tracking', description: 'Track each order from kitchen preparation to your door.', icon: Activity },
      { title: 'Thermal integrity', description: 'Careful handling keeps food fresh throughout delivery.', icon: Utensils },
      { title: 'Rewards on every order', description: 'Accrue rewards on every culinary settlement.', icon: Sparkles },
    ],
    steps: [
      { number: '01', title: 'Choose your kitchen', description: 'Browse partner kitchens and the menus they offer.' },
      { number: '02', title: 'Place your order', description: 'Add your items and confirm your delivery details.' },
      { number: '03', title: 'Enjoy delivery', description: 'Track your order and confirm arrival at your door.' },
    ],
    ...partner('Restaurant partners', 'Reach customers across your city with a partner kitchen, clear menus, and supported delivery logistics.', '/vendor/signup', 'Become a restaurant partner'),
  },

  wallet: {
    eyebrow: 'Payments',
    title: 'EataPay',
    accentTitle: 'wallet',
    description: 'Pay, send, and settle securely in XAF with MTN MoMo, Orange Money, and your EataPay balance — in one trusted place.',
    heroOverlayClass: OVERLAY,
    primaryLabel: 'Open your wallet',
    features: [
      { title: 'Secure settlement', description: 'Pay for any service with a supported and verified payment method.', icon: ShieldCheck },
      { title: 'Send money', description: 'Send money to others through a clear, confirmed transfer flow.', icon: Send },
      { title: 'One balance', description: 'Track your balance, history, and payouts in one place.', icon: Wallet },
      { title: 'Mobile money', description: 'Top up and pay with MTN MoMo or Orange Money.', icon: Smartphone },
    ],
    steps: [
      { number: '01', title: 'Create your wallet', description: 'Set up your EataPay wallet with a verified account.' },
      { number: '02', title: 'Add funds', description: 'Top up with mobile money and confirm your balance.' },
      { number: '03', title: 'Pay and send', description: 'Pay for services and send money with clear confirmations.' },
    ],
    ...partner('Payment partners', 'Reach customers through a supported settlement network with clear payments and reconciliations.', '/contact', 'Talk to us'),
  },

  'money-transfer': {
    eyebrow: 'Payments',
    title: 'Send money',
    accentTitle: 'instantly',
    description: 'Send money instantly to anyone in Cameroon with low fees and clear delivery updates.',
    heroOverlayClass: OVERLAY,
    primaryLabel: 'Send money',
    features: [
      { title: 'Instant transfers', description: 'Send money and confirm delivery without waiting.', icon: Activity },
      { title: 'Low fees', description: 'Transparent pricing on every transfer you send.', icon: Percent },
      { title: 'Mobile networks', description: 'Send to MTN MoMo and Orange Money numbers.', icon: Smartphone },
      { title: 'Clear history', description: 'Review every transfer and its status in one history.', icon: ClipboardList },
    ],
    steps: [
      { number: '01', title: 'Add the recipient', description: 'Enter the recipient and the amount you want to send.' },
      { number: '02', title: 'Confirm payment', description: 'Choose your payment method and confirm the transfer.' },
      { number: '03', title: 'Delivery confirmed', description: 'Track the transfer and confirm when it is delivered.' },
    ],
    ...partner('Payment partners', 'Offer reliable settlement to customers who need instant, transparent transfers.', '/contact', 'Talk to us'),
  },


  games: {
    eyebrow: 'Rewards',
    title: 'Games &',
    accentTitle: 'rewards',
    description: 'Play casual games, climb the leaderboard, and earn rewards you can redeem across EataLyft services.',
    heroOverlayClass: OVERLAY,
    primaryLabel: 'Start playing',
    features: [
      { title: 'Casual games', description: 'Simple games you can enjoy in a few minutes.', icon: Gamepad2 },
      { title: 'Earn rewards', description: 'Collect points and redeem them for EataLyft services.', icon: Gift },
      { title: 'Leaderboard', description: 'See how you compare on the daily and all-time boards.', icon: Activity },
      { title: 'Fair play', description: 'Clear rules and honest scoring for every game.', icon: ShieldCheck },
    ],
    steps: [
      { number: '01', title: 'Pick a game', description: 'Choose from the games available in the arcade.' },
      { number: '02', title: 'Play and score', description: 'Complete a round and record your best score.' },
      { number: '03', title: 'Redeem rewards', description: 'Exchange your points for rewards across services.' },
    ],
    ...partner('Players', 'Join the arcade and collect rewards with every game you play.', '/contact', 'Get in touch'),

  },

  esim: {
    eyebrow: 'Connectivity',
    title: 'eSIM',
    accentTitle: 'connect instantly',
    description: 'Activate an eSIM in minutes and stay connected across Cameroon without swapping a physical SIM.',
    heroOverlayClass: OVERLAY,
    primaryLabel: 'Activate an eSIM',
    features: [
      { title: 'Instant activation', description: 'Set up your eSIM in minutes, no SIM card required.', icon: Smartphone },
      { title: 'Flexible plans', description: 'Choose the data plan that suits your trip.', icon: Package },
      { title: 'Multiple destinations', description: 'Stay connected at home and abroad with supported plans.', icon: Globe2 },
      { title: 'Simple management', description: 'Track and manage your plan from one place.', icon: Activity },
    ],
    steps: [
      { number: '01', title: 'Choose a plan', description: 'Select the data plan and coverage you need.' },
      { number: '02', title: 'Activate', description: 'Confirm your plan and activate your eSIM.' },
      { number: '03', title: 'Connect', description: 'Connect your device and start using data.' },
    ],
    ...partner('Connectivity partners', 'Offer supported eSIM plans to customers who travel and work online.', '/contact', 'Talk to us'),
  },

  'gift-cards': {
    eyebrow: 'Gifting',
    title: 'Gift cards',
    accentTitle: 'for any occasion',
    description: 'Send digital gift cards instantly for any occasion, redeemable across every EataLyft service.',
    heroOverlayClass: OVERLAY,
    primaryLabel: 'Send a gift card',
    features: [
      { title: 'Instant delivery', description: 'Send a digital gift card the moment you buy it.', icon: Activity },
      { title: 'Custom amounts', description: 'Choose the value you want to send.', icon: CreditCard },
      { title: 'Personal message', description: 'Add a personal note to your gift.', icon: Gift },
      { title: 'Redeem anywhere', description: 'Use it across every EataLyft service with no expiry.', icon: Compass },
    ],
    steps: [
      { number: '01', title: 'Choose a value', description: 'Select the amount and add a personal message.' },
      { number: '02', title: 'Send it', description: 'Confirm payment and deliver your gift card instantly.' },
      { number: '03', title: 'Redeem', description: 'The recipient redeems it against any EataLyft service.' },
    ],
    ...partner('Gifting partners', 'Offer gift cards to customers who want to share access to your services.', '/contact', 'Talk to us'),
  },
};