'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { doc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { generatePublicIdClient } from '@/lib/public-id-client';
import { useAuth, useFirestore } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { AuthForm } from '@/components/auth-form';
import { Building, Phone, Mail, Lock, ArrowRight, Users, ShieldCheck, MapPin, Globe, CheckCircle2, Car, Activity } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';

const countries = [
    { 
        name: 'Cameroon', 
        cities: [
            'Douala', 'Yaoundé', 'Bamenda', 'Bafoussam', 'Garoua', 'Maroua', 
            'Ngaoundéré', 'Bertoua', 'Ebolowa', 'Buea', 'Kribi', 'Limbe', 
            'Dschang', 'Foumban', 'Kousseri', 'Edéa', 'Kumbo', 'Nkongsamba', 'Tiko', 'Mbalmayo'
        ] 
    }
];

const formSchema = z.object({
  agencyName: z.string().min(2, 'Agency name is required'),
  managerName: z.string().min(3, 'Manager name is required'),
  email: z.string().email('Please enter a valid email.'),
  phoneNumber: z.string().min(9, 'Valid phone number is required'),
  headOffice: z.string().min(5, 'Head office location is required'),
  country: z.string().min(1, 'Country is required'),
  cities: z.array(z.string()).min(1, 'Select at least one operating city'),
  fleet: z.object({
    bus75: z.coerce.number().min(0).default(0),
    bus65: z.coerce.number().min(0).default(0),
    bus50: z.coerce.number().min(0).default(0),
    bus30: z.coerce.number().min(0).default(0),
    bus18: z.coerce.number().min(0).default(0),
  }),
  password: z.string()
    .min(8, 'Password must be at least 8 characters.')
    .regex(/[a-z]/, 'Include a lowercase letter.')
    .regex(/[A-Z]/, 'Include an uppercase letter.')
    .regex(/[0-9]/, 'Include a number.'),
});

type AgencyFormValue = z.infer<typeof formSchema>;

