'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import Image from 'next/image';
import { ArrowLeft, ArrowRight, Car, Bike, Moped, Wallet, Route, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import Link from 'next/link';

const vehicleTypes = [
    { id: 'car', label: 'Smart Car', icon: Car },
    { id: 'bike', label: 'E-Bike', icon: Bike },
    { id: 'scooter', label: 'Scooter', icon: Moped },
]

export default function DriverOnboardingPage() {
    const router = useRouter();
    const [vehicle, setVehicle] = useState('car');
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
                    Smart routing, instant payouts, and zero hassle. Join the next generation of urban mobility today.
                </p>
            </div>
            
            {/* Benefits Grid */}
            <div className="grid grid-cols-2 gap-3 px-4 py-6">
                <div className="flex flex-col gap-2 p-4 rounded-xl bg-secondary border border-border shadow-sm">
                    <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                        <Wallet className="text-primary" />
                    </div>
                    <span className="font-bold text-sm">Instant Pay</span>
                    <span className="text-muted-foreground text-xs">Cash out daily</span>
                </div>
                <div className="flex flex-col gap-2 p-4 rounded-xl bg-secondary border border-border shadow-sm">
                    <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                        <Route className="text-primary" />
                    </div>
                    <span className="font-bold text-sm">Smart Routes</span>
                    <span className="text-muted-foreground text-xs">AI-optimized paths</span>
                </div>
            </div>

            {/* Vehicle Selection Form */}
            <div className="flex-1 px-4 pb-8 flex flex-col gap-4">
                <h3 className="font-bold text-lg">Select Vehicle Type</h3>
                <RadioGroup value={vehicle} onValueChange={setVehicle} className="flex gap-3 overflow-x-auto pb-2 no-scrollbar">
                     {vehicleTypes.map((type) => (
                        <RadioGroupItem key={type.id} value={type.id} className="sr-only" />
                     ))}
                     {vehicleTypes.map((type) => {
                         const isSelected = vehicle === type.id;
                         return (
                            <Label key={type.id} className="cursor-pointer relative group flex-shrink-0">
                                <div className={cn(
                                    "w-28 h-32 rounded-xl border flex flex-col items-center justify-center gap-2 transition-all",
                                    isSelected ? 'bg-primary/10 border-2 border-primary text-primary' : 'bg-secondary border-border text-muted-foreground hover:border-primary/50'
                                )}>
                                    <type.icon className="text-3xl" />
                                    <span className="text-sm font-bold">{type.label}</span>
                                </div>
                                {isSelected && (
                                    <div className="absolute top-2 right-2 w-4 h-4 rounded-full bg-white text-primary flex items-center justify-center">
                                        <Check className="text-[10px] font-bold" />
                                    </div>
                                )}
                            </Label>
                         )
                     })}
                </RadioGroup>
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

