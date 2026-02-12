'use client';

import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, Controller } from 'react-hook-form';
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
import { User, Wrench, Phone, Mail, Lock, ArrowRight, MapPin, LocateFixed, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { GoogleMap, useLoadScript, Autocomplete, MarkerF } from '@react-google-maps/api';
import LoadingSpinner from '@/components/loading-spinner';

const libraries: ("places")[] = ["places"];

const mapContainerStyle = {
  width: '100%',
  height: '250px',
  borderRadius: '1.5rem',
};

const defaultCenter = {
  lat: 4.04827,
  lng: 9.70428,
};

const mapOptions = {
    disableDefaultUI: true,
    zoomControl: true,
    styles: [
        { elementType: "geometry", stylers: [{ color: "#242f3e" }] },
        { featureType: "road", elementType: "geometry", stylers: [{ color: "#38414e" }] },
    ],
};

const formSchema = z.object({
  firstName: z.string().min(1, 'First name required'),
  lastName: z.string().min(1, 'Last name required'),
  email: z.string().email('Invalid email'),
  phoneNumber: z.string().min(9, 'Valid phone required'),
  specialty: z.string().min(1, 'Specialty required'),
  ratePerHour: z.coerce.number().min(500, 'Min ₣500/hr'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
  address: z.string().min(5, 'Operational address required'),
  latitude: z.number(),
  longitude: z.number(),
});

type HandymanFormValue = z.infer<typeof formSchema>;

export default function HandymanSignupPage() {
  const router = useRouter();
  const auth = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [autocomplete, setAutocomplete] = useState<google.maps.places.Autocomplete | null>(null);

  const { isLoaded } = useLoadScript({
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '',
    libraries,
  });

  const form = useForm<HandymanFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: { 
        firstName: '', 
        lastName: '', 
        email: '', 
        phoneNumber: '', 
        specialty: 'repair', 
        ratePerHour: 2000, 
        password: '',
        address: '',
        latitude: defaultCenter.lat,
        longitude: defaultCenter.lng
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

  const onSubmit = async (data: HandymanFormValue) => {
    setLoading(true);
    if (!auth || !firestore) {
      toast({ variant: 'destructive', title: 'Service Error', description: 'Firebase not initialized.' });
      setLoading(false);
      return;
    }

    try {
      const userCredential = await createUserWithEmailAndPassword(auth, data.email, data.password);
      const user = userCredential.user;
      await updateProfile(user, { displayName: `${data.firstName} ${data.lastName}` });

      const batch = writeBatch(firestore);
      
      const userRef = doc(firestore, 'users', user.uid);
      batch.set(userRef, {
          id: user.uid,
          uid: user.uid,
          role: "handyman",
          active: true,
          firstName: data.firstName,
          lastName: data.lastName,
          email: data.email,
          phoneNumber: data.phoneNumber,
          createdAt: serverTimestamp(),
      });
      
      const walletRef = doc(firestore, 'wallets', user.uid);
      batch.set(walletRef, {
          id: user.uid,
          uid: user.uid,
          role: "handyman",
          balance: 0,
          points: 0,
          currency: "₣",
          status: "active",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
      });

      const proRef = doc(firestore, 'handymen', user.uid);
      batch.set(proRef, {
        id: user.uid,
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        phoneNumber: data.phoneNumber,
        specialty: data.specialty,
        ratePerHour: data.ratePerHour,
        location: { latitude: data.latitude, longitude: data.longitude },
        address: data.address,
        isVerified: false,
        isTopRated: false,
        jobsCompleted: 0,
        rating: 5.0,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      toast({ title: 'Application Registered', description: "Professional node initialized. Welcome to FixHub." });
      
      router.push('/handyman/dashboard');
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Registration Failed', description: error.message });
    } finally {
      setLoading(false);
    }
  };

  if (!isLoaded) return <LoadingSpinner />;

  const signupFormFields = (
    <div className="space-y-5">
        <div className="grid grid-cols-2 gap-4">
            <FormField control={form.control} name="firstName" render={({ field }) => (
                <FormItem><FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">First Name</FormLabel><FormControl><Input className="h-14 pl-12 rounded-xl border-border bg-card font-bold" {...field} /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="lastName" render={({ field }) => (
                <FormItem><FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Last Name</FormLabel><FormControl><Input className="h-14 pl-12 rounded-xl border-border bg-card font-bold" {...field} /></FormControl><FormMessage /></FormItem>
            )} />
        </div>

        <section className="space-y-4 p-5 rounded-[2rem] bg-secondary/30 border border-border/50 shadow-inner">
            <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary ml-1 flex items-center gap-2">Node Hub Location</h3>
            <div className="relative mb-4 group">
                <LocateFixed className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary" />
                <Autocomplete onLoad={setAutocomplete} onPlaceChanged={onPlaceChanged} fields={['formatted_address', 'geometry']}>
                    <Input className="h-12 pl-10 rounded-xl bg-background border-border/50 font-bold text-sm" placeholder="Search service address..." {...form.register('address')} />
                </Autocomplete>
            </div>
            <div className="relative overflow-hidden rounded-2xl border border-border/50 h-[200px]">
                <GoogleMap mapContainerStyle={mapContainerStyle} center={{ lat: form.watch('latitude'), lng: form.watch('longitude') }} zoom={15} options={mapOptions}>
                    <MarkerF position={{ lat: form.watch('latitude'), lng: form.watch('longitude') }} draggable={true} onDragEnd={(e) => { if(e.latLng) { form.setValue('latitude', e.latLng.lat()); form.setValue('longitude', e.latLng.lng()); }}} />
                </GoogleMap>
            </div>
        </section>

        <div className="grid grid-cols-2 gap-4">
            <FormField control={form.control} name="specialty" render={({ field }) => (
                <FormItem>
                    <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Technical Vertical</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl><SelectTrigger className="h-14 rounded-xl bg-card border-border font-bold"><SelectValue /></SelectTrigger></FormControl>
                        <SelectContent>
                            <SelectItem value="plumbing">Plumbing</SelectItem>
                            <SelectItem value="electrical">Electrical</SelectItem>
                            <SelectItem value="carpentry">Carpentry</SelectItem>
                            <SelectItem value="repair">General Repair</SelectItem>
                            <SelectItem value="painting">Painting</SelectItem>
                            <SelectItem value="barber">Barber</SelectItem>
                            <SelectItem value="nailtech">Nail Tech</SelectItem>
                            <SelectItem value="hairstylist">Hair Stylist</SelectItem>
                            <SelectItem value="tailor">Tailor</SelectItem>
                            <SelectItem value="mechanic">Mechanic</SelectItem>
                        </SelectContent>
                    </Select>
                </FormItem>
            )} />
            <FormField control={form.control} name="ratePerHour" render={({ field }) => (
                <FormItem><FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Rate (₣/hr)</FormLabel><FormControl><Input type="number" className="h-14 pl-12 rounded-xl border-border bg-card font-black" {...field} /></FormControl><FormMessage /></FormItem>
            )} />
        </div>
        <FormField control={form.control} name="phoneNumber" render={({ field }) => (
            <FormItem><FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Mobile Proxy</FormLabel><FormControl><Input className="h-14 pl-12 rounded-xl border-border bg-card font-bold" placeholder="+237..." {...field} /></FormControl><FormMessage /></FormItem>
        )} />
        <FormField control={form.control} name="email" render={({ field }) => (
            <FormItem><FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Professional Email</FormLabel><FormControl><Input className="h-14 pl-12 rounded-xl border-border bg-card font-bold" {...field} /></FormControl><FormMessage /></FormItem>
        )} />
        <FormField control={form.control} name="password" render={({ field }) => (
            <FormItem><FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Security Key</FormLabel><FormControl><Input type="password" className="h-14 pl-12 rounded-xl border-border bg-card font-bold" {...field} /></FormControl><FormMessage /></FormItem>
        )} />
        
        <div className="p-4 rounded-xl bg-primary/5 border border-primary/10 flex items-start gap-3">
            <ShieldCheck className="size-4 text-primary shrink-0 mt-0.5" />
            <p className="text-[9px] font-bold text-muted-foreground leading-relaxed uppercase">
                End-to-end mission encryption active. Every technical shift is recorded in the platform ledger.
            </p>
        </div>

        <Button onClick={form.handleSubmit(onSubmit)} className="w-full bg-primary hover:bg-red-600 text-white font-black text-lg h-16 rounded-xl shadow-lg shadow-primary/20 transition-all active:scale-[0.98] mt-4">INITIALIZE PRO NODE</Button>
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
      title="Pro Onboarding"
      subtitle="Join Cameroon's elite technical service network."
      heroTitle="FIXHUB PRO"
      heroSubtitle="Technical Precision Center"
      loginUrl="/login/handyman"
      signupUrl="/signup/handyman"
    />
  );
}