export default function AgencySignupPage() {
  const router = useRouter();
  const auth = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const form = useForm<AgencyFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      agencyName: '',
      managerName: '',
      email: '',
      phoneNumber: '',
      headOffice: '',
      country: 'Cameroon',
      cities: [],
      fleet: { bus75: 0, bus65: 0, bus50: 0, bus30: 0, bus18: 0 },
      password: '',
    },
  });

  const selectedCountry = form.watch('country');
  const availableCities = countries.find(c => c.name === selectedCountry)?.cities || [];

  const onSubmit = async (data: AgencyFormValue) => {
    setLoading(true);
    if (!auth || !firestore) {
      toast({ variant: 'destructive', title: 'Service Error', description: 'Firebase not initialized.' });
      setLoading(false);
      return;
    }

    try {
      const userCredential = await createUserWithEmailAndPassword(auth, data.email, data.password);
      const user = userCredential.user;
      
      const [firstName = 'Agency', ...lastNameParts] = data.managerName.split(' ');
      const lastName = lastNameParts.join(' ') || 'Manager';
      
      await updateProfile(user, { displayName: data.managerName });

      const [userPub, walletPub, agencyPub] = await Promise.all([
          generatePublicIdClient(firestore, 'user'),
          generatePublicIdClient(firestore, 'wallet'),
          generatePublicIdClient(firestore, 'agency'),
      ]);

      const batch = writeBatch(firestore);
      
      // 1. User Identity Node
      const userRef = doc(firestore, 'users', user.uid);
      batch.set(userRef, {
          uid: user.uid,
          id: user.uid,
          publicId: userPub,
          role: "agency_manager",
          active: true,
          firstName,
          lastName,
          email: data.email,
          phoneNumber: data.phoneNumber,
          managedAgencyId: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
      });
      
      // 2. Wallet Node
      const walletRef = doc(firestore, 'wallets', user.uid);
      batch.set(walletRef, {
          uid: user.uid,
          id: user.uid,
          publicId: walletPub,
          role: "agency",
          balance: 0,
          points: 0,
          currency: "₣",
          status: "active",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
      });

      // 3. Agency Profile (Basic Metadata)
      const agencyRef = doc(firestore, 'agencies', user.uid);
      batch.set(agencyRef, {
        id: user.uid,
        publicId: agencyPub,
        name: data.agencyName,
        managerId: user.uid,
        email: data.email,
        phoneNumber: data.phoneNumber,
        headOffice: data.headOffice,
        country: data.country,
        operatingCities: data.cities,
        status: 'pending',
        isVerified: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      // 4. Dedicated Fleet Hub Node (Counts)
      const fleetHubRef = doc(firestore, 'fleet', user.uid);
      batch.set(fleetHubRef, {
          id: user.uid,
          ...data.fleet,
          updatedAt: serverTimestamp()
      });

      await batch.commit();
      
      toast({ 
          title: 'Agency Cluster Deployed 🚀', 
          description: "Your transport node is live. Accessing dashboard." 
      });
      
      router.push('/agency/dashboard');

    } catch (error) {
toast({ title: "Error", description: (error as Error).message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const signupFormFields = (
    <div className="space-y-8">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <FormField
                control={form.control}
                name="agencyName"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Agency Identity</FormLabel>
                        <FormControl>
                            <div className="relative group">
                                <Input className="h-14 lg:h-16 pl-12 rounded-2xl border-border bg-card transition-all focus:border-primary font-bold shadow-inner" placeholder="Inter-City Express" {...field} />
                                <Building className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            </div>
                        </FormControl>
                        <FormMessage className="text-[9px] font-bold uppercase" />
                    </FormItem>
                )}
            />
            <FormField
                control={form.control}
                name="managerName"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Chief Administrator</FormLabel>
                        <FormControl>
                            <div className="relative group">
                                <Input className="h-14 lg:h-16 pl-12 rounded-2xl border-border bg-card transition-all focus:border-primary font-bold shadow-inner" placeholder="Legal Full Name" {...field} />
                                <Users className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            </div>
                        </FormControl>
                        <FormMessage className="text-[9px] font-bold uppercase" />
                    </FormItem>
                )}
            />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <FormField
                control={form.control}
                name="phoneNumber"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Operational Mobile</FormLabel>
                        <FormControl>
                            <div className="relative group">
                                <Input className="h-14 lg:h-16 pl-12 rounded-2xl border-border bg-card transition-all focus:border-primary font-bold shadow-inner" placeholder="+237..." type="tel" {...field} />
                                <Phone className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            </div>
                        </FormControl>
                        <FormMessage className="text-[9px] font-bold uppercase" />
                    </FormItem>
                )}
            />
            <FormField
                control={form.control}
                name="headOffice"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">HQ Terminal Node</FormLabel>
                        <FormControl>
                            <div className="relative group">
                                <Input className="h-14 lg:h-16 pl-12 rounded-2xl border-border bg-card transition-all focus:border-primary font-bold shadow-inner" placeholder="Address / Location" {...field} />
                                <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            </div>
                        </FormControl>
                        <FormMessage className="text-[9px] font-bold uppercase" />
                    </FormItem>
                )}
            />
        </div>

        <div className="space-y-4 p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 shadow-inner">
            <div className="flex items-center justify-between mb-2">
                <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary flex items-center gap-2">
                    <Globe size={14} /> Regional Jurisdiction
                </h3>
                <Badge variant="outline" className="text-[8px] font-black border-primary/20 text-primary uppercase">Cameroon Hub</Badge>
            </div>
            
            <ScrollArea className="h-48 pt-2">
                <div className="grid grid-cols-2 gap-3 pr-4">
                    {availableCities.map(city => (
                        <label key={city} className="flex items-center gap-3 p-4 rounded-2xl bg-card border border-border/50 cursor-pointer hover:border-primary/30 transition-all group">
                            <Checkbox 
                                checked={form.watch('cities').includes(city)}
                                onCheckedChange={(checked) => {
                                    const current = form.getValues('cities');
                                    if (checked) form.setValue('cities', [...current, city]);
                                    else form.setValue('cities', current.filter(c => c !== city));
                                }}
                            />
                            <span className="text-[10px] font-black uppercase tracking-widest truncate group-hover:text-primary transition-colors">{city}</span>
                        </label>
                    ))}
                </div>
            </ScrollArea>
        </div>

        <div className="space-y-4 p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 shadow-inner">
            <div className="flex items-center justify-between mb-2">
                <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary flex items-center gap-2">
                    <Car size={14} /> Fleet Asset Matrix
                </h3>
                <span className="text-[8px] font-black text-muted-foreground uppercase opacity-40">Initialize Inventory</span>
            </div>
            <div className="grid grid-cols-5 gap-4">
                {['bus75', 'bus65', 'bus50', 'bus30', 'bus18'].map((type) => (
                    <div key={type} className="space-y-2">
                        <Label className="text-[8px] font-black uppercase text-muted-foreground block text-center truncate">{type.replace('bus', '')} Seat</Label>
                        <Input 
                            type="number" 
                            {...form.register(`fleet.${type}` as any)} 
                            className="h-12 bg-card border-none rounded-xl font-black text-center text-sm shadow-sm" 
                        />
                    </div>
                ))}
            </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Corporate Terminal</FormLabel>
                        <FormControl>
                            <div className="relative group">
                                <Input className="h-14 lg:h-16 pl-12 rounded-2xl border-border bg-card transition-all focus:border-primary font-bold shadow-inner" placeholder="fleet@travey.cm" type="email" {...field} />
                                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            </div>
                        </FormControl>
                        <FormMessage className="text-[9px] font-bold uppercase" />
                    </FormItem>
                )}
            />

            <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Master Access Key</FormLabel>
                        <FormControl>
                            <div className="relative group">
                                <Input className="h-14 lg:h-16 pl-12 pr-12 rounded-2xl border-border bg-card transition-all focus:border-primary font-bold shadow-inner" placeholder="••••••••" type={showPassword ? 'text' : 'password'} {...field} />
                                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                <button type="button" className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary transition-colors" onClick={() => setShowPassword(!showPassword)}>
                                    <ArrowRight className={cn("size-5 transition-transform", showPassword && "rotate-180")} />
                                </button>
                            </div>
                        </FormControl>
                        <FormMessage className="text-[9px] font-bold uppercase" />
                    </FormItem>
                )}
            />
        </div>

        <div className="p-6 rounded-[2rem] bg-primary/5 border border-primary/10 flex flex-col gap-4">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary border border-primary/20">
                        <ShieldCheck size={18} />
                    </div>
                    <span className="text-xs font-black uppercase tracking-widest text-foreground">Protocol Verification</span>
                </div>
                <Badge variant="outline" className="border-primary/20 text-primary text-[8px] font-black h-5 px-2 uppercase">Required</Badge>
            </div>
            <p className="text-[10px] font-bold text-muted-foreground leading-relaxed uppercase tracking-widest opacity-60">
                All transport agency nodes must be authorized by the EataLyft national grid. By initializing this node, you agree to the platform's audit protocol and fee structure.
            </p>
        </div>

        <Button 
            onClick={form.handleSubmit(onSubmit)} 
            className="w-full bg-primary hover:bg-red-600 text-white font-black text-base h-16 lg:h-20 rounded-3xl shadow-2xl shadow-primary/40 active:scale-[0.98] transition-all flex items-center justify-between px-10 group relative overflow-hidden" 
            disabled={loading}
        >
             <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
             <div className="flex items-center gap-4 relative z-10">
                <Activity className={cn("size-6", loading && "animate-pulse")} />
                <span className="tracking-[0.2em]">{loading ? 'SYNCHRONIZING...' : 'INITIALIZE AGENCY NODE'}</span>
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
      title="Agency Node Entry"
      subtitle="Register your transport network with the E-Travey national cluster."
      heroTitle="E-TRAVEY HUB"
      heroSubtitle="Integrated Fleet Intelligence"
      loginUrl="/signup/agency/login"
      signupUrl="/signup/agency"
    />
  );
}
