'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { doc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { useAuth, useFirestore } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { AuthForm } from '@/components/auth-form';
import { User, Truck, Phone, Mail, Lock, ArrowRight, MapPin } from 'lucide-react';
import { cn } from '@/lib/utils';

const formSchema = z.object({
  fullName: z.string().min(3, 'Full name is required'),
  email: z.string().email('Please enter a valid email.'),
  phoneNumber: z.string().min(9, 'Valid phone number is required'),
  city: z.string().min(2, 'City is required'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
  vehicleType: z.string().min(1, 'Vehicle type is required'),
});

type AgentFormValue = z.infer<typeof formSchema>;

export default function AgentSignupPage() {
  const router = useRouter();
  const auth = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const form = useForm<AgentFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      fullName: '',
      email: '',
      phoneNumber: '',
      city: '',
      password: '',
      vehicleType: 'bike',
    },
  });

  const onSubmit = async (data: AgentFormValue) => {
    setLoading(true);
    if (!auth || !firestore) {
      toast({ variant: 'destructive', title: 'Service Error', description: 'Firebase not initialized.' });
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
      
      // 1. Central User Identity
      const userRef = doc(firestore, 'users', user.uid);
      batch.set(userRef, {
          uid: user.uid,
          role: "agent",
          active: true,
          firstName,
          lastName,
          email: data.email,
          phoneNumber: data.phoneNumber,
          createdAt: serverTimestamp(),
      });
      
      // 2. Agent Settlement Wallet
      const walletRef = doc(firestore, 'wallets', user.uid);
      batch.set(walletRef, {
          uid: user.uid,
          role: "agent",
          balance: 0,
          points: 0,
          currency: "XAF",
          status: "active",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
      });

      // 3. Logistics Agent Profile
      const agentRef = doc(firestore, 'agents', user.uid);
      batch.set(agentRef, {
        id: user.uid,
        firstName,
        lastName,
        email: data.email,
        phoneNumber: data.phoneNumber,
        address: data.city,
        vehicleDetails: {
            type: data.vehicleType,
            model: "Fleet Standard",
            licensePlate: "TBD",
        },
        accountStatus: 'pending_approval',
        isOnline: false,
        availability: 'offline',
        rating: 0,
        totalTrips: 0,
        isVerified: false,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      
      toast({ title: 'Deployment Pending', description: "Your logistics profile is being reviewed by the hub." });
      router.push('/agent/dashboard');

    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Registration Failed', description: error.message });
    } finally {
      setLoading(false);
    }
  };

  const signupFormFields = (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField
                control={form.control}
                name="fullName"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-xs font-bold uppercase tracking-widest text-muted-foreground ml-1">Full Name</FormLabel>
                        <FormControl>
                            <div className="relative group">
                                <Input className="h-14 pl-12 rounded-xl border-border bg-card transition-all focus:border-primary" placeholder="John Doe" {...field} />
                                <User className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            </div>
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                )}
            />
            <FormField
                control={form.control}
                name="phoneNumber"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-xs font-bold uppercase tracking-widest text-muted-foreground ml-1">Mobile</FormLabel>
                        <FormControl>
                            <div className="relative group">
                                <Input className="h-14 pl-12 rounded-xl border-border bg-card transition-all focus:border-primary" placeholder="+237..." type="tel" {...field} />
                                <Phone className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            </div>
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                )}
            />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField
                control={form.control}
                name="city"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-xs font-bold uppercase tracking-widest text-muted-foreground ml-1">Jurisdiction</FormLabel>
                        <FormControl>
                            <div className="relative group">
                                <Input className="h-14 pl-12 rounded-xl border-border bg-card transition-all focus:border-primary" placeholder="e.g. Douala" {...field} />
                                <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            </div>
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                )}
            />
            <FormField
                control={form.control}
                name="vehicleType"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-xs font-bold uppercase tracking-widest text-muted-foreground ml-1">Asset Mode</FormLabel>
                        <FormControl>
                            <div className="relative group">
                                <Input className="h-14 pl-12 rounded-xl border-border bg-card transition-all focus:border-primary" placeholder="Bike, Van, etc." {...field} />
                                <Truck className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            </div>
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                )}
            />
        </div>

        <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
                <FormItem>
                    <FormLabel className="text-xs font-bold uppercase tracking-widest text-muted-foreground ml-1">Corporate Email</FormLabel>
                    <FormControl>
                        <div className="relative group">
                            <Input className="h-14 pl-12 rounded-xl border-border bg-card transition-all focus:border-primary" placeholder="agent@eatalyft.cm" type="email" {...field} />
                            <Mail className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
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
                    <FormLabel className="text-xs font-bold uppercase tracking-widest text-muted-foreground ml-1">Access Key</FormLabel>
                    <FormControl>
                        <div className="relative group">
                            <Input className="h-14 pl-12 pr-12 rounded-xl border-border bg-card transition-all focus:border-primary" placeholder="••••••••" type={showPassword ? 'text' : 'password'} {...field} />
                            <Lock className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            <button type="button" className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary transition-colors" onClick={() => setShowPassword(!showPassword)}>
                                <ArrowRight className={cn("size-5 transition-transform", showPassword && "rotate-180")} />
                            </button>
                        </div>
                    </FormControl>
                    <FormMessage />
                </FormItem>
            )}
        />

        <Button type="submit" className="w-full bg-primary hover:bg-red-600 text-white font-black text-lg h-14 rounded-xl shadow-lg shadow-primary/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2 group mt-4" disabled={loading}>
             <span>{loading ? 'SYNCHRONIZING...' : 'JOIN THE FLEET'}</span>
             <ArrowRight className="group-hover:translate-x-1 transition-transform h-5 w-5"/>
        </Button>
    </form>
  );

  return (
    <AuthForm
      form={form}
      activeTab="signup"
      formFields={signupFormFields}
      loading={loading}
      googleLoading={false}
      handleGoogleSignIn={() => {}}
      title="Fleet Onboarding"
      subtitle="Start earning with the E-send logistics fleet."
      heroTitle="FLEET AGENT"
      heroSubtitle="Logistics Precision Hub"
      loginUrl="/agent/login"
      signupUrl="/signup/delivery"
    />
  );
}
