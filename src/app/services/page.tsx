'use client';

import Link from 'next/link';
import { useUser } from '@/firebase';
import LoadingSpinner from '@/components/loading-spinner';
import { useRouter } from 'next/navigation';
import {
  Car,
  Utensils,
  Package,
  Bus,
  Wrench,
  KeyRound,
  BedDouble,
  Ticket,
  Truck,
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import BottomNav from '@/components/bottom-nav';
import { Button } from '@/components/ui/button';

const services = [
  { icon: Car, title: 'Book a Ride', href: '/ride', description: 'Quick and reliable rides' },
  { icon: Utensils, title: 'Order Food', href: '/food', description: 'Your favorite meals delivered' },
  { icon: Package, title: 'Send Parcel', href: '/parcel', description: 'Send packages anywhere' },
  { icon: Bus, title: 'Book a Bus', href: '/bus', description: 'Book inter-city bus tickets' },
  { icon: Wrench, title: 'Find Handyman', href: '/handyman', description: 'On-demand home services' },
  { icon: KeyRound, title: 'Rentals', href: '#', description: 'Car and bike rentals' },
  { icon: BedDouble, title: 'Hotel Booking', href: '#', description: 'Find your perfect stay' },
  { icon: Ticket, title: 'Travel Tickets', href: '#', description: 'Flights and train tickets' },
  { icon: Truck, title: 'Logistics', href: '#', description: 'Supply chain solutions' },
];

function ServiceButton({ icon: Icon, label, href, description }: { icon: React.ElementType, label: string, href: string, description: string }) {
  return (
    <Button variant="outline" className="h-28 flex-col gap-2 text-center justify-center items-center" asChild>
      <Link href={href}>
        <Icon className="h-8 w-8 text-primary" />
        <div className="flex flex-col">
          <span className="text-sm font-semibold">{label}</span>
          <span className="text-xs text-muted-foreground">{description}</span>
        </div>
      </Link>
    </Button>
  );
}


export default function ServicesPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();

  if (isUserLoading) {
    return <LoadingSpinner />;
  }

  if (!user) {
    router.push('/login');
    return <LoadingSpinner />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <main className="flex-1 p-4 md:p-6 pb-24">
        <div className="container mx-auto">
          <h1 className="text-3xl font-bold font-headline mb-6">All Services</h1>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {services.map(service => (
                  <ServiceButton 
                      key={service.title} 
                      icon={service.icon} 
                      label={service.title} 
                      href={service.href}
                      description={service.description}
                  />
              ))}
          </div>
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
