import { BedDouble, Car, Truck, Utensils, Wrench, Baby, Wallet, Bus, Send, ShoppingBag, Gamepad2 } from 'lucide-react';
type LucideIcon = typeof Car;

export type ModuleSlug =
  | 'lyftgo'
  | 'car_rentals'
  | 'delivery_logistics'
  | 'food_delivery'
  | 'lyftcare'
  | 'eatapay'
  | 'handyman'
  | 'bus_transit'
  | 'hotel_booking'
  | 'parcel_mail'
  | 'agent_delivery'
  | 'agent_shopping'
  | 'games_rewards'
  | 'driver_rides'
  | 'driver_food_delivery'
  | 'driver_parcel_delivery';

export interface ModuleDefinition {
  slug: ModuleSlug;
  name: string;
  description: string;
  icon: LucideIcon;
  color: string;
  bgColor: string;
  relatedPaths: string[];
  defaultActive?: boolean;
}

export const MODULE_DEFINITIONS: ModuleDefinition[] = [
  {
    slug: 'lyftgo',
    name: 'LyftGo',
    description: 'Ride-hailing service — book a driver instantly across the city.',
    icon: Car,
    color: 'text-blue-500',
    bgColor: 'bg-blue-500/10',
    relatedPaths: ['/rides', '/dashboard/rides'],
    defaultActive: false,
  },
  {
    slug: 'car_rentals',
    name: 'Car Rentals',
    description: 'Self-drive and chauffeur car rental bookings.',
    icon: Car,
    color: 'text-indigo-500',
    bgColor: 'bg-indigo-500/10',
    relatedPaths: ['/rentals'],
  },
  {
    slug: 'delivery_logistics',
    name: 'Delivery & Logistics',
    description: 'Same-day delivery and inter-city logistics network.',
    icon: Truck,
    color: 'text-orange-500',
    bgColor: 'bg-orange-500/10',
    relatedPaths: ['/delivery', '/logistics'],
  },
  {
    slug: 'food_delivery',
    name: 'Food Delivery',
    description: 'Eatz — order food from restaurants and track in real-time.',
    icon: Utensils,
    color: 'text-emerald-500',
    bgColor: 'bg-emerald-500/10',
    relatedPaths: ['/food', '/dashboard/food'],
    defaultActive: false,
  },
  {
    slug: 'lyftcare',
    name: 'LyftCare',
    description: 'Certified maid and nanny booking for home care services.',
    icon: Baby,
    color: 'text-pink-500',
    bgColor: 'bg-pink-500/10',
    relatedPaths: ['/nanny', '/lyftcare'],
  },
  {
    slug: 'eatapay',
    name: 'EataPay Wallet',
    description: 'Integrated digital wallet with MTN/Orange MoMo support.',
    icon: Wallet,
    color: 'text-green-500',
    bgColor: 'bg-green-500/10',
    relatedPaths: ['/wallet', '/dashboard/wallet'],
  },
  {
    slug: 'handyman',
    name: 'Handyman Services',
    description: 'FixHub — book certified technicians for home repairs.',
    icon: Wrench,
    color: 'text-yellow-500',
    bgColor: 'bg-yellow-500/10',
    relatedPaths: ['/handyman', '/fixhub'],
  },
  {
    slug: 'hotel_booking',
    name: 'Hotel Booking',
    description: 'Hotel discovery and booking for local and inter-city travel.',
    icon: BedDouble,
    color: 'text-indigo-500',
    bgColor: 'bg-indigo-500/10',
    relatedPaths: ['/hotel', '/hotels', '/travel/hotel'],
    defaultActive: true,
  },
  {
    slug: 'bus_transit',
    name: 'Bus / Transit Booking',
    description: 'Inter-city bus ticket booking and travel management.',
    icon: Bus,
    color: 'text-cyan-500',
    bgColor: 'bg-cyan-500/10',
    relatedPaths: ['/travel', '/bus', '/tickets'],
  },
  {
    slug: 'parcel_mail',
    name: 'Parcel & Mail Services',
    description: 'Legacy parcel module retained for historical records and Agent migration.',
    icon: Send,
    color: 'text-purple-500',
    bgColor: 'bg-purple-500/10',
    relatedPaths: ['/parcels', '/dashboard/parcels'],
    defaultActive: false,
  },
  {
    slug: 'agent_delivery',
    name: 'Agent Delivery',
    description: 'Request, assign, fulfill, and confirm delivery without driver-style matching.',
    icon: Send,
    color: 'text-orange-500',
    bgColor: 'bg-orange-500/10',
    relatedPaths: ['/parcel', '/agent/requests'],
    defaultActive: true,
  },
  {
    slug: 'agent_shopping',
    name: 'Agent Shopping',
    description: 'Shopping and essentials fulfilled through the Agent role.',
    icon: ShoppingBag,
    color: 'text-emerald-500',
    bgColor: 'bg-emerald-500/10',
    relatedPaths: ['/shop', '/agent/requests'],
    defaultActive: true,
  },
  {
    slug: 'games_rewards',
    name: 'Games & Rewards',
    description: 'Non-monetary loyalty, points, streaks, and reward redemption.',
    icon: Gamepad2,
    color: 'text-violet-500',
    bgColor: 'bg-violet-500/10',
    relatedPaths: ['/games'],
    defaultActive: false,
  },
  {
    slug: 'driver_rides',
    name: 'Driver Ride Fulfillment',
    description: 'Driver-based ride matching is paused; existing records remain intact.',
    icon: Car,
    color: 'text-blue-500',
    bgColor: 'bg-blue-500/10',
    relatedPaths: ['/ride', '/driver/dashboard'],
    defaultActive: false,
  },
  {
    slug: 'driver_food_delivery',
    name: 'Driver Food Fulfillment',
    description: 'Driver-based food delivery is paused while Agent fulfillment is defined.',
    icon: Utensils,
    color: 'text-emerald-500',
    bgColor: 'bg-emerald-500/10',
    relatedPaths: ['/food', '/driver/dashboard'],
    defaultActive: false,
  },
  {
    slug: 'driver_parcel_delivery',
    name: 'Driver Parcel Fulfillment',
    description: 'Driver-based parcel delivery is paused; Agent delivery remains available.',
    icon: Truck,
    color: 'text-purple-500',
    bgColor: 'bg-purple-500/10',
    relatedPaths: ['/parcel', '/driver/dashboard'],
    defaultActive: false,
  },
];

export function getModuleBySlug(slug: string): ModuleDefinition | undefined {
  return MODULE_DEFINITIONS.find(m => m.slug === slug);
}
