'use client';

/**
 * @fileOverview Elite Hospitality Onboarding Terminal.
 * Synchronized with the Horizon Global Grid and S3 Media Protocol.
 * Includes category selection and atomic wallet initialization.
 */

import { useState, useCallback, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { doc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { generatePublicIdClient } from '@/lib/public-id-client';
import { useAuth, useFirestore, useUser } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { AuthForm } from '@/components/auth-form';
import { 
    Building, 
    Phone, 
    Mail, 
    Lock, 
    ArrowRight, 
    User, 
    ShieldCheck, 
    MapPin, 
    Globe, 
    CheckCircle2, 
    BedDouble, 
    Wifi, 
    Utensils, 
    CigaretteOff, 
    Waves, 
    Dumbbell, 
    Car, 
    LocateFixed, 
    Sparkles,
    Loader2,
    Activity,
    Tags
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { GoogleMap, useLoadScript, Autocomplete, MarkerF } from '@react-google-maps/api';
import LoadingSpinner from '@/components/loading-spinner';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const libraries: ("places")[] = ["places"];
const mapContainerStyle = { width: '100%', height: '250px', borderRadius: '1.5rem' };
const defaultCenter = { lat: 4.04827, lng: 9.70428 };
const mapOptions = {
    disableDefaultUI: true, 
    zoomControl: true,
    styles: [
        { elementType: "geometry", stylers: [{ color: "#242f3e" }] }, 
        { featureType: "road", elementType: "geometry", stylers: [{ color: "#38414e" }] }
    ],
};

const AMENITIES = [
    { id: 'wifi', label: 'Ultra-Fast WiFi', icon: Wifi },
    { id: 'pool', label: 'Premium Pool', icon: Waves },
    { id: 'parking', label: 'Secure Parking', icon: Car },
    { id: 'restaurant', label: 'Gourmet Dining', icon: Utensils },
    { id: 'gym', label: 'Elite Fitness', icon: Dumbbell },
    { id: 'nonsmoking', label: 'Non-Smoking', icon: CigaretteOff },
];

const HOTEL_CATEGORIES = [
    { id: 'hotel', label: 'Hotel' },
    { id: 'motel', label: 'Motel' },
    { id: 'resort', label: 'Resort' },
    { id: 'villa', label: 'Villa' },
    { id: 'apartment', label: 'Service Apartment' },
    { id: 'guesthouse', label: 'Guest House' },
    { id: 'lodge', label: 'Lodge' },
];

const formSchema = z.object({
  hotelName: z.string().min(2, 'Hotel name is required'),
  managerName: z.string().min(3, 'Manager name is required'),
  category: z.string().min(1, 'Category selection required'),
  email: z.string().email('Please enter a valid email.'),
  phoneNumber: z.string().min(9, 'Valid phone number is required'),
  address: z.string().min(5, 'Physical address required'),
  latitude: z.number(),
  longitude: z.number(),
  amenities: z.array(z.string()).min(1, 'Select at least one amenity node'),
  password: z.string()
    .min(8, 'Password must be at least 8 characters.')
    .regex(/[a-z]/, 'Include a lowercase letter.')
    .regex(/[A-Z]/, 'Include an uppercase letter.')
    .regex(/[0-9]/, 'Include a number.'),
});

type HotelFormValue = z.infer<typeof formSchema>;

export default function HotelSignupPage() {
  const router = useRouter();
  const auth = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [autocomplete, setAutocomplete] = useState<google.maps.places.Autocomplete | null>(null);

  const { isLoaded, loadError } = useLoadScript({
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '',
    libraries,
  });

  const form = useForm<HotelFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      hotelName: '', 
      managerName: '', 
      category: 'hotel',
      email: '', 
      phoneNumber: '',
      address: '', 
      latitude: defaultCenter.lat, 
      longitude: defaultCenter.lng,
      amenities: [], 
      password: '',
    },
  });

  const onPlaceChanged = () => {
    if (autocomplete !== null) {
      const place = autocomplete.getPlace();
      if (place.formatted_address) form.setValue('address', place.formatted_address);
      if (place.geometry?.location) {
        form.setValue('latitude', place.geometry.location.lat());
        form.setValue('longitude', place.geometry.location.lng());
      }
    }
  };

  const onSubmit = async (data: HotelFormValue) => {
    setLoading(true);
    if (!auth || !firestore) {
      toast({ variant: 'destructive', title: 'Service Error', description: 'Firebase not initialized.' });
      setLoading(false);
      return;
    }

    try {
      // 1. Create the Auth Node
      const userCredential = await createUserWithEmailAndPassword(auth, data.email, data.password);
      const user = userCredential.user;
      
      const [firstName = 'Hotel', ...lastNameParts] = data.managerName.split(' ');
      const lastName = lastNameParts.join(' ') || 'Manager';
      
      await updateProfile(user, { displayName: data.managerName });

      // 2. ATOMIC CLUSTER SYNCHRONIZATION
      const [userPub, walletPub, hotelPub] = await Promise.all([
          generatePublicIdClient(firestore, 'user'),
          generatePublicIdClient(firestore, 'wallet'),
          generatePublicIdClient(firestore, 'hotel'),
      ]);

      const batch = writeBatch(firestore);
      
      // Node A: Primary Identity Node
      batch.set(doc(firestore, 'users', user.uid), {
          uid: user.uid, 
          id: user.uid, 
          publicId: userPub,
          role: "hotel_manager", 
          active: true,
          firstName, 
          lastName, 
          email: data.email, 
          phoneNumber: data.phoneNumber,
          createdAt: serverTimestamp(), 
          updatedAt: serverTimestamp()
      });
      
      // Node B: Financial Settlement Ledger (Wallet)
      batch.set(doc(firestore, 'wallets', user.uid), {
          uid: user.uid, 
          id: user.uid, 
          publicId: walletPub,
          role: "hotel", 
          balance: 0, 
          points: 0, 
          currency: "₣",
          status: "active", 
          createdAt: serverTimestamp(), 
          updatedAt: serverTimestamp(),
      });

      // Node C: Hospitality Hub Profile
      batch.set(doc(firestore, 'hotels', user.uid), {
        id: user.uid, 
        publicId: hotelPub,
        name: data.hotelName, 
        category: data.category,
        managerId: user.uid,
        email: data.email, 
        phoneNumber: data.phoneNumber, 
        address: data.address,
        location: { latitude: data.latitude, longitude: data.longitude },
        amenities: data.amenities, 
        status: 'active', 
        isVerified: false,
        createdAt: serverTimestamp(), 
        updatedAt: serverTimestamp()
      });

      await batch.commit();
      
      toast({ 
          title: 'Hospitality Node Initialized 🏨', 
          description: "Welcome to the elite hospitality registry. Redirecting to dashboard." 
      });
      
      router.push('/hotel/dashboard');

    } catch (error) {
      console.error("[Hospitality Onboarding] Fatal Error:", error);
      toast({ variant: 'destructive', title: 'Onboarding Failed', description: (error as Error).message });
    } finally {
      setLoading(false);
    }
  };

  if (!isLoaded) return <LoadingSpinner />;

  const signupFormFields = (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <FormField control={form.control} name="hotelName" render={({ field }) => (
                <FormItem>
                    <FormLabel className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Establishment Name</FormLabel>
                    <FormControl>
                        <div className="relative group">
                            <Input className="h-14 lg:h-16 pl-12 rounded-2xl border-border bg-card transition-all focus:border-primary font-bold shadow-inner" placeholder="Eatalyft Palace" {...field} />
                            <Building className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        </div>
                    </FormControl>
                    <FormMessage className="text-[9px] font-bold uppercase" />
                </FormItem>
            )} />
            <FormField control={form.control} name="category" render={({ field }) => (
                <FormItem>
                    <FormLabel className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Property Category</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                            <SelectTrigger className="h-14 lg:h-16 rounded-2xl border-border bg-card transition-all focus:border-primary font-bold shadow-inner pl-12">
                                <Tags className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground" />
                                <SelectValue placeholder="Select Category" />
                            </SelectTrigger>
                        </FormControl>
                        <SelectContent className="rounded-2xl border-border shadow-2xl">
                            {HOTEL_CATEGORIES.map(cat => (
                                <SelectItem key={cat.id} value={cat.id} className="font-bold text-xs uppercase py-3 cursor-pointer">
                                    {cat.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <FormMessage className="text-[9px] font-bold uppercase" />
                </FormItem>
            )} />
        </div>

        <FormField control={form.control} name="managerName" render={({ field }) => (
            <FormItem>
                <FormLabel className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Hub Administrator</FormLabel>
                <FormControl>
                    <div className="relative group">
                        <Input className="h-14 lg:h-16 pl-12 rounded-2xl border-border bg-card transition-all focus:border-primary font-bold shadow-inner" placeholder="Legal Full Name" {...field} />
                        <User className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                    </div>
                </FormControl>
                <FormMessage className="text-[9px] font-bold uppercase" />
            </FormItem>
        )} />

        <section className="space-y-4">
            <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary ml-1 flex items-center gap-2"><MapPin size={14} /> Geospatial Node</h3>
            <div className="bg-secondary/30 rounded-[2rem] p-5 border border-border/50 shadow-inner space-y-6">
                <div className="space-y-2">
                    <Label className="text-[9px] font-black uppercase text-muted-foreground ml-1">Search Terminal</Label>
                    <div className="relative group">
                        <LocateFixed className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <Autocomplete onLoad={setAutocomplete} onPlaceChanged={onPlaceChanged} fields={['formatted_address', 'geometry']}>
                            <Input className="h-14 pl-12 rounded-2xl bg-background border-border/50 font-bold text-sm shadow-sm" placeholder="Search physical address..." {...form.register('address')} />
                        </Autocomplete>
                    </div>
                    <FormMessage className="text-[9px] font-bold uppercase ml-1" />
                </div>
                <div className="relative overflow-hidden rounded-[1.5rem] border border-border/50 shadow-lg">
                    <GoogleMap mapContainerStyle={mapContainerStyle} center={{ lat: form.watch('latitude'), lng: form.watch('longitude') }} zoom={15} options={mapOptions}>
                        <MarkerF position={{ lat: form.watch('latitude'), lng: form.watch('longitude') }} />
                    </GoogleMap>
                </div>
            </div>
        </section>

        <div className="space-y-4 p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 shadow-inner">
            <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary flex items-center gap-2"><Sparkles size={14} /> Amenity Registry</h3>
            <div className="grid grid-cols-2 gap-3 pt-2">
                {AMENITIES.map(amenity => (
                    <label key={amenity.id} className="flex items-center gap-3 p-4 rounded-2xl bg-card border border-border/50 cursor-pointer hover:border-primary/30 transition-all group">
                        <Checkbox checked={form.watch('amenities').includes(amenity.id)} onCheckedChange={(checked) => {
                            const current = form.getValues('amenities');
                            if (checked) form.setValue('amenities', [...current, amenity.id], { shouldValidate: true });
                            else form.setValue('amenities', current.filter(id => id !== amenity.id), { shouldValidate: true });
                        }} />
                        <amenity.icon size={14} className="text-primary opacity-40 group-hover:opacity-100 transition-opacity" />
                        <span className="text-[10px] font-black uppercase tracking-widest truncate">{amenity.label}</span>
                    </label>
                ))}
            </div>
            <FormMessage className="text-[9px] font-bold uppercase text-destructive" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <FormField control={form.control} name="email" render={({ field }) => (
                <FormItem>
                    <FormLabel className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Corporate Email</FormLabel>
                    <FormControl><Input className="h-14 lg:h-16 rounded-2xl bg-secondary/50 border-none font-bold shadow-inner px-6" type="email" {...field} /></FormControl>
                    <FormMessage className="text-[9px] font-bold uppercase" />
                </FormItem>
            )} />
            <FormField control={form.control} name="password" render={({ field }) => (
                <FormItem>
                    <FormLabel className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Access Key</FormLabel>
                    <FormControl>
                        <div className="relative group">
                            <Input type={showPassword ? 'text' : 'password'} className="h-14 lg:h-16 rounded-2xl bg-secondary/50 border-none font-bold pr-12 shadow-inner px-6" {...field} />
                            <button type="button" className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary transition-colors" onClick={() => setShowPassword(!showPassword)}>
                                <ArrowRight className={cn("size-5 transition-transform", showPassword && "rotate-180")} />
                            </button>
                        </div>
                    </FormControl>
                    <FormMessage className="text-[9px] font-bold uppercase" />
                </FormItem>
            )} />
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
                Hospitality nodes are end-to-end synchronized with the EataPay financial grid. Verification required for booking manifest authorization.
            </p>
        </div>

        <Button type="submit" className="w-full bg-primary hover:bg-red-600 text-white font-black text-base h-16 lg:h-20 rounded-3xl shadow-2xl active:scale-[0.98] transition-all flex items-center justify-between px-10 group relative overflow-hidden" disabled={loading}>
             <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
             <div className="flex items-center gap-4 relative z-10">
                {loading ? <Loader2 className="animate-spin size-6" /> : <Activity className="size-6" />}
                <span>{loading ? 'SYNCHRONIZING...' : 'INITIALIZE HOTEL NODE'}</span>
             </div>
             <ArrowRight size={24} className="relative z-10 group-hover:translate-x-1 transition-transform" />
        </Button>
    </form>
  );

  return (
    <AuthForm
      form={form} activeTab="signup" formFields={signupFormFields}
      loading={loading} googleLoading={false} handleGoogleSignIn={() => {}}
      title="Hotel Onboarding" subtitle="Register your property with the Eatalyft hospitality cluster."
      heroTitle="ELITE STAYS" heroSubtitle="High-Fidelity Hospitality"
      loginUrl="/login/hotel" signupUrl="/signup/hotel"
    />
  );
}
