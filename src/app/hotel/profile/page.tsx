'use client';

/**
 * @fileOverview Redefined Hospitality Professional Terminal.
 * High-fidelity identity management synchronized with EataSync S3 and Firestore.
 */

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { useUser, useDoc, useFirestore, useMemoFirebase, useAuth } from '@/firebase';
import { doc, updateDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { supabase } from '@/lib/supabase/client';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { 
    ArrowLeft, 
    Edit, 
    Star, 
    ShieldCheck, 
    Activity, 
    LogOut,
    Camera,
    Loader2,
    UploadCloud,
    Globe,
    MapPin,
    Building,
    Phone,
    Mail,
    Settings,
    ChevronRight,
    Wifi,
    Waves,
    Car,
    Utensils,
    Dumbbell,
    CigaretteOff,
    Sparkles,
    LocateFixed,
    Save
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { VerifiedBadge } from '@/components/ui/verified-badge';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useS3Upload } from '@/hooks/use-s3-upload';
import { GoogleMap } from '@react-google-maps/api';
import { AdvancedMarker } from '@/components/advanced-marker';
import { useGoogleMaps } from '@/hooks/use-google-maps';
import { InAppPlaceAutocomplete } from '@/components/in-app-place-autocomplete';
import { Checkbox } from '@/components/ui/checkbox';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PWAInstallButton } from '@/components/pwa-install-button';
import PWAInstallCard from '@/components/PWAInstallCard';

