'use client';

import { useState, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, Controller } from 'react-hook-form';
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
import { User, Building, MapPin, Phone, Mail, Lock, ArrowRight, Clock, Image as ImageIcon, Map as MapIcon, LocateFixed } from 'lucide-react';
import { cn } from '@/lib/utils';
import { GoogleMap, useLoadScript, Autocomplete, MarkerF } from '@react-google-maps/api';
import LoadingSpinner from '@/components/loading-spinner';
import { Label } from '@/components/ui/label';

const libraries: ("places")[] = ["places"];

const mapContainerStyle = {
  width: '100%',
  height: '250px',
  borderRadius: '1.5rem',
};

const defaultCenter = {
  lat: 4.04827, // Douala
  lng: 9.70428,
};

const mapOptions = {
    disableDefaultUI: true,
    zoomControl: true,
    styles: [
        { elementType: "geometry", stylers: [{ color: "#242f3e" }] },
        { elementType: "labels.text.stroke", stylers: [{ color: "#242f3e" }] },
        { elementType: "labels.text.fill", stylers: [{ color: "#746855" }] },
        { featureType: "road", elementType: "geometry", stylers: [{ color: "#38414e" }] },
    ],
};

const formSchema = z.object({
  ownerName: z.string().min(3, 'Owner name is required'),
  vendorName: z.string().min(2, 'Business name is required'),
  address: z.string().min(5, 'Business address is required'),
  latitude: z.number(),
  longitude: z.number(),
  phoneNumber: z.string().min(1, 'Business phone number is required'),
  email: z.string().email('Please enter a valid email.'),
  password: z.string()
    .min(8, 'Password must be at least 8 characters.')
    .regex(/[a-z]/, 'Include a lowercase letter.')
    .regex(/[A-Z]/, 'Include an uppercase letter.')
    .regex(/[0-9]/, 'Include a number.'),
  estimatedPrepTime: z.coerce.number().min(1, 'Minimum 1 minute required'),
  photoUrl: z.string().url('Invalid URL format').optional().or(z.literal('')),
});

type VendorFormValue = z.infer<typeof formSchema>;

