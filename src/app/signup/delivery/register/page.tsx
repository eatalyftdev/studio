

'use client';

import { useState, Suspense } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { doc, setDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { useAuth, useFirestore } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormMessage } from '@/components/ui/form';
import { ArrowLeft, Bike, Upload, User, Mail, Shield, CheckCircle, Smartphone, MapPin } from 'lucide-react';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { cn } from '@/lib/utils';
import LoadingSpinner from '@/components/loading-spinner';
import Link from 'next/link';

const VanIcon = (props: React.SVGProps<SVGSVGElement>) => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}><path d="M19 17h2v-5h-4v-1h-2v1H8v-1H6v1H2v5h2"/><path d="M10 17v-5"/><path d="M4 17v-5"/><rect width="20" height="9" x="2" y="3" rx="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="19" r="2"/></svg>
);
const TruckIcon = (props: React.SVGProps<SVGSVGElement>) => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}><path d="M10 17h4V5H2v12h3"/><path d="M22 17h-2.12a2 2 0 0 0-1.79 1.11L16 22h-2.5"/><path d="M14 17.5a2.5 2.5 0 0 1-5 0V5"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="19" r="2"/></svg>
);


const vehicleTypes = [
    { id: 'bike', label: 'Bike', icon: Bike },
    { id: 'truck', label: 'Truck', icon: TruckIcon },
    { id: 'van', label: 'Van', icon: VanIcon },
];

