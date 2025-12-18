
'use client';

import Link from 'next/link';
import { useUser } from '@/firebase';
import { useRouter } from 'next/navigation';
import {
  Car,
  Utensils,
  Package,
  Wallet,
  Menu,
  Bell,
  Bolt,
  Star,
  Bus,
  Wrench,
  KeyRound,
  BedDouble,
  Ticket,
  Truck,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import BottomNav from '@/components/bottom-nav';
import { useEffect } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';

const services = [
  { icon: Car, title: 'Ride', href: '/ride', description: 'Quick & reliable rides' },
  { icon: Utensils, title: 'Food', href: '/food', description: 'Your favorite meals' },
  { icon: Package, title: 'Parcel', href: '/parcel', description: 'Send packages anywhere' },
  { icon: Bus, title: 'Bus', href: '/bus', description: 'Book inter-city tickets' },
  { icon: Wrench, title: 'Handyman', href: '/handyman', description: 'On-demand home services' },
  { icon: Sparkles, title: 'Nanny', href: '/nanny', description: 'Reliable home help' },
  { icon: Ticket, title: 'Travel', href: '/travel', description: 'Flights & hotels' },
  { icon: Truck, title: 'Logistics', href: '#', description: 'Supply chain solutions' },
];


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

  const heroImage = PlaceHolderImages.find(img => img.id === 'driver-onboarding-hero');
  const reviewAvatar1 = PlaceHolderImages.find(img => img.id === 'user-portrait');
  const reviewAvatar2 = PlaceHolderImages.find(img => img.id === 'driver-portrait');

  return (
    <div className="bg-background-dark font-display text-white overflow-x-hidden pb-24">
        <header className="sticky top-0 z-50 flex items-center bg-background-dark/90 backdrop-blur-md p-4 justify-between border-b border-white/10">
            <Button variant="ghost" size="icon" className="text-white flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-white/10 transition">
                <Menu />
            </Button>
            <h2 className="text-white text-xl font-extrabold tracking-tight">EATALYFT</h2>
            <Button variant="ghost" size="icon" className="text-white flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-white/10 transition relative">
                <Bell />
                <span className="absolute top-2 right-2 size-2 bg-primary rounded-full"></span>
            </Button>
        </header>

        <main className="p-4">
            <div className="relative flex flex-col items-start justify-end rounded-2xl overflow-hidden shadow-lg h-[420px] bg-card-dark group">
                {heroImage && 
                    <Image
                        src={heroImage.imageUrl}
                        alt={heroImage.description}
                        fill
                        className="absolute inset-0 object-cover transition-transform duration-700 group-hover:scale-105"
                    />
                }
                <div className="absolute inset-0 bg-gradient-to-t from-black via-black/50 to-transparent"></div>
                <div className="relative z-10 flex w-full flex-col items-start justify-end gap-3 p-6">
                    <span className="inline-flex items-center gap-1 rounded-full bg-primary/20 px-2.5 py-0.5 text-xs font-medium text-primary border border-primary/30 backdrop-blur-sm">
                        <Bolt className="h-3 w-3" /> New Update
                    </span>
                    <h1 className="text-white text-3xl font-bold leading-tight tracking-tight">The Future of Mobility is Here</h1>
                    <p className="text-gray-300 text-base font-medium leading-normal max-w-[90%]">Integrated smart mobility and on-demand services at your fingertips.</p>
                    <Button className="mt-2 w-full h-12 text-base font-bold shadow-[0_0_15px_rgba(242,13,13,0.4)]">
                        Get Started
                    </Button>
                </div>
            </div>

            <section className="py-6">
                <h2 className="text-white text-lg font-bold mb-4 flex items-center gap-2">
                    Our Services
                </h2>
                <div className="grid grid-cols-2 gap-3">
                    {services.map(service => (
                        <Link key={service.href} href={service.href} className="flex flex-col gap-3 rounded-xl border border-white/5 bg-card-dark p-4 items-start hover:bg-white/5 transition active:scale-95 text-left">
                            <div className="flex items-center justify-center size-10 rounded-full bg-primary/10 text-primary">
                                <service.icon />
                            </div>
                            <div>
                                <h3 className="text-white text-base font-bold leading-tight">{service.title}</h3>
                                <p className="text-gray-400 text-xs mt-1">{service.description}</p>
                            </div>
                        </Link>
                    ))}
                </div>
            </section>
            
            <section className="py-6">
                 <h2 className="text-white text-lg font-bold mb-4">What Users Say</h2>
                 <div className="flex flex-col gap-4">
                    <div className="bg-card-dark/50 backdrop-blur-md rounded-xl p-5 border border-white/5">
                        <div className="flex items-start gap-4">
                           {reviewAvatar1 && <Image src={reviewAvatar1.imageUrl} alt="Sarah Jenkins" width={40} height={40} className="size-10 rounded-full bg-cover bg-center" />}
                            <div>
                                <h4 className="text-white text-sm font-bold">Sarah Jenkins</h4>
                                <div className="flex text-yellow-500 text-xs my-2">
                                    <Star className="h-4 w-4 fill-current" />
                                    <Star className="h-4 w-4 fill-current" />
                                    <Star className="h-4 w-4 fill-current" />
                                    <Star className="h-4 w-4 fill-current" />
                                    <Star className="h-4 w-4 fill-current" />
                                </div>
                                <p className="text-gray-400 text-sm leading-relaxed">"EATALYFT changed my daily commute forever. The autonomous rides are incredibly smooth and always on time."</p>
                            </div>
                        </div>
                    </div>
                     <div className="bg-card-dark/50 backdrop-blur-md rounded-xl p-5 border border-white/5">
                        <div className="flex items-start gap-4">
                            {reviewAvatar2 && <Image src={reviewAvatar2.imageUrl} alt="David Chen" width={40} height={40} className="size-10 rounded-full bg-cover bg-center" />}
                            <div>
                                <h4 className="text-white text-sm font-bold">David Chen</h4>
                                 <div className="flex text-yellow-500 text-xs my-2">
                                    <Star className="h-4 w-4 fill-current" />
                                    <Star className="h-4 w-4 fill-current" />
                                    <Star className="h-4 w-4 fill-current" />
                                    <Star className="h-4 w-4 fill-current" />
                                    <Star className="h-4 w-4 text-gray-600" />
                                </div>
                                <p className="text-gray-400 text-sm leading-relaxed">"The EataFood integration is seamless. Ordering dinner while on my ride home is my favorite feature!"</p>
                            </div>
                        </div>
                    </div>
                </div>
            </section>
        </main>
        
        <BottomNav />
    </div>
  );
}
