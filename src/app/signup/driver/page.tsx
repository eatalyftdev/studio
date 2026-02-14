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
import { User, Car, Phone, Mail, Lock, ArrowRight, Hash, ShieldCheck, Activity, Globe } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

const formSchema = z.object({
  fullName: z.string().min(3, 'Full name is required'),
  email: z.string().email('Please enter a valid email.'),
  phoneNumber: z.string().min(9, 'Valid phone number is required'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
  vehicleModel: z.string().min(1, 'Vehicle model is required'),
  licensePlate: z.string().min(1, 'License plate is required'),
});

type DriverFormValue = z.infer<typeof formSchema>;

export default function DriverSignupPage() {
  const router = useRouter();
  const auth = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const form = useForm<DriverFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      fullName: '',
      email: '',
      phoneNumber: '',
      password: '',
      vehicleModel: '',
      licensePlate: '',
    },
  });

  const onSubmit = async (data: DriverFormValue) => {
    setLoading(true);
    if (!auth || !firestore) {
      toast({ variant: 'destructive', title: 'Network Error', description: 'Gateway connection failed.' });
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
      
      // 1. Initialize Central Identity Node
      const userRef = doc(firestore, 'users', user.uid);
      batch.set(userRef, {
          uid: user.uid,
          role: "driver",
          active: true,
          firstName,
          lastName,
          email: data.email,
          phoneNumber: data.phoneNumber,
          createdAt: serverTimestamp(),
      });
      
      // 2. Initialize Settlement Ledger
      const walletRef = doc(firestore, 'wallets', user.uid);
      batch.set(walletRef, {
          uid: user.uid,
          role: "driver",
          balance: 0,
          points: 0,
          currency: "₣",
          status: "active",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
      });

      // 3. Initialize Pilot Professional Hub - AUTO ONLINE ON SIGNUP
      const driverRef = doc(firestore, 'drivers', user.uid);
      batch.set(driverRef, {
        id: user.uid,
        firstName,
        lastName,
        email: data.email,
        phoneNumber: data.phoneNumber,
        vehicleDetails: {
            type: 'car',
            model: data.vehicleModel,
            licensePlate: data.licensePlate,
        },
        accountStatus: 'pending_approval',
        isOnline: true,
        availability: 'available',
        rating: 5.0,
        totalTrips: 0,
        isVerified: false,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      
      toast({ title: 'Application Transmitted', description: "Pilot profile created. Verification protocol initiated." });
      router.push('/driver/dashboard');

    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Registration Failed', description: error.message });
    } finally {
      setLoading(false);
    }
  };

  const signupFormFields = (
    <div className="space-y-8">
        <section className="space-y-4">
            <div className="flex items-center gap-2 px-1">
                <User size={14} className="text-primary" />
                <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Identity Node</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                    control={form.control}
                    name="fullName"
                    render={({ field }) => (
                        <FormItem>
                            <FormControl>
                                <Input className="h-14 lg:h-16 px-6 rounded-2xl bg-secondary/50 border-none font-bold shadow-inner" placeholder="Legal Full Name" {...field} />
                            </FormControl>
                            <FormMessage className="text-[9px] font-bold uppercase ml-2" />
                        </FormItem>
                    )}
                />
                <FormField
                    control={form.control}
                    name="phoneNumber"
                    render={({ field }) => (
                        <FormItem>
                            <FormControl>
                                <Input className="h-14 lg:h-16 px-6 rounded-2xl bg-secondary/50 border-none font-bold shadow-inner" placeholder="Mobile Proxy (+237...)" type="tel" {...field} />
                            </FormControl>
                            <FormMessage className="text-[9px] font-bold uppercase ml-2" />
                        </FormItem>
                    )}
                />
            </div>
        </section>

        <section className="space-y-4">
            <div className="flex items-center gap-2 px-1">
                <Car size={14} className="text-primary" />
                <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Asset Intelligence</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                    control={form.control}
                    name="vehicleModel"
                    render={({ field }) => (
                        <FormItem>
                            <FormControl>
                                <Input className="h-14 lg:h-16 px-6 rounded-2xl bg-secondary/50 border-none font-bold shadow-inner" placeholder="Vehicle Model (e.g. Toyota Yaris)" {...field} />
                            </FormControl>
                            <FormMessage className="text-[9px] font-bold uppercase ml-2" />
                        </FormItem>
                    )}
                />
                <FormField
                    control={form.control}
                    name="licensePlate"
                    render={({ field }) => (
                        <FormItem>
                            <FormControl>
                                <Input className="h-14 lg:h-16 px-6 rounded-2xl bg-secondary/50 border-none font-black uppercase tracking-[0.2em] shadow-inner" placeholder="Plate ID (ABC-123)" {...field} />
                            </FormControl>
                            <FormMessage className="text-[9px] font-bold uppercase ml-2" />
                        </FormItem>
                    )}
                />
            </div>
        </section>

        <section className="space-y-4">
            <div className="flex items-center gap-2 px-1">
                <ShieldCheck size={14} className="text-primary" />
                <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Secure Credentials</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                    control={form.control}
                    name="email"
                    render={({ field }) => (
                        <FormItem>
                            <FormControl>
                                <Input className="h-14 lg:h-16 px-6 rounded-2xl bg-secondary/50 border-none font-bold shadow-inner" placeholder="Pilot Email Address" type="email" {...field} />
                            </FormControl>
                            <FormMessage className="text-[9px] font-bold uppercase ml-2" />
                        </FormItem>
                    )}
                />
                <FormField
                    control={form.control}
                    name="password"
                    render={({ field }) => (
                        <FormItem>
                            <FormControl>
                                <div className="relative">
                                    <Input className="h-14 lg:h-16 px-6 pr-12 rounded-2xl bg-secondary/50 border-none font-bold shadow-inner" placeholder="Create Access Key" type={showPassword ? 'text' : 'password'} {...field} />
                                    <button type="button" className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary transition-colors" onClick={() => setShowPassword(!showPassword)}>
                                        <ArrowRight className={cn("size-5 transition-transform", showPassword && "rotate-180")} />
                                    </button>
                                </div>
                            </FormControl>
                            <FormMessage className="text-[9px] font-bold uppercase ml-2" />
                        </FormItem>
                    )}
                />
            </div>
        </section>

        <div className="p-6 rounded-[2rem] bg-primary/5 border border-primary/10 flex flex-col gap-4">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary border border-primary/20">
                        <Globe size={18} />
                    </div>
                    <span className="text-xs font-black uppercase tracking-widest text-foreground">Protocol Audit</span>
                </div>
                <Badge variant="outline" className="border-primary/20 text-primary text-[8px] font-black h-5 px-2 uppercase">Required</Badge>
            </div>
            <p className="text-[10px] font-bold text-muted-foreground leading-relaxed uppercase tracking-widest">
                By initializing this node, you agree to undergo a high-fidelity biometric and background audit as per the Eatalyft Security Core mandate. Every mission is tracked via the national grid.
            </p>
        </div>

        <Button onClick={form.handleSubmit(onSubmit)} className="w-full bg-primary hover:bg-red-600 text-white font-black text-base h-16 lg:h-20 rounded-2xl shadow-2xl shadow-primary/40 active:scale-[0.98] transition-all flex items-center justify-between px-10 group relative overflow-hidden" disabled={loading}>
             <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
             <div className="flex items-center gap-4 relative z-10">
                <Activity className={cn("size-6", loading && "animate-pulse")} />
                <span className="tracking-[0.2em]">{loading ? 'SYNCHRONIZING...' : 'INITIALIZE PILOT NODE'}</span>
             </div>
             <div className="p-2 rounded-xl bg-white/20 group-hover:translate-x-1 transition-transform border border-white/10 relative z-10">
                <ArrowRight size={24}/>
             </div>
        </Button>
    </div>
  );

  return (
    <AuthForm
      form={form}
      activeTab="signup"
      formFields={signupFormFields}
      loading={loading}
      googleLoading={false}
      handleGoogleSignIn={() => {}}
      title="Pilot Deployment"
      subtitle="Join the next generation of precision mobility."
      heroTitle="LYFT PILOT"
      heroSubtitle="Integrated Fleet Cluster"
      loginUrl="/driver/login"
      signupUrl="/signup/driver"
    />
  );
}
