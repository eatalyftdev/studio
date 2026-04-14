import { Car, Truck, Utensils, Package, Wrench, Baby, Wallet, Bus, Send } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export type ModuleSlug =
  | 'lyftgo'
  | 'car_rentals'
  | 'delivery_logistics'
  | 'food_delivery'
  | 'lyftcare'
  | 'eatapay'
  | 'handyman'
  | 'bus_transit'
  | 'parcel_mail';

export interface ModuleDefinition {
  slug: ModuleSlug;
  name: string;
  description: string;
  icon: LucideIcon;
  color: string;
  bgColor: string;
  relatedPaths: string[];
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
    description: 'Door-to-door parcel pickup and mail delivery nationwide.',
    icon: Send,
    color: 'text-purple-500',
    bgColor: 'bg-purple-500/10',
    relatedPaths: ['/parcels', '/dashboard/parcels'],
  },
];

export function getModuleBySlug(slug: string): ModuleDefinition | undefined {
  return MODULE_DEFINITIONS.find(m => m.slug === slug);
}
