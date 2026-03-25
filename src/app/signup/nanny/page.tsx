'use client';

import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { useAuth } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { AuthForm } from '@/components/auth-form';
import { User, Baby, Phone, Mail, Lock, ArrowRight, Sparkles, LocateFixed, MapPin, ShieldCheck, Camera, Loader2, UploadCloud, FileText, Activity, Shield } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { GoogleMap, useLoadScript, Autocomplete, MarkerF } from '@react-google-maps/api';
import LoadingSpinner from '@/components/loading-spinner';
import { createNannyAction } from '@/app/admin/admin-actions';
import { useS3Upload } from '@/hooks/use-s3-upload';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import Image from 'next/image';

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
  serviceType: z.string().min(1, 'Please select your professional category'),
  ratePerHour: z.coerce.number().min(500, 'Min ₣500/hr'),
  password: z.string()
    .min(8, 'Password must be at least 8 characters.')
    .regex(/[a-z]/, 'Include a lowercase letter.')
    .regex(/[A-Z]/, 'Include an uppercase letter.')
    .regex(/[0-9]/, 'Include a number.'),
  address: z.string().min(5, 'Operational address required'),
  latitude: z.number(),
  longitude: z.number(),
});

type NannyFormValue = z.infer<typeof formSchema>;