const formSchema = z.object({
  fullName: z.string().min(3, 'Full name is required'),
  phoneNumber: z.string().min(9, 'A valid phone number is required'),
  city: z.string().min(2, 'City is required'),
  email: z.string().email('Please enter a valid email.'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
  vehicleType: z.string().default('bike'),
});

type DeliveryFormValue = z.infer<typeof formSchema>;


export default function DeliverySignupPage() {
  const router = useRouter();
  const auth = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);

  const form = useForm<DeliveryFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      fullName: '',
      phoneNumber: '',
      city: '',
      email: '',
      password: '',
      vehicleType: 'bike'
    }
  });

  const onSubmit = async (data: DeliveryFormValue) => {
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

        const batch = writeBatch(firestore);

        // Create central user doc
        const userRef = doc(firestore, 'users', user.uid);
        const centralUserData = {
            uid: user.uid,
            role: "agent",
            active: true,
            firstName: firstName,
            lastName: lastName,
            email: data.email,
            phoneNumber: data.phoneNumber,
            createdAt: serverTimestamp(),
        };
        batch.set(userRef, centralUserData);
        
        // Create wallet doc
        const walletRef = doc(firestore, 'wallets', user.uid);
        const walletData = {
            uid: user.uid,
            role: "agent",
            balance: 0,
            currency: "XAF",
            status: "active",
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
        };
        batch.set(walletRef, walletData);

        // Create agent doc
        const agentRef = doc(firestore, 'agents', user.uid);
        const agentData = {
            id: user.uid,
            role: "agent",
            firstName: firstName,
            lastName: lastName,
            email: data.email,
            phoneNumber: data.phoneNumber,
            address: data.city,
            vehicleDetails: {
                type: data.vehicleType,
                model: "To be updated",
                licensePlate: "To be updated",
            },
            accountStatus: 'pending_approval',
            isOnline: false,
            availability: 'offline',
            rating: 0,
            totalTrips: 0,
            isVerified: false,
            createdAt: serverTimestamp(),
        };
        batch.set(agentRef, agentData);
        
        await batch.commit();
        
        toast({
            title: 'Registration Submitted!',
            description: "Your application is now under review. We'll notify you shortly.",
        });

        router.push('/agent/dashboard');

    } catch (error: any) {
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
    <div className="relative flex min-h-screen w-full flex-col mx-auto max-w-md bg-background overflow-x-hidden shadow-2xl">
      <header className="sticky top-0 z-50 flex items-center bg-background/95 backdrop-blur-md p-4 pb-2 justify-between border-b border-border">
        <Button variant="ghost" size="icon" className="rounded-full" onClick={() => router.back()}>
          <ArrowLeft />
        </Button>
        <h2 className="text-lg font-bold leading-tight flex-1 text-center pr-12 uppercase tracking-widest">
          Join the Fleet
        </h2>
      </header>
      
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
            <div className="flex w-full flex-row items-center justify-center gap-2 py-6 px-6">
                <div className="h-1 flex-1 rounded-full bg-primary shadow-[0_0_10px_rgba(242,13,13,0.5)]"></div>
                <div className="h-1 flex-1 rounded-full bg-muted"></div>
                <div className="h-1 flex-1 rounded-full bg-muted"></div>
            </div>

            <div className="px-5">
                <h2 className="tracking-tight text-2xl font-bold leading-tight mb-1">
                Personal Details
                </h2>
                <p className="text-muted-foreground text-sm mb-6 font-body">
                Let's get to know you better.
                </p>
                <div className="flex flex-col gap-5">
                <FormField
                    control={form.control}
                    name="fullName"
                    render={({ field }) => (
                    <FormItem>
                        <Label className="text-xs font-bold uppercase tracking-wider mb-2 ml-1">Full Name</Label>
                        <FormControl>
                        <div className="relative">
                            <Input
                            className="h-14 pl-12"
                            placeholder="Enter your full name"
                            {...field}
                            />
                            <User className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
                        </div>
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                    )}
                />
                <FormField
                    control={form.control}
                    name="email"
                    render={({ field }) => (
                    <FormItem>
                        <Label className="text-xs font-bold uppercase tracking-wider mb-2 ml-1">Email Address</Label>
                        <FormControl>
                        <div className="relative">
                            <Input
                            className="h-14 pl-12"
                            placeholder="your.email@example.com"
                            type="email"
                            {...field}
                            />
                            <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
                        </div>
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                    )}
                />
                <FormField
                    control={form.control}
                    name="password"
                    render={({ field }) => (
                    <FormItem>
                        <Label className="text-xs font-bold uppercase tracking-wider mb-2 ml-1">Create Password</Label>
                        <FormControl>
                        <div className="relative">
                            <Input
                            className="h-14 pl-12"
                            placeholder="••••••••"
                            type="password"
                            {...field}
                            />
                            <Shield className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
                        </div>
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                    )}
                />
                <div className="flex gap-4">
                    <FormField
                    control={form.control}
                    name="phoneNumber"
                    render={({ field }) => (
                        <FormItem className="flex-1">
                        <Label className="text-xs font-bold uppercase tracking-wider mb-2 ml-1">Mobile</Label>
                        <FormControl>
                            <div className="relative">
                            <Input
                                className="h-14 pl-12"
                                placeholder="+237..."
                                type="tel"
                                {...field}
                            />
                            <Smartphone className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
                            </div>
                        </FormControl>
                        <FormMessage />
                        </FormItem>
                    )}
                    />
                    <FormField
                    control={form.control}
                    name="city"
                    render={({ field }) => (
                        <FormItem className="flex-1">
                        <Label className="text-xs font-bold uppercase tracking-wider mb-2 ml-1">City</Label>
                        <FormControl>
                            <div className="relative">
                            <Input
                                className="h-14 pl-12"
                                placeholder="Douala"
                                {...field}
                            />
                            <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
                            </div>
                        </FormControl>
                        <FormMessage />
                        </FormItem>
                    )}
                    />
                </div>
                </div>
            </div>

            <div className="h-px w-full bg-border my-8"></div>

            <div className="px-5">
                <h2 className="tracking-tight text-xl font-bold leading-tight mb-4 uppercase">
                Select Vehicle
                </h2>
                <FormField
                    control={form.control}
                    name="vehicleType"
                    render={({ field }) => (
                        <FormItem>
                        <FormControl>
                            <RadioGroup
                            onValueChange={field.onChange}
                            defaultValue={field.value}
                            className="grid grid-cols-3 gap-3"
                            >
                            {vehicleTypes.map((type) => (
                                <FormItem key={type.id}>
                                <FormControl>
                                    <Label className={cn("cursor-pointer relative group flex flex-col items-center justify-center p-4 rounded-xl border-2 transition-all duration-300 shadow-sm hover:scale-[1.02]", field.value === type.id ? 'border-primary bg-primary/10' : 'border-transparent bg-card')}>
                                        <RadioGroupItem value={type.id} className="sr-only" />
                                        <div className={cn("h-10 w-10 flex items-center justify-center rounded-full text-muted-foreground mb-2 transition-colors", field.value === type.id ? 'bg-primary text-primary-foreground' : 'bg-secondary')}>
                                            <type.icon className="h-6 w-6"/>
                                        </div>
                                        <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                                            {type.label}
                                        </span>
                                        {field.value === type.id && (
                                            <div className="absolute top-2 right-2 text-primary">
                                                <CheckCircle className="h-5 w-5" />
                                            </div>
                                        )}
                                    </Label>
                                </FormControl>
                                </FormItem>
                            ))}
                            </RadioGroup>
                        </FormControl>
                        <FormMessage />
                        </FormItem>
                    )}
                />
            </div>
            
            <div className="h-px w-full bg-border my-8"></div>

            <div className="px-5 mb-8">
                <h2 className="tracking-tight text-xl font-bold leading-tight mb-4 uppercase">
                Documents
                </h2>
                <div className="flex flex-col gap-4">
                <div className="relative flex items-center justify-between p-4 rounded-xl bg-card border border-dashed border-border hover:border-primary/50 transition-colors group cursor-pointer">
                    <div className="flex items-center gap-4">
                    <div className="size-10 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                        <User />
                    </div>
                    <div className="flex flex-col">
                        <span className="text-sm font-bold">Driving License</span>
                        <span className="text-xs text-muted-foreground">
                        Front & Back side required
                        </span>
                    </div>
                    </div>
                    <Button type="button" variant="outline" size="sm" className="group-hover:bg-primary group-hover:text-primary-foreground">Upload</Button>
                </div>
                <div className="relative flex items-center justify-between p-4 rounded-xl bg-card border border-dashed border-border hover:border-primary/50 transition-colors group cursor-pointer">
                    <div className="flex items-center gap-4">
                    <div className="size-10 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                        <Shield />
                    </div>
                    <div className="flex flex-col">
                        <span className="text-sm font-bold">Vehicle Insurance</span>
                        <span className="text-xs text-muted-foreground">Valid PDF or Image</span>
                    </div>
                    </div>
                    <Button type="button" variant="outline" size="sm" className="group-hover:bg-primary group-hover:text-primary-foreground">Upload</Button>
                </div>
                </div>
            </div>

            <div className="p-5 mt-auto">
                <label className="flex items-start gap-3 mb-4 cursor-pointer group">
                <input
                    className="rounded border-border text-primary focus:ring-primary bg-transparent mt-1"
                    type="checkbox"
                    required
                />
                <p className="text-xs text-muted-foreground leading-normal font-body">
                    I agree to the{' '}
                    <Link className="text-foreground underline decoration-primary decoration-2 underline-offset-2" href="/terms">
                    Terms of Service
                    </Link>{' '}
                    and{' '}
                    <Link className="text-foreground underline decoration-primary decoration-2 underline-offset-2" href="/privacy">
                    Privacy Policy
                    </Link>{' '}
                    of EATALYFT.
                </p>
                </label>
                <Button type="submit" className="w-full h-14 bg-primary hover:bg-red-600 active:scale-[0.98] transition-all rounded-xl flex items-center justify-center gap-2 shadow-[0_4px_14px_0_rgba(242,13,13,0.39)] group">
                    <span className="text-white text-base font-bold uppercase tracking-widest">Register Now</span>
                </Button>
                 <div className="mt-4 text-center">
                    <p className="text-xs text-muted-foreground">
                        Already have an account?{' '}
                        <Link href="/signup/delivery/login" className="text-primary font-bold hover:underline">
                            Log in
                        </Link>
                    </p>
                </div>
            </div>
        </form>
      </Form>
    </div>
  );
}

    