const libraries: never[] = [];
const mapContainerStyle = { width: '100%', height: '300px', borderRadius: '2rem' };
const defaultCenter = { lat: 4.04827, lng: 9.70428 };
const mapOptions = {
    disableDefaultUI: true,
    mapId: process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID ?? 'DEMO_MAP_ID', 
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

const profileSchema = z.object({
    name: z.string().min(2, "Hotel name required"),
    slogan: z.string().optional(),
    description: z.string().min(10, "Minimum description required"),
    phoneNumber: z.string().min(1, "Valid phone required"),
    address: z.string().min(5, "Address required"),
    city: z.string().optional(),
    category: z.string().optional(),
    amenities: z.array(z.string()),
    latitude: z.number(),
    longitude: z.number(),
    pricePerNight: z.coerce.number().min(0).optional(),
    checkInTime: z.string().optional(),
    checkOutTime: z.string().optional(),
    cancellationPolicy: z.string().optional(),
});

type ProfileValues = z.infer<typeof profileSchema>;

export default function HotelProfilePage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const auth = useAuth();
    const router = useRouter();
    const { toast } = useToast();
    const { uploadFile, isUploading } = useS3Upload();
    
    const [isSaving, setIsSaving] = useState(false);

    const { isLoaded, loadError } = useGoogleMaps();

    const hotelRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'hotels', user.uid);
    }, [user, firestore]);

    const { data: hotel, isLoading: isHotelLoading } = useDoc<any>(hotelRef);

    const form = useForm<ProfileValues>({
        resolver: zodResolver(profileSchema),
        values: {
            name: hotel?.name || '',
            slogan: hotel?.slogan || '',
            description: hotel?.description || '',
            phoneNumber: hotel?.phoneNumber || '',
            address: hotel?.address || '',
            city: hotel?.city || '',
            category: hotel?.category || 'hotel',
            amenities: hotel?.amenities || [],
            latitude: hotel?.location?.latitude || defaultCenter.lat,
            longitude: hotel?.location?.longitude || defaultCenter.lng,
            pricePerNight: hotel?.pricePerNight ?? undefined,
            checkInTime: hotel?.checkInTime || '14:00',
            checkOutTime: hotel?.checkOutTime || '11:00',
            cancellationPolicy: hotel?.cancellationPolicy || '',
        }
    });

    const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !hotelRef) return;

        const result = await uploadFile(file, 'hotels', { docType: 'hero_photo', role: 'hotel' });
        if (result) {
            await updateDoc(hotelRef, {
                photoUrl: result.publicUrl,
                updatedAt: serverTimestamp()
            });
            toast({ title: "Hero Media Synced", description: "Establishment visual manifest updated." });
        }
    };

    const handleLogout = async () => {
        const { performLogout } = await import('@/lib/logout');
        await performLogout(null, '/hotel/login');
    };

    const onSubmit = async (data: ProfileValues) => {
        if (!hotelRef) return;
        setIsSaving(true);
        try {
            await updateDoc(hotelRef, {
                ...data,
                location: { latitude: data.latitude, longitude: data.longitude },
                updatedAt: serverTimestamp(),
            });
            toast({ title: "Intelligence Synchronized", description: "Property profile node has been updated." });
        } catch (error) {
toast({ title: "Error", description: (error as Error).message, variant: "destructive" });
        } finally {
            setIsSaving(false);
        }
    };

    if (isUserLoading || isHotelLoading || !isLoaded) return <LoadingSpinner />;
    if (!hotel) return <div className="p-20 text-center uppercase font-black opacity-20">Establishment Node Offline</div>;

    return (
        <div className="flex-1 flex flex-col space-y-10 animate-in fade-in duration-1000 p-6 md:p-10 lg:p-12">
            <header className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                <div className="flex items-center gap-4">
                    <div className="size-14 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-xl border border-primary/10">
                        <Building size={28} />
                    </div>
                    <div>
                        <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground">Property Manifest</h2>
                        <p className="text-xs font-bold uppercase tracking-widest mt-1 opacity-60">Identity & Operational Config</p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Badge variant="outline" className="hidden md:flex h-12 px-5 rounded-2xl font-black text-[9px] uppercase tracking-[0.3em] bg-background border-primary/20 text-primary">
                        <ShieldCheck size={14} className="mr-2" /> AUDIT NODE AM-04
                    </Badge>
                    <PWAInstallButton
                        label="Install App"
                        size="sm"
                        className="rounded-2xl h-12 px-4 font-black uppercase tracking-widest text-[9px] bg-primary/10 text-primary border-primary/20 hover:bg-primary hover:text-white transition-all"
                        variant="outline"
                    />
                    <Button onClick={handleLogout} variant="ghost" className="rounded-2xl h-12 px-6 font-black uppercase tracking-widest text-[9px] text-destructive hover:bg-destructive/5 transition-all">
                        <LogOut size={16} className="mr-2" /> Disconnect
                    </Button>
                </div>
            </header>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
                
                {/* Visual Identity Aside */}
                <aside className="lg:col-span-4 space-y-8">
                    <div className="relative aspect-[4/5] rounded-[3rem] overflow-hidden group shadow-2xl border border-border/50">
                        <Image src={hotel.photoUrl || "https://picsum.photos/seed/hotel/600/800"} alt={hotel.name} fill className="object-cover transition-transform [transition-duration:3000ms] group-hover:scale-110" />
                        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent"></div>
                        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity">
                            <input type="file" id="hotel-hero-sync" className="sr-only" onChange={handlePhotoUpload} accept="image/*" disabled={isUploading} />
                            <Label htmlFor="hotel-hero-sync" className="cursor-pointer">
                                <div className="size-16 rounded-[1.5rem] bg-primary text-white flex items-center justify-center shadow-2xl hover:scale-110 transition-transform">
                                    {isUploading ? <Loader2 className="animate-spin size-6" /> : <Camera size={28} />}
                                </div>
                            </Label>
                            <span className="text-[10px] font-black text-white uppercase tracking-widest mt-4">Sync Visual Node</span>
                        </div>
                        <div className="absolute bottom-8 left-8 right-8">
                            <h3 className="text-2xl font-black text-white uppercase tracking-tighter leading-none">{hotel.name}</h3>
                            <Badge className="mt-3 bg-primary text-white border-none font-black text-[8px] uppercase tracking-widest px-2.5 h-5">Verified Partner</Badge>
                        </div>
                    </div>

                    <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 text-center space-y-4 shadow-inner">
                        <div className="size-12 rounded-xl bg-background mx-auto flex items-center justify-center border border-border shadow-sm text-primary">
                            <ShieldCheck size={24} />
                        </div>
                        <h4 className="text-sm font-black uppercase tracking-widest text-foreground">Protocol Active</h4>
                        <p className="text-[9px] text-muted-foreground font-medium px-4 leading-relaxed uppercase tracking-widest opacity-60">
                            Your property is synchronized with the national hospitality grid. All stay manifests are secured via Node AM-04.
                        </p>
                    </div>
                </aside>

                {/* Configuration Main Flow */}
                <div className="lg:col-span-8 space-y-10 pb-20">
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-12">
                            
                            <section className="space-y-6">
                                <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary ml-1">Identity Intelligence</h3>
                                <Card className="border-none shadow-sm bg-card rounded-[2.5rem] overflow-hidden">
                                    <CardContent className="p-8 space-y-8">
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                            <FormField control={form.control} name="name" render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Establishment Name</FormLabel>
                                                    <FormControl>
                                                        <Input className="h-14 bg-secondary/50 border-none rounded-2xl font-bold px-6 shadow-inner" {...field} />
                                                    </FormControl>
                                                    <FormMessage />
                                                </FormItem>
                                            )} />
                                            <FormField control={form.control} name="slogan" render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Brand Slogan</FormLabel>
                                                    <FormControl>
                                                        <Input className="h-14 bg-secondary/50 border-none rounded-2xl font-bold px-6 shadow-inner" placeholder="Optional identifier..." {...field} />
                                                    </FormControl>
                                                    <FormMessage />
                                                </FormItem>
                                            )} />
                                        </div>
                                        <FormField control={form.control} name="description" render={({ field }) => (
                                            <FormItem>
                                                <FormLabel className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Property Narrative</FormLabel>
                                                <FormControl>
                                                    <Textarea className="rounded-[2rem] bg-secondary/50 border-none font-medium text-sm leading-relaxed min-h-[150px] p-6 shadow-inner" placeholder="Detail your establishment's unique value nodes..." {...field} />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )} />
                                    </CardContent>
                                </Card>
                            </section>

                            <section className="space-y-6">
                                <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary ml-1">Geospatial Registry</h3>
                                <Card className="border-none shadow-sm bg-card rounded-[2.5rem] overflow-hidden">
                                    <CardContent className="p-8 space-y-8">
                                        <FormField control={form.control} name="address" render={({ field }) => (
                                            <FormItem>
                                                <FormLabel className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Verified physical Node</FormLabel>
                                                <div className="relative group">
                                                    <LocateFixed className="absolute left-5 top-1/2 -translate-y-1/2 size-5 text-primary opacity-40 group-focus-within:opacity-100 transition-opacity z-10" />
                                                    <InAppPlaceAutocomplete
                                                        showIcon={false}
                                                        inputClassName="pl-14"
                                                        placeholder="Search address node..."
                                                        defaultValue={field.value || ''}
                                                        onPlaceSelect={(place) => {
                                                            if (place?.formatted_address) form.setValue('address', place.formatted_address);
                                                            if (place?.geometry?.location) {
                                                                form.setValue('latitude', place.geometry.location.lat());
                                                                form.setValue('longitude', place.geometry.location.lng());
                                                            }
                                                        }}
                                                    />
                                                </div>
                                                <FormMessage />
                                            </FormItem>
                                        )} />
                                        <div className="h-[300px] rounded-[2rem] overflow-hidden border border-border/50 relative shadow-inner">
                                            <GoogleMap mapContainerStyle={mapContainerStyle} center={{ lat: form.watch('latitude'), lng: form.watch('longitude') }} zoom={15} options={mapOptions}>
                                                <AdvancedMarker position={{ lat: form.watch('latitude'), lng: form.watch('longitude') }} icon={{ url: '/hotel-pin.svg', scaledSize: new window.google.maps.Size(40, 40) }} />
                                            </GoogleMap>
                                        </div>
                                    </CardContent>
                                </Card>
                            </section>

                            <section className="space-y-6">
                                <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary ml-1">Amenity Registry</h3>
                                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                                    {AMENITIES.map(amenity => (
                                        <label key={amenity.id} className="flex items-center gap-4 p-5 rounded-[1.5rem] bg-card border border-border/50 cursor-pointer hover:border-primary/30 transition-all duration-500 group">
                                            <Checkbox 
                                                checked={form.watch('amenities').includes(amenity.id)}
                                                onCheckedChange={(checked) => {
                                                    const curr = form.getValues('amenities') || [];
                                                    if (checked) form.setValue('amenities', [...curr, amenity.id]);
                                                    else form.setValue('amenities', curr.filter(id => id !== amenity.id));
                                                }}
                                            />
                                            <div className="flex items-center gap-3">
                                                <amenity.icon size={16} className="text-primary opacity-40 group-hover:opacity-100 transition-opacity" />
                                                <span className="text-[10px] font-black uppercase tracking-widest truncate">{amenity.label}</span>
                                            </div>
                                        </label>
                                    ))}
                                </div>
                            </section>

                            <section className="space-y-6">
                                <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary ml-1">Operational Settings</h3>
                                <Card className="border-none shadow-sm bg-card rounded-[2.5rem] overflow-hidden">
                                    <CardContent className="p-8 space-y-8">
                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                            <div className="space-y-3">
                                                <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Property Category</Label>
                                                <Select value={form.watch('category')} onValueChange={(v) => form.setValue('category', v)}>
                                                    <SelectTrigger className="h-14 rounded-2xl bg-secondary/50 border-none font-bold shadow-inner">
                                                        <SelectValue placeholder="Select category" />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {HOTEL_CATEGORIES.map(c => (
                                                            <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                            <div className="space-y-3">
                                                <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">City</Label>
                                                <Input className="h-14 rounded-2xl bg-secondary/50 border-none font-bold shadow-inner px-6" placeholder="e.g. Douala" {...form.register('city')} />
                                            </div>
                                            <div className="space-y-3">
                                                <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Default Nightly Rate (XAF)</Label>
                                                <Input type="number" min={0} className="h-14 rounded-2xl bg-secondary/50 border-none font-bold shadow-inner px-6" placeholder="25000" {...form.register('pricePerNight', { valueAsNumber: true })} />
                                            </div>
                                        </div>
                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                            <div className="space-y-3">
                                                <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Check-in Time</Label>
                                                <Input type="time" className="h-14 rounded-2xl bg-secondary/50 border-none font-bold shadow-inner px-6" {...form.register('checkInTime')} />
                                            </div>
                                            <div className="space-y-3">
                                                <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Check-out Time</Label>
                                                <Input type="time" className="h-14 rounded-2xl bg-secondary/50 border-none font-bold shadow-inner px-6" {...form.register('checkOutTime')} />
                                            </div>
                                            <div className="space-y-3 md:col-span-1">
                                                <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Cancellation Policy</Label>
                                                <Input className="h-14 rounded-2xl bg-secondary/50 border-none font-bold shadow-inner px-6" placeholder="e.g. Free cancellation up to 24h before" {...form.register('cancellationPolicy')} />
                                            </div>
                                        </div>
                                    </CardContent>
                                </Card>
                            </section>

                            <section className="space-y-6">
                                <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary ml-1">Communication Terminals</h3>
                                <Card className="border-none shadow-sm bg-card rounded-[2.5rem] overflow-hidden">
                                    <CardContent className="p-8 space-y-8">
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                            <div className="space-y-3">
                                                <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Support Mobile</Label>
                                                <div className="relative group">
                                                    <Phone className="absolute left-5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                                    <Input className="h-14 pl-12 rounded-2xl bg-secondary/50 border-none font-bold shadow-inner" {...form.register('phoneNumber')} />
                                                </div>
                                            </div>
                                            <div className="space-y-3">
                                                <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Master Email</Label>
                                                <div className="relative group opacity-60">
                                                    <Mail className="absolute left-5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                                                    <Input className="h-14 pl-12 rounded-2xl bg-secondary/50 border-none font-bold" value={hotel.email} readOnly />
                                                </div>
                                            </div>
                                        </div>
                                    </CardContent>
                                </Card>
                            </section>

                            <div className="pt-6 border-t border-border/50 flex flex-col sm:flex-row gap-4">
                                <Button type="submit" disabled={isSaving} className="flex-[2] h-16 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] shadow-xl shadow-primary/20 transition-all active:scale-[0.98]">
                                    {isSaving ? <Loader2 className="animate-spin mr-2" /> : <Save className="size-5 mr-2" />}
                                    Synchronize Protocol
                                </Button>
                                <Button variant="outline" className="flex-1 h-16 rounded-2xl font-black uppercase text-[10px] tracking-widest border-border bg-secondary/30 hover:bg-secondary">
                                    Reset Access key
                                </Button>
                            </div>

                            <div className="pt-6">
                              <PWAInstallCard />
                            </div>
                        </form>
                    </Form>
                </div>
            </div>
        </div>
    );
}
