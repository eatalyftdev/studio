
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import Image from 'next/image';
import { ArrowLeft, ArrowRight, Car, Briefcase, GraduationCap, Gem, Check, User } from 'lucide-react';
import { cn } from '@/lib/utils';
import Link from 'next/link';

const rideClasses = [
  { id: 'lyftgo', name: 'LyftGo', icon: Car, imageId: 'vehicle-lyftgo', seats: '1-4' },
  { id: 'business', name: 'Lyft Business', icon: Briefcase, imageId: 'vehicle-business', seats: '1-3' },
  { id: 'student', name: 'Lyft Student', icon: GraduationCap, imageId: 'vehicle-student', seats: '1-2' },
  { id: 'premium', name: 'Lyft Premium', icon: Gem, imageId: 'vehicle-premium', seats: '1-3' },
];

export default function DriverOnboardingPage() {
    const router = useRouter();
    const [vehicle, setVehicle] = useState('lyftgo');
    const heroImage = PlaceHolderImages.find(img => img.id === 'driver-onboarding-hero');

    const handleNext = () => {
        router.push(`/signup/driver/register?vehicle=${vehicle}`);
    }

    return (
         <div className="relative flex h-full min-h-screen w-full flex-col overflow-x-hidden max-w-md mx-auto shadow-2xl bg-background">
            {/* Top App Bar */}
            <div className="flex items-center bg-background p-4 pb-2 justify-between sticky top-0 z-50">
                <Button variant="ghost" size="icon" className="rounded-full" onClick={() => router.back()}>
                    <ArrowLeft />
                </Button>
                <h2 className="text-lg font-bold leading-tight tracking-[-0.015em] flex-1 text-center pr-12">Driver Onboarding</h2>
            </div>
            
            {/* Page Indicators */}
            <div className="flex w-full flex-row items-center justify-center gap-3 py-4 bg-background">
                <div className="h-2 w-8 rounded-full bg-primary transition-all duration-300"></div>
                <div className="h-2 w-2 rounded-full bg-muted"></div>
                <div className="h-2 w-2 rounded-full bg-muted"></div>
            </div>

            {/* Hero Image */}
            <div className="w-full px-4 py-2">
                <div className="w-full overflow-hidden rounded-xl aspect-[16/9] relative shadow-lg group">
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent z-10"></div>
                     {heroImage && (
                         <Image 
                            src={heroImage.imageUrl} 
                            alt={heroImage.description} 
                            fill
                            className="object-cover transition-transform duration-700 group-hover:scale-105"
                            data-ai-hint={heroImage.imageHint}
                         />
                     )}
                    <div className="absolute bottom-3 left-4 z-20 flex items-center gap-2">
                        <Car className="text-primary h-5 w-5" />
                        <span className="text-white text-sm font-medium tracking-wide">EATALYFT S-Class</span>
                    </div>
                </div>
            </div>
            
             {/* Text Content */}
            <div className="px-4 pt-4 pb-2">
                <h1 className="tracking-tight text-3xl font-bold leading-[1.1]">
                    Drive the Future <br/> <span className="text-primary">with EATALYFT</span>
                </h1>
                <p className="text-muted-foreground text-base font-normal leading-relaxed pt-3">
                    Choose your ride category and start earning on your terms. Join the next generation of urban mobility today.
                </p>
            </div>
            
            {/* Vehicle Selection Form */}
            <div className="flex-1 px-4 py-6 flex flex-col gap-4">
                <h3 className="font-bold text-lg">Select Your Ride Category</h3>
                <div className="grid grid-cols-2 gap-3">
                     {rideClasses.map((ride) => {
                         const isSelected = vehicle === ride.id;
                         const rideImage = PlaceHolderImages.find(img => img.id === ride.imageId);
                         return (
                            <Label key={ride.id} className="cursor-pointer relative group" onClick={() => setVehicle(ride.id)}>
                                <div className={cn(
                                    "rounded-xl border-2 p-3 flex flex-col justify-between h-40 transition-all",
                                    isSelected ? 'bg-primary/10 border-primary shadow-[0_0_20px_rgba(242,13,13,0.15)]' : 'bg-secondary border-border hover:border-primary/50'
                                )}>
                                    <div className="flex justify-between items-start">
                                        <div className="flex flex-col">
                                            <ride.icon className={cn("h-6 w-6 mb-1", isSelected ? 'text-primary' : 'text-muted-foreground')} />
                                            <span className={cn("font-bold", isSelected ? 'text-foreground' : 'text-muted-foreground')}>{ride.name}</span>
                                        </div>
                                        <div className={cn("flex items-center gap-1 text-xs font-medium", isSelected ? 'text-foreground' : 'text-muted-foreground')}>
                                           <User className="h-3 w-3" />
                                           {ride.seats}
                                        </div>
                                    </div>
                                    <div className="w-full h-16 bg-contain bg-center bg-no-repeat mt-2" 
                                        style={{ backgroundImage: `url(${rideImage?.imageUrl})`, filter: 'drop-shadow(0 4px 6px rgba(0,0,0,0.5))' }}>
                                    </div>
                                </div>
                                {isSelected && (
                                    <div className="absolute top-2 right-2 w-5 h-5 rounded-full bg-primary text-white flex items-center justify-center border-2 border-background">
                                        <Check className="h-3 w-3" />
                                    </div>
                                )}
                            </Label>
                         )
                     })}
                </div>
            </div>
            
             {/* Footer / CTA */}
            <div className="sticky bottom-0 bg-background/90 backdrop-blur-sm p-4 border-t border-border">
                <Button className="w-full bg-primary hover:bg-primary/90 text-white font-bold text-lg py-4 h-auto rounded-full shadow-lg shadow-primary/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2" onClick={handleNext}>
                    <span>Start Driving</span>
                    <ArrowRight />
                </Button>
                <p className="text-center text-xs text-muted-foreground mt-3 font-medium">
                    By joining, you agree to our Terms & Privacy Policy
                </p>
            </div>
        </div>
    );
}