export default function NannySignupPage() {
  const router = useRouter();
  const auth = useAuth();
  const { toast } = useToast();
  const { uploadFile, isUploading } = useS3Upload();
  
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [autocomplete, setAutocomplete] = useState<google.maps.places.Autocomplete | null>(null);
  const [syncedAvatarUrl, setSyncedAvatarUrl] = useState<string | null>(null);
  const [syncedDocs, setSyncedDocs] = useState<string[]>([]);

  const { isLoaded } = useLoadScript({
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '',
    libraries,
  });

  const form = useForm<NannyFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: { 
        firstName: '', 
        lastName: '', 
        email: '', 
        phoneNumber: '', 
        serviceType: 'nanny', 
        ratePerHour: 2500, 
        password: '',
        address: '',
        latitude: defaultCenter.lat,
        longitude: defaultCenter.lng
    },
  });

  const handleAvatarSync = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const result = await uploadFile(file, 'nannies');
      if (result) {
          setSyncedAvatarUrl(result.publicUrl);
          toast({ title: "Visual Node Synced" });
      }
  };

  const handleDocSync = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const result = await uploadFile(file, 'nannies');
      if (result) {
          setSyncedDocs(prev => [...prev, result.publicUrl]);
          toast({ title: "Credential Logged" });
      }
  };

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

  const onSubmit = async (data: NannyFormValue) => {
    setLoading(true);
    if (!auth) {
      toast({ variant: 'destructive', title: 'Service Error', description: 'Auth not initialized.' });
      setLoading(false);
      return;
    }

    try {
      const result = await createNannyAction({
          ...data,
          profileImageUrl: syncedAvatarUrl ?? undefined,
          documents: syncedDocs
      });
      
      if (result.success) {
          await signInWithEmailAndPassword(auth, data.email, data.password);
          toast({ title: 'Identity Deployed', description: "Caregiver node initialized. Welcome to LyftCare." });
          router.push('/nanny/dashboard');
      } else {
          throw new Error((result as { error?: string }).error);
      }
    } catch (error) {
toast({ title: "Error", description: (error as Error).message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  if (!isLoaded) return <LoadingSpinner />;

  const signupFormFields = (
    <div className="space-y-5">
        <section className="flex flex-col items-center py-8 bg-secondary/30 rounded-[2.5rem] border border-border/50 shadow-inner relative group">
            <div className="size-28 rounded-[2rem] overflow-hidden relative border-2 border-primary/20 shadow-xl bg-background flex items-center justify-center">
                {syncedAvatarUrl ? (
                    <Image src={syncedAvatarUrl} alt="Avatar" fill className="object-cover" unoptimized={syncedAvatarUrl.startsWith('blob:')} />
                ) : (
                    <User size={32} className="text-muted-foreground opacity-20" />
                )}
                {isUploading && <div className="absolute inset-0 bg-black/40 flex items-center justify-center z-20"><Loader2 className="animate-spin text-white" /></div>}
            </div>
            <input type="file" id="nanny-avatar-sync" className="sr-only" onChange={handleAvatarSync} accept="image/*" disabled={isUploading} />
            <Label htmlFor="nanny-avatar-sync" className="mt-4 px-5 h-10 rounded-xl bg-primary text-white font-black uppercase text-[8px] tracking-[0.2em] cursor-pointer hover:bg-red-600 transition-all shadow-lg active:scale-95 flex items-center gap-2">
                <Camera size={14} /> {isUploading ? 'SYNCING...' : 'SYNC PORTRAIT'}
            </Label>
        </section>

        <div className="grid grid-cols-2 gap-4">
            <FormField control={form.control} name="firstName" render={({ field }) => (
                <FormItem>
                    <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">First Name</FormLabel>
                    <FormControl>
                        <Input className="h-14 pl-6 rounded-xl border-border bg-card font-bold shadow-inner" {...field} />
                    </FormControl>
                    <FormMessage />
                </FormItem>
            )} />
            <FormField control={form.control} name="lastName" render={({ field }) => (
                <FormItem>
                    <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Last Name</FormLabel>
                    <FormControl>
                        <Input className="h-14 pl-6 rounded-xl border-border bg-card font-bold shadow-inner" {...field} />
                    </FormControl>
                    <FormMessage />
                </FormItem>
            )} />
        </div>

        <section className="space-y-4">
            <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                    <FileText size={14} className="text-primary" />
                    <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Verification Proof</h3>
                </div>
                <Badge variant="outline" className="text-[8px] font-black">{syncedDocs.length} NODES</Badge>
            </div>
            <div className="grid grid-cols-3 gap-3">
                {syncedDocs.map((url, i) => (
                    <div key={i} className="aspect-square rounded-2xl relative overflow-hidden border border-border">
                        <Image src={url} alt="" fill className="object-cover" unoptimized={url.startsWith('blob:')} />
                    </div>
                ))}
                <label className="aspect-square rounded-2xl border-2 border-dashed border-border/50 flex flex-col items-center justify-center gap-2 cursor-pointer hover:bg-secondary transition-all">
                    <input type="file" className="sr-only" onChange={handleDocSync} accept="image/*" disabled={isUploading} />
                    <UploadCloud size={20} className="text-muted-foreground" />
                    <span className="text-[7px] font-black uppercase">Add Proof</span>
                </label>
            </div>
        </section>

        <section className="space-y-4 p-5 rounded-[2rem] bg-secondary/30 border border-border/50 shadow-inner">
            <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary ml-1 flex items-center gap-2">Care Hub Location</h3>
            <div className="relative mb-4 group">
                <LocateFixed className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                <Autocomplete onLoad={setAutocomplete} onPlaceChanged={onPlaceChanged} fields={['formatted_address', 'geometry']}>
                    <Input className="h-12 pl-10 rounded-xl bg-background border-border/50 font-bold text-sm shadow-inner" placeholder="Search care address..." {...form.register('address')} />
                </Autocomplete>
            </div>
            <div className="relative overflow-hidden rounded-2xl border border-border/50 h-[200px]">
                <GoogleMap mapContainerStyle={mapContainerStyle} center={{ lat: form.watch('latitude'), lng: form.watch('longitude') }} zoom={15} options={mapOptions}>
                    <MarkerF position={{ lat: form.watch('latitude'), lng: form.watch('longitude') }} draggable={true} onDragEnd={(e) => { if(e.latLng) { form.setValue('latitude', e.latLng.lat()); form.setValue('longitude', e.latLng.lng()); }}} />
                </GoogleMap>
            </div>
        </section>

        <div className="grid grid-cols-2 gap-4">
            <FormField control={form.control} name="serviceType" render={({ field }) => (
                <FormItem>
                    <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Care Segment</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                            <SelectTrigger className="h-14 rounded-xl bg-card border-border font-bold shadow-inner">
                                <SelectValue placeholder="Select Role" />
                            </SelectTrigger>
                        </FormControl>
                        <SelectContent className="rounded-2xl shadow-2xl">
                            <SelectItem value="nanny">Nanny Services</SelectItem>
                            <SelectItem value="cleaning">Professional Cleaning</SelectItem>
                            <SelectItem value="both">Hybrid Care</SelectItem>
                        </SelectContent>
                    </Select>
                    <FormMessage />
                </FormItem>
            )} />
            <FormField control={form.control} name="ratePerHour" render={({ field }) => (
                <FormItem>
                    <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Rate (₣/hr)</FormLabel>
                    <FormControl>
                        <Input type="number" className="h-14 pl-6 rounded-xl border-border bg-card font-black shadow-inner" {...field} />
                    </FormControl>
                    <FormMessage />
                </FormItem>
            )} />
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField control={form.control} name="phoneNumber" render={({ field }) => (
                <FormItem>
                    <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Mobile Contact</FormLabel>
                    <FormControl>
                        <Input className="h-14 pl-6 rounded-xl border-border bg-card font-bold shadow-inner" placeholder="+237..." {...field} />
                    </FormControl>
                    <FormMessage />
                </FormItem>
            )} />
            <FormField control={form.control} name="email" render={({ field }) => (
                <FormItem>
                    <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Business Email</FormLabel>
                    <FormControl>
                        <Input className="h-14 pl-6 rounded-xl border-border bg-card font-bold shadow-inner" {...field} />
                    </FormControl>
                    <FormMessage />
                </FormItem>
            )} />
        </div>

        <FormField control={form.control} name="password" render={({ field }) => (
            <FormItem>
                <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Access Key</FormLabel>
                <FormControl>
                    <div className="relative group">
                        <Input type={showPassword ? 'text' : 'password'} className="h-14 lg:h-16 pl-12 pr-12 rounded-2xl border-border bg-card transition-all focus:border-primary font-bold shadow-inner" placeholder="••••••••" {...field} />
                        <Lock className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <button type="button" className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary transition-colors" onClick={() => setShowPassword(!showPassword)}>
                            <ArrowRight className={cn("size-5 transition-transform", showPassword && "rotate-180")} />
                        </button>
                    </div>
                </FormControl>
                <FormMessage />
            </FormItem>
        )} />

        <div className="p-6 rounded-[2rem] bg-primary/5 border border-primary/10 flex items-start gap-4 mt-2">
            <ShieldCheck size={20} className="text-primary shrink-0 mt-0.5" />
            <p className="text-[10px] font-bold text-muted-foreground leading-relaxed uppercase tracking-widest opacity-60">
                End-to-end mission encryption active. Every care shift is recorded in the platform ledger. Node AM-04 active.
            </p>
        </div>

        <Button onClick={form.handleSubmit(onSubmit)} disabled={loading || isUploading} className="w-full bg-primary hover:bg-red-600 text-white font-black text-lg h-16 lg:h-20 rounded-3xl shadow-2xl active:scale-[0.98] transition-all flex items-center justify-between px-10 group relative overflow-hidden mt-4">
             <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
             <div className="flex items-center gap-4 relative z-10">
                {loading ? <Loader2 className="animate-spin size-6" /> : <Baby className="size-6" />}
                <span className="tracking-[0.2em] uppercase">{loading ? 'SYNCHRONIZING...' : 'INITIALIZE CARE NODE'}</span>
             </div>
             <ArrowRight className="group-hover:translate-x-1 transition-transform h-6 w-6 relative z-10"/>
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
      title="Care Onboarding"
      subtitle="Join Cameroon's elite professional caregiver network."
      heroTitle="LYFTCARE HUB"
      heroSubtitle="Elite Home Assistance"
      loginUrl="/login/nanny"
      signupUrl="/signup/nanny"
    />
  );
}
