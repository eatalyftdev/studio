'use client';

import Link from 'next/link';
import { useUser } from '@/firebase';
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
  Sparkles,
  Building,
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import BottomNav from '@/components/bottom-nav';
import { useEffect } from 'react';
import LoadingSpinner from '@/components/loading-spinner';

const services = [
  { icon: Car, title: 'Book a Ride', href: '/ride', description: 'Quick and reliable rides' },
  { icon: Utensils, title: 'Order Food', href: '/food', description: 'Your favorite meals delivered' },
  { icon: Package, title: 'Send Parcel', href: '/parcel', description: 'Send packages anywhere' },
  { icon: Bus, title: 'Book a Bus', href: '/bus', description: 'Book inter-city bus tickets' },
  { icon: Wrench, title: 'Find Handyman', href: '/handyman', description: 'On-demand home services' },
  { icon: Sparkles, title: 'Nanny/Cleaning', href: '/nanny', description: 'Reliable home help' },
  { icon: KeyRound, title: 'Rentals', href: '#', description: 'Car and bike rentals' },
  { icon: Building, title: 'Realty', href: '/realty', description: 'Find your next home' },
  { icon: Ticket, title: 'Travel Tickets', href: '/travel', description: 'Flights and train tickets' },
  { icon: Truck, title: 'Logistics', href: '#', description: 'Supply chain solutions' },
];

function ServiceCard({ icon: Icon, label, href, description }: { icon: React.ElementType, label: string, href: string, description: string }) {
  return (
    <Link href={href} className="group">
        <Card className="flex flex-col items-center justify-center p-4 h-full text-center transition-all duration-300 ease-in-out hover:shadow-lg hover:-translate-y-2 hover:bg-accent">
            <div className="mb-4 rounded-full bg-primary/10 p-4 transition-transform duration-300 group-hover:scale-110 group-hover:bg-primary">
                <Icon className="h-8 w-8 text-primary transition-colors duration-300 group-hover:text-primary-foreground" />
            </div>
            <h3 className="text-base font-bold font-headline">{label}</h3>
            <p className="text-xs text-muted-foreground mt-1">{description}</p>
        </Card>
    </Link>
  );
}


export default function ServicesPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/login');
    }
  }, [isUserLoading, user, router]);

  if (isUserLoading || !user) {
    return <LoadingSpinner />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <main className="flex-1 p-4 md:p-6 pb-24">
        <div className="container mx-auto">
          <h1 className="text-3xl font-bold font-headline mb-6">All Services</h1>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {services.map(service => (
                  <ServiceCard 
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
