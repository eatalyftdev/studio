
'use client';

import { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import { useAuth, useFirestore } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import Link from 'next/link';
import { ArrowLeft, Badge, Mail, User, Phone, Pin, Ship, Car, Bike, Rocket, ArrowRight } from 'lucide-react';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import LoadingSpinner from '@/components/loading-spinner';
import { PlaceHolderImages } from "@/lib/placeholder-images";
import Image from 'next/image';

const rideClasses = [
  { id: 'lyftgo', name: 'LyftGo', icon: Car, imageId: 'vehicle-lyftgo', seats: '1-4' },
  { id: 'business', name: 'Lyft Business', icon: Ship, imageId: 'vehicle-business', seats: '1-3' },
  { id: 'student', name: 'Lyft Student', icon: Bike, imageId: 'vehicle-student', seats: '1-2' },
  { id: 'premium', name: 'Lyft Premium', icon: Rocket, imageId: 'vehicle-premium', seats: '1-3' },
];

const formSchema = z.object({
  fullName: z.string().min(3, 'Full name is required'),
  email: z.string().email('Please enter a valid email.'),
  phoneNumber: z.string().min(1, 'Phone number is required'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
  vehicleType: z.string(),
  licensePlate: z.string().min(1, 'License plate is required'),
  vehicleModel: z.string().min(1, 'Vehicle model is required'),
});

type DriverFormValue = z.infer<typeof formSchema>;

const vehicleTypes = [
    { id: 'car', label: 'Car', icon: Car },
    { id: 'scooter', label: 'Scooter', icon: Bike },
];


function DriverOnboarding() {
    const router = useRouter();
    const [step, setStep] = useState(1);
    const heroImage = PlaceHolderImages.find(img => img.id === 'driver-onboarding-hero');
    const auth = useAuth();
    const firestore = useFirestore();
    const { toast } = useToast();
    const [loading, setLoading] = useState(false);

    const form = useForm<DriverFormValue>({
        resolver: zodResolver(formSchema),
        defaultValues: {
            fullName: '',
            email: '',
            phoneNumber: '',
            password: '',
            vehicleType: 'car',
            licensePlate: '',
            vehicleModel: '',
        }
    });

    const onSubmit = async (data: DriverFormValue) => {
        setLoading(true);
        if (!auth || !firestore) {
            toast({ variant: 'destructive', title: 'Firebase not initialized' });
            setLoading(false);
            return;
        }

        try {
            const userCredential = await createUserWithEmailAndPassword(auth, data.email, data.password);
            const user = userCredential.user;
            
            const [firstName, ...lastNameParts] = data.fullName.split(' ');
            const lastName = lastNameParts.join(' ');
            await updateProfile(user, { displayName: data.fullName });

            const driverRef = doc(firestore, 'drivers', user.uid);
            const driverData = {
                id: user.uid,
                firstName: firstName,
                lastName: lastName,
                email: data.email,
                phoneNumber: data.phoneNumber,
                vehicleDetails: {
                    type: data.vehicleType,
                    model: data.vehicleModel,
                    licensePlate: data.licensePlate,
                },
                status: 'pending_approval',
                rating: 0,
                totalTrips: 0,
                isVerified: false,
            };
            await setDoc(driverRef, driverData);
            
            toast({
                title: 'Registration Successful!',
                description: "Your application has been submitted. Redirecting to your dashboard.",
            });

            router.push('/driver/dashboard');

        } catch (error: any) {
            console.error("Driver registration failed:", error);
            toast({
                variant: 'destructive',
                title: 'Registration Failed',
                description: error.message || 'An unexpected error occurred.',
            });
        } finally {
            setLoading(false);
        }
    };

    if (step === 1) {
        return (
            <div className="relative flex h-full min-h-screen w-full flex-col overflow-x-hidden max-w-md mx-auto shadow-2xl bg-background">
                <div className="flex items-center bg-background p-4 pb-2 justify-between sticky top-0 z-50">
                    <Button variant="ghost" size="icon" className="rounded-full" onClick={() => router.back()}>
                        <ArrowLeft />
                    </Button>
                    <h2 className="text-lg font-bold leading-tight tracking-[-0.015em] flex-1 text-center pr-12">Driver Onboarding</h2>
                </div>
                <div className="flex w-full flex-row items-center justify-center gap-3 py-4 bg-background">
                    <div className="h-2 w-8 rounded-full bg-primary transition-all duration-300"></div>
                    <div className="h-2 w-2 rounded-full bg-muted"></div>
                    <div className="h-2 w-2 rounded-full bg-muted"></div>
                </div>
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
                <div className="px-4 pt-4 pb-2">
                    <h1 className="tracking-tight text-3xl font-bold leading-[1.1]">
                        Drive the Future <br/> <span className="text-primary">with EATALYFT</span>
                    </h1>
                    <p className="text-muted-foreground text-base font-normal leading-relaxed pt-3">
                        Choose your ride category and start earning on your terms. Join the next generation of urban mobility today.
                    </p>
                </div>
                <div className="flex-1 px-4 py-6 flex flex-col gap-4">
                    <h3 className="font-bold text-lg">Our Ride Categories</h3>
                    <div className="grid grid-cols-2 gap-3">
                        {rideClasses.map((ride) => {
                            const rideImage = PlaceHolderImages.find(img => img.id === ride.imageId);
                            return (
                                <div key={ride.id} className="rounded-xl border-2 p-3 flex flex-col justify-between h-40 transition-all bg-secondary border-border">
                                    <div className="flex justify-between items-start">
                                        <div className="flex flex-col">
                                            <ride.icon className="h-6 w-6 mb-1 text-muted-foreground" />
                                            <span className="font-bold text-foreground">{ride.name}</span>
                                        </div>
                                        <div className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
                                        <User className="h-3 w-3" />
                                        {ride.seats}
                                        </div>
                                    </div>
                                    <div className="w-full h-16 bg-contain bg-center bg-no-repeat mt-2" 
                                        style={{ backgroundImage: `url(${rideImage?.imageUrl})`, filter: 'drop-shadow(0 4px 6px rgba(0,0,0,0.5))' }}>
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                </div>
                <div className="sticky bottom-0 bg-background/90 backdrop-blur-sm p-4 border-t border-border">
                    <Button className="w-full bg-primary hover:bg-primary/90 text-white font-bold text-lg py-4 h-auto rounded-full shadow-lg shadow-primary/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2" onClick={() => setStep(2)}>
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
    
    return (
        <div className="flex flex-col min-h-screen bg-background">
            <header className="sticky top-0 z-50 bg-background/95 backdrop-blur-md border-b border-border">
                <div className="flex items-center p-4 justify-between max-w-lg mx-auto w-full">
                    <Button variant="ghost" size="icon" className="rounded-full" onClick={() => setStep(1)}>
                        <ArrowLeft />
                    </Button>
                    <h2 className="text-lg font-bold leading-tight tracking-tight flex-1 text-center pr-10">Driver Registration</h2>
                </div>
                <div className="px-4 pb-4 max-w-lg mx-auto w-full">
                    <div className="flex justify-between items-center mb-2">
                        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Step 2 of 2</p>
                        <p className="text-xs font-bold text-primary">100%</p>
                    </div>
                    <div className="h-1.5 w-full bg-secondary rounded-full overflow-hidden">
                        <div className="h-full bg-primary rounded-full shadow-[0_0_10px_rgba(242,13,13,0.5)]" style={{ width: '100%' }}></div>
                    </div>
                </div>
            </header>

            <main className="flex-1 flex flex-col px-4 pt-6 max-w-lg mx-auto w-full">
                <div className="mb-8">
                    <h1 className="text-3xl md:text-4xl font-bold leading-tight tracking-tight mb-2">
                        Complete Your Profile
                    </h1>
                    <p className="text-muted-foreground font-body text-sm">Provide your details to start driving with EATALYFT.</p>
                </div>
                
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
                        {/* Personal Details */}
                        <div className="space-y-5">
                            <div className="flex items-center gap-2">
                                <User className="text-primary text-xl" />
                                <h3 className="text-lg font-bold tracking-tight">Personal Details</h3>
                            </div>
                            <FormField control={form.control} name="fullName" render={({ field }) => (
                                <FormItem>
                                    <div className="relative group">
                                        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                            <Badge className="text-muted-foreground group-focus-within:text-primary transition-colors" />
                                        </div>
                                        <FormControl>
                                            <Input className="pl-12 pr-4 py-6 rounded-xl text-base" placeholder="Full Name" {...field} />
                                        </FormControl>
                                    </div>
                                    <FormMessage />
                                </FormItem>
                            )}/>
                            <FormField control={form.control} name="email" render={({ field }) => (
                                <FormItem>
                                     <div className="relative group">
                                        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                            <Mail className="text-muted-foreground group-focus-within:text-primary transition-colors" />
                                        </div>
                                        <FormControl>
                                            <Input className="pl-12 pr-4 py-6 rounded-xl text-base" placeholder="Email Address" type="email" {...field} />
                                        </FormControl>
                                    </div>
                                    <FormMessage />
                                </FormItem>
                            )}/>
                             <FormField control={form.control} name="phoneNumber" render={({ field }) => (
                                <FormItem>
                                     <div className="relative group">
                                        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                            <Phone className="text-muted-foreground group-focus-within:text-primary transition-colors" />
                                        </div>
                                        <FormControl>
                                            <Input className="pl-12 pr-4 py-6 rounded-xl text-base" placeholder="Mobile Number" type="tel" {...field} />
                                        </FormControl>
                                    </div>
                                    <FormMessage />
                                </FormItem>
                            )}/>
                             <FormField control={form.control} name="password" render={({ field }) => (
                                <FormItem>
                                     <div className="relative group">
                                        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                            <Badge className="text-muted-foreground group-focus-within:text-primary transition-colors" />
                                        </div>
                                        <FormControl>
                                            <Input className="pl-12 pr-4 py-6 rounded-xl text-base" placeholder="Create Password" type="password" {...field} />
                                        </FormControl>
                                    </div>
                                    <FormMessage />
                                </FormItem>
                            )}/>
                        </div>
                        
                        <div className="h-px bg-border w-full"></div>
                        
                        <div className="space-y-5">
                            <div className="flex items-center gap-2">
                                <Car className="text-primary text-xl" />
                                <h3 className="text-lg font-bold tracking-tight">Vehicle Information</h3>
                            </div>
                            <FormField control={form.control} name="vehicleType" render={({ field }) => (
                                <FormItem>
                                <RadioGroup onValueChange={field.onChange} value={field.value} className="grid grid-cols-3 gap-3">
                                     {vehicleTypes.map((type) => (
                                        <FormItem key={type.id}>
                                            <FormControl>
                                                <Label className={cn("cursor-pointer relative flex flex-col items-center justify-center p-3 rounded-xl border-2 transition-all h-24", field.value === type.id ? 'border-primary bg-primary/10' : 'border-border bg-card')}>
                                                    <RadioGroupItem value={type.id} className="sr-only" />
                                                    <type.icon className={cn("text-3xl mb-1", field.value === type.id ? 'text-primary' : 'text-muted-foreground')} />
                                                    <span className={cn("text-xs font-bold", field.value === type.id ? 'text-primary' : 'text-muted-foreground')}>{type.label}</span>
                                                </Label>
                                            </FormControl>
                                        </FormItem>
                                     ))}
                                </RadioGroup>
                                 <FormMessage />
                                 </FormItem>
                            )}/>
                            <FormField control={form.control} name="licensePlate" render={({ field }) => (
                                <FormItem>
                                    <div className="relative group">
                                        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                            <Pin className="text-muted-foreground group-focus-within:text-primary transition-colors" />
                                        </div>
                                        <FormControl>
                                            <Input className="pl-12 pr-4 py-6 rounded-xl text-base uppercase tracking-widest font-mono" placeholder="License Plate" {...field} />
                                        </FormControl>
                                    </div>
                                    <FormMessage />
                                </FormItem>
                            )}/>
                            <FormField control={form.control} name="vehicleModel" render={({ field }) => (
                                <FormItem>
                                     <div className="relative group">
                                        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                            <Ship className="text-muted-foreground group-focus-within:text-primary transition-colors" />
                                        </div>
                                        <FormControl>
                                            <Input className="pl-12 pr-4 py-6 rounded-xl text-base" placeholder="Vehicle Model (e.g. Toyota Yaris)" {...field} />
                                        </FormControl>
                                    </div>
                                    <FormMessage />
                                </FormItem>
                            )}/>
                        </div>
                        
                        <div className="pt-24">
                            <div className="fixed bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-background via-background to-transparent z-40">
                                <div className="max-w-lg mx-auto w-full flex flex-col gap-3">
                                    <Button type="submit" disabled={loading} className="w-full h-auto py-4 rounded-xl text-lg font-bold gap-2 group shadow-[0_4px_14px_0_rgba(242,13,13,0.39)]">
                                        <span>{loading ? 'Submitting...' : 'IGNITE ENGINE'}</span>
                                        <ArrowLeft className="h-5 w-5 rotate-180 group-hover:translate-x-1 transition-transform" />
                                    </Button>
                                    <p className="text-center text-xs text-muted-foreground">
                                        Already have an account? <Link href="/login" className="text-primary hover:underline font-semibold">Log in</Link>
                                    </p>
                                </div>
                            </div>
                        </div>

                    </form>
                </Form>

            </main>
        </div>
    );
}

export default function DriverSignupPage() {
    return (
        <Suspense fallback={<LoadingSpinner />}>
            <DriverOnboarding />
        </Suspense>
    );
}
