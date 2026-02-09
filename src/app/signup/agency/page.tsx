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
import { Building, Phone, Mail, Lock, ArrowRight, Users, ShieldCheck, MapPin, Globe, CheckCircle2, Car } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';

const countries = [
    { 
        name: 'Cameroon', 
        cities: [
            'Douala', 'Yaoundé', 'Bamenda', 'Bafoussam', 'Garoua', 'Maroua', 
            'Ngaoundéré', 'Bertoua', 'Ebolowa', 'Buea', 'Kribi', 'Limbe', 
            'Dschang', 'Foumban', 'Kousseri', 'Edéa', 'Kumbo', 'Nkongsamba', 'Tiko', 'Mbalmayo'
        ] 
    },
    { name: 'Nigeria', cities: ['Lagos', 'Abuja', 'Port Harcourt', 'Kano'] },
    { name: 'Gabon', cities: ['Libreville', 'Port-Gentil', 'Franceville'] }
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
    bus75: z.coerce.number().default(0),
    bus65: z.coerce.number().default(0),
    bus50: z.coerce.number().default(0),
    bus30: z.coerce.number().default(0),
    bus18: z.coerce.number().default(0),
  }),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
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
      
      const [firstName, ...lastNameParts] = data.managerName.split(' ');
      const lastName = lastNameParts.join(' ');
      await updateProfile(user, { displayName: data.managerName });

      const batch = writeBatch(firestore);
      
      // 1. Central User Identity
      const userRef = doc(firestore, 'users', user.uid);
      batch.set(userRef, {
          uid: user.uid,
          role: "agency_manager",
          active: true,
          firstName,
          lastName,
          email: data.email,
          phoneNumber: data.phoneNumber,
          managedAgencyId: user.uid,
          createdAt: serverTimestamp(),
      });
      
      // 2. Agency Settlement Wallet
      const walletRef = doc(firestore, 'wallets', user.uid);
      batch.set(walletRef, {
          uid: user.uid,
          role: "agency",
          balance: 0,
          points: 0,
          currency: "XAF",
          status: "active",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
      });

      // 3. Agency Node Hub
      const agencyRef = doc(firestore, 'agencies', user.uid);
      batch.set(agencyRef, {
        id: user.uid,
        name: data.agencyName,
        managerId: user.uid,
        email: data.email,
        phoneNumber: data.phoneNumber,
        headOffice: data.headOffice,
        country: data.country,
        operatingCities: data.cities,
        fleet: data.fleet,
        status: 'pending',
        isVerified: false,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      
      toast({ title: 'Agency Nodes Synchronized', description: "Your transport agency registration is now pending hub verification." });
      router.push('/agency/dashboard');

    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Registration Failed', description: error.message });
    } finally {
      setLoading(false);
    }
  };

  const signupFormFields = (
    <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField
                control={form.control}
                name="agencyName"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Agency Brand Name</FormLabel>
                        <FormControl>
                            <div className="relative group">
                                <Input className="h-14 pl-12 rounded-xl border-border bg-card transition-all focus:border-primary" placeholder="Inter-City Express" {...field} />
                                <Building className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            </div>
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                )}
            />
            <FormField
                control={form.control}
                name="managerName"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Chief Administrator</FormLabel>
                        <FormControl>
                            <div className="relative group">
                                <Input className="h-14 pl-12 rounded-xl border-border bg-card transition-all focus:border-primary" placeholder="Full Name" {...field} />
                                <Users className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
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
                name="phoneNumber"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Operational Mobile</FormLabel>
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
            <FormField
                control={form.control}
                name="headOffice"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Headquarters Node</FormLabel>
                        <FormControl>
                            <div className="relative group">
                                <Input className="h-14 pl-12 rounded-xl border-border bg-card transition-all focus:border-primary" placeholder="Address / Location" {...field} />
                                <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            </div>
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                )}
            />
        </div>

        <div className="space-y-4 p-6 rounded-2xl bg-secondary/30 border border-border/50">
            <h3 className="text-[10px] font-black uppercase tracking-widest text-primary flex items-center gap-2">
                <Globe size={14} /> Regional Jurisdictions
            </h3>
            <FormField
                control={form.control}
                name="country"
                render={({ field }) => (
                    <FormItem>
                        <FormControl>
                            <select 
                                className="w-full h-12 rounded-xl bg-card border border-border/50 px-4 font-bold text-sm focus:ring-1 focus:ring-primary outline-none text-foreground"
                                value={field.value}
                                onChange={(e) => { field.onChange(e.target.value); form.setValue('cities', []); }}
                            >
                                {countries.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}
                            </select>
                        </FormControl>
                    </FormItem>
                )}
            />
            <ScrollArea className="h-48 pt-2">
                <div className="grid grid-cols-2 gap-3 pr-4">
                    {availableCities.map(city => (
                        <label key={city} className="flex items-center gap-3 p-3 rounded-xl bg-card border border-border/50 cursor-pointer hover:border-primary/30 transition-all">
                            <Checkbox 
                                checked={form.watch('cities').includes(city)}
                                onCheckedChange={(checked) => {
                                    const current = form.getValues('cities');
                                    if (checked) form.setValue('cities', [...current, city]);
                                    else form.setValue('cities', current.filter(c => c !== city));
                                }}
                            />
                            <span className="text-[10px] font-black uppercase tracking-widest truncate">{city}</span>
                        </label>
                    ))}
                </div>
            </ScrollArea>
        </div>

        <div className="space-y-4 p-6 rounded-2xl bg-secondary/30 border border-border/50">
            <h3 className="text-[10px] font-black uppercase tracking-widest text-primary flex items-center gap-2">
                <Car size={14} /> Fleet Asset Composition
            </h3>
            <div className="grid grid-cols-5 gap-4">
                <div className="space-y-1">
                    <Label className="text-[8px] font-black uppercase text-muted-foreground">75 Seat</Label>
                    <Input type="number" {...form.register('fleet.bus75')} className="h-10 bg-card font-black text-center" />
                </div>
                <div className="space-y-1">
                    <Label className="text-[8px] font-black uppercase text-muted-foreground">65 Seat</Label>
                    <Input type="number" {...form.register('fleet.bus65')} className="h-10 bg-card font-black text-center" />
                </div>
                <div className="space-y-1">
                    <Label className="text-[8px] font-black uppercase text-muted-foreground">50 Seat</Label>
                    <Input type="number" {...form.register('fleet.bus50')} className="h-10 bg-card font-black text-center" />
                </div>
                <div className="space-y-1">
                    <Label className="text-[8px] font-black uppercase text-muted-foreground">30 Seat</Label>
                    <Input type="number" {...form.register('fleet.bus30')} className="h-10 bg-card font-black text-center" />
                </div>
                <div className="space-y-1">
                    <Label className="text-[8px] font-black uppercase text-muted-foreground">18 Seat</Label>
                    <Input type="number" {...form.register('fleet.bus18')} className="h-10 bg-card font-black text-center" />
                </div>
            </div>
        </div>

        <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
                <FormItem>
                    <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Corporate Terminal</FormLabel>
                    <FormControl>
                        <div className="relative group">
                            <Input className="h-14 pl-12 rounded-xl border-border bg-card transition-all focus:border-primary" placeholder="fleet@travey.cm" type="email" {...field} />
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
                    <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Master Access Key</FormLabel>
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

        <Button type="submit" className="w-full bg-primary hover:bg-red-600 text-white font-black text-lg h-16 rounded-xl shadow-xl shadow-primary/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2 group mt-4" disabled={loading}>
             <span>{loading ? 'SYNCHRONIZING...' : 'INITIALIZE AGENCY NODE'}</span>
             <ArrowRight className="group-hover:translate-x-1 transition-transform h-5 w-5"/>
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
      subtitle="Register your transport agency with the E-Travey national cluster."
      heroTitle="E-TRAVEY"
      heroSubtitle="Integrated Fleet Intelligence"
      loginUrl="/signup/agency/login"
      signupUrl="/signup/agency"
    />
  );
}
