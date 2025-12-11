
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
import { ArrowLeft, Badge, Mail, Person, Phone, Pin, Ship, Car, Bike, Rocket } from 'lucide-react';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import LoadingSpinner from '@/components/loading-spinner';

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
    { id: 'drone', label: 'Drone', icon: Rocket },
];


function DriverRegistrationForm() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const auth = useAuth();
    const firestore = useFirestore();
    const { toast } = useToast();
    const [loading, setLoading] = useState(false);

    const defaultVehicle = searchParams.get('vehicle') || 'car';

    const form = useForm<DriverFormValue>({
        resolver: zodResolver(formSchema),
        defaultValues: {
            fullName: '',
            email: '',
            phoneNumber: '',
            password: '',
            vehicleType: defaultVehicle,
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
            // 1. Create User in Auth
            const userCredential = await createUserWithEmailAndPassword(auth, data.email, data.password);
            const user = userCredential.user;
            
            // 2. Update Auth Profile
            const [firstName, ...lastNameParts] = data.fullName.split(' ');
            const lastName = lastNameParts.join(' ');
            await updateProfile(user, { displayName: data.fullName });

            // 3. Create Driver Document in Firestore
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
                jobsCompleted: 0,
            };
            await setDoc(driverRef, driverData);
            
            toast({
                title: 'Registration Successful!',
                description: "Your application has been submitted for review.",
            });

            router.push('/login');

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
    
    if (loading) {
        return <LoadingSpinner />;
    }

    return (
        <div className="flex flex-col min-h-screen bg-background">
            <header className="sticky top-0 z-50 bg-background/95 backdrop-blur-md border-b border-border">
                <div className="flex items-center p-4 justify-between max-w-lg mx-auto w-full">
                    <Button variant="ghost" size="icon" className="rounded-full" onClick={() => router.back()}>
                        <ArrowLeft />
                    </Button>
                    <h2 className="text-lg font-bold leading-tight tracking-tight flex-1 text-center pr-10">Driver Registration</h2>
                </div>
                <div className="px-4 pb-4 max-w-lg mx-auto w-full">
                    <div className="flex justify-between items-center mb-2">
                        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Step 1 of 2</p>
                        <p className="text-xs font-bold text-primary">50%</p>
                    </div>
                    <div className="h-1.5 w-full bg-secondary rounded-full overflow-hidden">
                        <div className="h-full bg-primary rounded-full shadow-[0_0_10px_rgba(242,13,13,0.5)]" style={{ width: '50%' }}></div>
                    </div>
                </div>
            </header>

            <main className="flex-1 flex flex-col px-4 pt-6 max-w-lg mx-auto w-full">
                <div className="mb-8">
                    <h1 className="text-3xl md:text-4xl font-bold leading-tight tracking-tight mb-2">
                        Become a Partner<br/>
                        <span className="text-primary">with EATALYFT</span>
                    </h1>
                    <p className="text-muted-foreground font-body text-sm">Complete your registration to join the fleet.</p>
                </div>
                
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
                        {/* Personal Details */}
                        <div className="space-y-5">
                            <div className="flex items-center gap-2">
                                <Person className="text-primary text-xl" />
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
                        
                        {/* Vehicle Info */}
                        <div className="space-y-5">
                            <div className="flex items-center gap-2">
                                <Car className="text-primary text-xl" />
                                <h3 className="text-lg font-bold tracking-tight">Vehicle Information</h3>
                            </div>
                            <FormField control={form.control} name="vehicleType" render={({ field }) => (
                                <FormItem>
                                <RadioGroup onValueChange={field.onChange} defaultValue={field.value} className="grid grid-cols-3 gap-3">
                                    {vehicleTypes.map(type => (
                                        <FormItem key={type.id}>
                                            <FormControl>
                                                <Label className={cn("cursor-pointer relative flex flex-col items-center justify-center p-3 rounded-xl border-2 transition-all h-24", form.watch('vehicleType') === type.id ? 'border-primary bg-primary/10 shadow-[0_0_15px_rgba(242,13,13,0.15)]' : 'border-border bg-card hover:border-primary/50')}>
                                                    <RadioGroupItem value={type.id} className="sr-only"/>
                                                    <type.icon className={cn("text-3xl mb-1", form.watch('vehicleType') === type.id ? 'text-primary' : 'text-muted-foreground')} />
                                                    <span className={cn("text-xs font-bold", form.watch('vehicleType') === type.id ? 'text-primary' : 'text-muted-foreground')}>{type.label}</span>
                                                    {form.watch('vehicleType') === type.id && <div className="absolute top-2 right-2 size-2 rounded-full bg-primary shadow-[0_0_5px_rgba(242,13,13,0.8)]"></div>}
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
                        
                        <div className="fixed bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-background via-background to-transparent z-40">
                            <div className="max-w-lg mx-auto w-full flex flex-col gap-3">
                                <Button type="submit" className="w-full h-auto py-4 rounded-xl text-lg font-bold gap-2 group shadow-[0_4px_14px_0_rgba(242,13,13,0.39)]">
                                    <span>IGNITE ENGINE</span>
                                    <ArrowLeft className="h-5 w-5 rotate-180 group-hover:translate-x-1 transition-transform" />
                                </Button>
                                <p className="text-center text-xs text-muted-foreground">
                                    Already have an account? <Link href="/login" className="text-primary hover:underline font-semibold">Log in</Link>
                                </p>
                            </div>
                        </div>

                    </form>
                </Form>

            </main>
        </div>
    );
}

export default function DriverRegistrationPage() {
    return (
        <Suspense fallback={<LoadingSpinner />}>
            <DriverRegistrationForm />
        </Suspense>
    );
}

    