export default function VendorSignupPage() {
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

  const form = useForm<VendorFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      ownerName: '',
      vendorName: '',
      address: '',
      latitude: defaultCenter.lat,
      longitude: defaultCenter.lng,
      phoneNumber: '',
      email: '',
      password: '',
      estimatedPrepTime: 25,
      photoUrl: '',
    },
  });

  const onPlaceChanged = () => {
    if (autocomplete !== null) {
      const place = autocomplete.getPlace();
      if (place.formatted_address) {
        form.setValue('address', place.formatted_address);
      }
      if (place.geometry?.location) {
        form.setValue('latitude', place.geometry.location.lat());
        form.setValue('longitude', place.geometry.location.lng());
      }
    }
  };

  const onMapClick = useCallback((e: google.maps.MapMouseEvent) => {
    if (e.latLng) {
        form.setValue('latitude', e.latLng.lat());
        form.setValue('longitude', e.latLng.lng());
        
        const geocoder = new window.google.maps.Geocoder();
        geocoder.geocode({ location: e.latLng }, (results, status) => {
            if (status === 'OK' && results?.[0]) {
                form.setValue('address', results[0].formatted_address);
            }
        });
    }
  }, [form]);

  const onSubmit = async (data: VendorFormValue) => {
    setLoading(true);
    if (!auth || !firestore) {
      toast({ variant: 'destructive', title: 'Service Error', description: 'Firebase not initialized.' });
      setLoading(false);
      return;
    }

    try {
      const userCredential = await createUserWithEmailAndPassword(auth, data.email, data.password);
      const user = userCredential.user;
      
      await updateProfile(user, { displayName: data.ownerName });

      const [userPub, walletPub, vendorPub] = await Promise.all([
          generatePublicIdClient(firestore, 'user'),
          generatePublicIdClient(firestore, 'wallet'),
          generatePublicIdClient(firestore, 'vendor'),
      ]);

      const batch = writeBatch(firestore);
      
      const userRef = doc(firestore, 'users', user.uid);
      const [firstName, ...lastNameParts] = data.ownerName.split(' ');
      const lastName = lastNameParts.join(' ');
      
      batch.set(userRef, {
          uid: user.uid,
          publicId: userPub,
          role: "vendor",
          active: true,
          firstName: firstName,
          lastName: lastName,
          email: data.email,
          phoneNumber: data.phoneNumber,
          createdAt: serverTimestamp(),
      });
      
      const walletRef = doc(firestore, 'wallets', user.uid);
      batch.set(walletRef, {
          uid: user.uid,
          id: user.uid,
          publicId: walletPub,
          role: "vendor",
          balance: 0,
          points: 0,
          currency: "₣",
          status: "active",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
      });

      const vendorRef = doc(firestore, 'vendors', user.uid);
      batch.set(vendorRef, {
        id: user.uid,
        publicId: vendorPub,
        name: data.vendorName,
        address: data.address,
        location: {
            latitude: data.latitude,
            longitude: data.longitude
        },
        ownerId: user.uid,
        email: data.email,
        phoneNumber: data.phoneNumber,
        estimatedPrepTime: data.estimatedPrepTime,
        photoUrl: data.photoUrl || null,
        status: 'pending_approval',
        isOpen: true,
        isVerified: false,
        cuisine: [],
        description: "",
        slogan: "",
        walletBalance: 0,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      
      toast({
        title: 'Network Synchronized',
        description: "Welcome to the Eatz partner node. Verification is in progress.",
      });

      router.push('/vendor/dashboard');

    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Registration Failed',
        description: (error as Error).message || 'An unexpected error occurred.',
      });
    } finally {
      setLoading(false);
    }
  };

  if (!isLoaded) return <LoadingSpinner />;

  const signupFormFields = (
    <div className="space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField
                control={form.control}
                name="ownerName"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Owner Alias</FormLabel>
                        <FormControl>
                            <div className="relative group">
                                <Input className="h-14 pl-12 rounded-xl border-border bg-card transition-all focus:border-primary font-bold shadow-inner" placeholder="John Doe" {...field} />
                                <User className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            </div>
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                )}
            />
            <FormField
                control={form.control}
                name="vendorName"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Business Identity</FormLabel>
                        <FormControl>
                            <div className="relative group">
                                <Input className="h-14 pl-12 rounded-xl border-border bg-card transition-all focus:border-primary font-bold shadow-inner" placeholder="Eatz Hub Alpha" {...field} />
                                <Building className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            </div>
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                )}
            />
        </div>

        <section className="space-y-4">
            <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary ml-1 flex items-center gap-2">
                <MapIcon size={14} /> Kitchen Node Location
            </h3>
            <div className="bg-secondary/30 rounded-[2rem] p-5 border border-border/50 shadow-inner space-y-6">
                <div className="space-y-2">
                    <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground ml-1">Search Address</Label>
                    <div className="relative group">
                        <LocateFixed className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <Autocomplete 
                            onLoad={setAutocomplete} 
                            onPlaceChanged={onPlaceChanged}
                            fields={['formatted_address', 'geometry']}
                        >
                            <Input 
                                className="h-14 pl-12 rounded-2xl bg-background border-border/50 font-bold text-sm shadow-sm" 
                                placeholder="Search for your kitchen address..." 
                                {...form.register('address')}
                            />
                        </Autocomplete>
                    </div>
                </div>

                <div className="relative overflow-hidden rounded-[1.5rem] border border-border/50 shadow-lg">
                    <GoogleMap
                        mapContainerStyle={mapContainerStyle}
                        center={{ lat: form.watch('latitude'), lng: form.watch('longitude') }}
                        zoom={15}
                        options={mapOptions}
                        onClick={onMapClick}
                    >
                        <MarkerF 
                            position={{ lat: form.watch('latitude'), lng: form.watch('longitude') }}
                            draggable={true}
                            onDragEnd={(e) => {
                                if (e.latLng) {
                                    form.setValue('latitude', e.latLng.lat());
                                    form.setValue('longitude', e.latLng.lng());
                                }
                            }}
                        />
                    </GoogleMap>
                    <div className="absolute bottom-4 left-4 bg-background/90 backdrop-blur-md px-3 py-1.5 rounded-xl border border-border/50 shadow-sm">
                        <p className="text-[8px] font-black uppercase tracking-widest text-primary">Precision Sync Active</p>
                    </div>
                </div>
                <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest text-center px-4">
                    Move the pin or search to accurately set your location. This is used for the 20km customer discovery radius.
                </p>
            </div>
        </section>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField
                control={form.control}
                name="estimatedPrepTime"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Estimated Prep (Mins)</FormLabel>
                        <FormControl>
                            <div className="relative group">
                                <Input type="number" className="h-14 pl-12 rounded-xl border-border bg-card transition-all focus:border-primary" placeholder="25" {...field} />
                                <Clock className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            </div>
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                )}
            />
            <FormField
                control={form.control}
                name="photoUrl"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Visual Node URL</FormLabel>
                        <FormControl>
                            <div className="relative group">
                                <Input className="h-14 pl-12 rounded-xl border-border bg-card transition-all focus:border-primary font-mono text-xs" placeholder="https://..." {...field} />
                                <ImageIcon className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            </div>
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                )}
            />
        </div>

        <FormField
            control={form.control}
            name="phoneNumber"
            render={({ field }) => (
                <FormItem>
                    <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Support Terminal (Phone)</FormLabel>
                    <FormControl>
                        <div className="relative group">
                            <Input className="h-14 pl-12 rounded-xl border-border bg-card transition-all focus:border-primary" placeholder="+237 6XX XXX XXX" type="tel" {...field} />
                            <Phone className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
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
                    <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Business Proxy (Email)</FormLabel>
                    <FormControl>
                        <div className="relative group">
                            <Input className="h-14 pl-12 rounded-xl border-border bg-card transition-all focus:border-primary" placeholder="partner@eatz.cm" {...field} />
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
                    <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Master Password</FormLabel>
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

        <Button type="submit" className="w-full bg-primary hover:bg-red-600 text-white font-black text-lg h-16 rounded-xl shadow-lg shadow-primary/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2 group mt-4" disabled={loading}>
             <span>{loading ? 'REGISTERING...' : 'INITIALIZE BUSINESS NODE'}</span>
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
      title="Partner Registration"
      subtitle="Connect your kitchen to the Eatz culinary network."
      heroTitle="EATZ PARTNER"
      heroSubtitle="Culinary Growth Hub"
      loginUrl="/vendor/login"
      signupUrl="/vendor/signup"
    />
  );
}
