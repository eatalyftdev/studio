'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, serverTimestamp, getDoc, writeBatch } from 'firebase/firestore';
import { sendPasswordResetEmail } from 'firebase/auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, User, ShieldCheck, Mail, Phone, Save, Lock, Key, AlertTriangle, Car, Truck, Store, Activity, Clock, Image as ImageIcon, LocateFixed, Map as MapIcon } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import LoadingSpinner from '@/components/loading-spinner';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import { GoogleMap, useLoadScript, Autocomplete, MarkerF } from '@react-google-maps/api';

const libraries: ("places")[] = ["places"];

const mapContainerStyle = {
  width: '100%',
  height: '300px',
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

export default function EditUserPage() {
    const params = useParams();
    const router = useRouter();
    const firestore = useFirestore();
    const { toast } = useToast();
    const userId = params.userId as string;

    const { isLoaded } = useLoadScript({
        googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '',
        libraries,
    });

    const userRef = useMemoFirebase(() => firestore ? doc(firestore, 'users', userId) : null, [firestore, userId]);
    const { data: userProfile, isLoading } = useDoc(userRef);

    const [roleProfile, setRoleProfile] = useState<any>(null);
    const [isRoleLoading, setIsRoleLoading] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [isResetting, setIsResetting] = useState(false);
    const [autocomplete, setAutocomplete] = useState<google.maps.places.Autocomplete | null>(null);

    // Hydrate role-specific data (Vendor, Driver, Agent)
    useEffect(() => {
        if (!firestore || !userProfile?.role || userProfile.role === 'user' || userProfile.role === 'admin') {
            setRoleProfile(null);
            return;
        }

        const fetchRoleData = async () => {
            setIsRoleLoading(true);
            const coll = userProfile.role === 'driver' ? 'drivers' : (userProfile.role === 'agent' ? 'agents' : 'vendors');
            const ref = doc(firestore, coll, userId);
            const snap = await getDoc(ref);
            if (snap.exists()) {
                const data = snap.data();
                setRoleProfile({
                    ...data,
                    // Ensure location object exists for existing vendors
                    location: data.location || { latitude: defaultCenter.lat, longitude: defaultCenter.lng }
                });
            }
            setIsRoleLoading(false);
        };

        fetchRoleData();
    }, [firestore, userProfile, userId]);

    const onPlaceChanged = () => {
        if (autocomplete !== null) {
            const place = autocomplete.getPlace();
            if (place.formatted_address) {
                setRoleProfile((prev: any) => ({ ...prev, address: place.formatted_address }));
            }
            if (place.geometry?.location) {
                setRoleProfile((prev: any) => ({ 
                    ...prev, 
                    location: { 
                        latitude: place.geometry!.location.lat(), 
                        longitude: place.geometry!.location.lng() 
                    } 
                }));
            }
        }
    };

    const onMapClick = useCallback((e: google.maps.MapMouseEvent) => {
        if (e.latLng) {
            const lat = e.latLng.lat();
            const lng = e.latLng.lng();
            
            setRoleProfile((prev: any) => ({ 
                ...prev, 
                location: { latitude: lat, longitude: lng } 
            }));
            
            const geocoder = new window.google.maps.Geocoder();
            geocoder.geocode({ location: e.latLng }, (results, status) => {
                if (status === 'OK' && results?.[0]) {
                    setRoleProfile((prev: any) => ({ ...prev, address: results[0].formatted_address }));
                }
            });
        }
    }, []);

    const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!userRef || !firestore) return;
        
        setIsSaving(true);
        const formData = new FormData(e.currentTarget);
        
        const firstName = formData.get('firstName') as string;
        const lastName = formData.get('lastName') as string;
        const phoneNumber = formData.get('phoneNumber') as string;
        const role = formData.get('role') as string;
        const systemStatus = formData.get('systemStatus') as string;

        try {
            const batch = writeBatch(firestore);
            
            // 1. Update Core Identity
            batch.update(userRef, {
                firstName,
                lastName,
                phoneNumber,
                role,
                updatedAt: serverTimestamp(),
            });

            // 2. Sync to Role-Specific Collections
            const roleCollections = ['drivers', 'agents', 'vendors'];
            for (const coll of roleCollections) {
                const roleRef = doc(firestore, coll, userId);
                const roleSnap = await getDoc(roleRef);
                if (roleSnap.exists()) {
                    const updates: any = {
                        firstName,
                        lastName,
                        phoneNumber,
                        email: userProfile?.email
                    };
                    
                    if (coll === 'vendors') {
                        updates.status = systemStatus;
                        updates.name = `${firstName} ${lastName}`;
                        updates.estimatedPrepTime = Number(formData.get('estimatedPrepTime'));
                        updates.photoUrl = formData.get('photoUrl') as string || null;
                        updates.address = roleProfile.address;
                        // Precision GPS update for existing/new vendors
                        updates.location = {
                            latitude: Number(roleProfile.location?.latitude || defaultCenter.lat),
                            longitude: Number(roleProfile.location?.longitude || defaultCenter.lng)
                        };
                    } else {
                        updates.accountStatus = systemStatus;
                    }

                    batch.update(roleRef, updates);
                }
            }

            await batch.commit();
            toast({ title: "Intelligence Synchronized", description: "Account and geospatial data updated successfully." });
            router.back();
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Update Failed", description: error.message });
        } finally {
            setIsSaving(false);
        }
    };

    const handlePasswordReset = async () => {
        if (!userProfile?.email) return;
        setIsResetting(true);
        try {
            const auth = (await import('@/firebase')).getSdks(require('firebase/app').getApp()).auth;
            await sendPasswordResetEmail(auth, userProfile.email);
            toast({ 
                title: "Recovery Dispatched", 
                description: `Password reset instructions sent to ${userProfile.email}.` 
            });
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Reset Failed", description: error.message });
        } finally {
            setIsResetting(false);
        }
    };

    if (isLoading || isRoleLoading || !isLoaded) return <LoadingSpinner />;
    if (!userProfile) return <div className="p-20 text-center uppercase font-black text-muted-foreground opacity-20">Identity Node Missing</div>;

    const getRoleIcon = () => {
        switch (userProfile.role) {
            case 'driver': return <Car className="size-4" />;
            case 'agent': return <Truck className="size-4" />;
            case 'vendor': return <Store className="size-4" />;
            default: return <User className="size-4" />;
        }
    };

    const currentStatus = roleProfile ? (roleProfile.accountStatus || roleProfile.status || 'active') : 'active';

    return (
        <div className="w-full max-w-3xl mx-auto space-y-6 lg:space-y-8 animate-in fade-in duration-700">
            <div className="flex items-center gap-4">
                <Button variant="ghost" size="icon" className="rounded-2xl h-11 w-11 bg-secondary/50" onClick={() => router.back()}>
                    <ArrowLeft size={20} />
                </Button>
                <div>
                    <h2 className="text-3xl font-black uppercase tracking-tight text-foreground">Audit Intelligence</h2>
                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1 opacity-60">UID: {userId.substring(0,12)}...</p>
                </div>
            </div>

            <div className="grid grid-cols-1 gap-8">
                <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2.5rem]">
                    <CardHeader className="bg-secondary/30 border-b border-border/10 pb-10 text-center">
                        <div className="relative inline-block mx-auto">
                            <Avatar className="size-28 border-4 border-background shadow-xl rounded-[2.2rem]">
                                <AvatarImage src={roleProfile?.photoUrl || userProfile.photoURL} />
                                <AvatarFallback className="text-2xl font-black bg-secondary text-primary">{userProfile.firstName?.[0]}{userProfile.lastName?.[0]}</AvatarFallback>
                            </Avatar>
                            <div className="absolute -bottom-1 -right-1 size-10 bg-primary rounded-2xl border-4 border-background flex items-center justify-center text-white shadow-lg">
                                {getRoleIcon()}
                            </div>
                        </div>
                        <CardTitle className="text-2xl font-black uppercase tracking-tight mt-6">{userProfile.firstName} {userProfile.lastName}</CardTitle>
                        <div className="flex items-center justify-center gap-2 mt-2">
                            <Badge variant="outline" className="bg-primary/5 border-primary/20 text-primary font-black uppercase tracking-widest text-[9px] px-3 py-1">
                                {userProfile.role || 'User'} Segment
                            </Badge>
                        </div>
                    </CardHeader>
                    <CardContent className="p-8 md:p-10">
                        <form onSubmit={handleSave} className="space-y-10">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                <div className="space-y-3">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Legal First Name</Label>
                                    <div className="relative group">
                                        <Input name="firstName" defaultValue={userProfile.firstName} required className="h-14 bg-secondary/50 border-none rounded-2xl font-bold pl-12 shadow-inner" />
                                        <User className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                    </div>
                                </div>
                                <div className="space-y-3">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Legal Last Name</Label>
                                    <div className="relative group">
                                        <Input name="lastName" defaultValue={userProfile.lastName} required className="h-14 bg-secondary/50 border-none rounded-2xl font-bold pl-12 shadow-inner" />
                                        <User className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                <div className="space-y-3">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Verified Mobile</Label>
                                    <div className="relative group">
                                        <Input name="phoneNumber" defaultValue={userProfile.phoneNumber} className="h-14 bg-secondary/50 border-none rounded-2xl font-bold pl-12 shadow-inner" />
                                        <Phone className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                    </div>
                                </div>
                                <div className="space-y-3">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">System Authorization Role</Label>
                                    <Select name="role" defaultValue={userProfile.role || 'user'}>
                                        <SelectTrigger className="h-14 bg-secondary/50 border-none rounded-2xl font-black text-sm uppercase tracking-widest shadow-inner">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="user">Standard Consumer</SelectItem>
                                            <SelectItem value="admin">Administrator</SelectItem>
                                            <SelectItem value="driver">Lyft Pilot</SelectItem>
                                            <SelectItem value="agent">Fleet Agent</SelectItem>
                                            <SelectItem value="vendor">Culinary Partner</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>

                            {/* Vendor Precision Mapping Node */}
                            {userProfile.role === 'vendor' && (
                                <section className="space-y-6 pt-4">
                                    <div className="flex items-center justify-between px-1">
                                        <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary flex items-center gap-2">
                                            <MapIcon size={14} /> Geospatial Coordination
                                        </h3>
                                        <Badge variant="secondary" className="text-[8px] font-black uppercase bg-green-500/10 text-green-500 border-green-500/20">Proximity Enabled</Badge>
                                    </div>
                                    
                                    <div className="bg-secondary/30 rounded-[2.5rem] p-6 md:p-8 border border-border/50 shadow-inner space-y-8">
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                            <div className="space-y-2">
                                                <Label className="text-[10px] font-black uppercase tracking-widest text-primary ml-1">Kitchen Prep Velocity (Mins)</Label>
                                                <div className="relative group">
                                                    <Clock className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-primary" />
                                                    <Input name="estimatedPrepTime" type="number" defaultValue={roleProfile?.estimatedPrepTime || 25} className="h-14 bg-background border-border rounded-2xl font-black text-xl pl-12 shadow-sm" />
                                                </div>
                                            </div>
                                            <div className="space-y-2">
                                                <Label className="text-[10px] font-black uppercase tracking-widest text-primary ml-1">Asset Logo URL</Label>
                                                <div className="relative group">
                                                    <ImageIcon className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-primary" />
                                                    <Input name="photoUrl" defaultValue={roleProfile?.photoUrl || ''} className="h-14 bg-background border-border rounded-2xl font-mono text-[10px] pl-12 shadow-sm" placeholder="https://..." />
                                                </div>
                                            </div>
                                        </div>

                                        <div className="space-y-3">
                                            <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground ml-1">Search or Select Kitchen Location</Label>
                                            <div className="relative group">
                                                <LocateFixed className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                                <Autocomplete 
                                                    onLoad={setAutocomplete} 
                                                    onPlaceChanged={onPlaceChanged}
                                                    fields={['formatted_address', 'geometry']}
                                                >
                                                    <Input 
                                                        className="h-16 pl-12 rounded-2xl bg-background border-border/50 font-bold text-sm shadow-md transition-all focus:border-primary" 
                                                        placeholder="Verify kitchen address node..." 
                                                        value={roleProfile?.address || ''}
                                                        onChange={(e) => setRoleProfile((prev: any) => ({ ...prev, address: e.target.value }))}
                                                    />
                                                </Autocomplete>
                                            </div>
                                        </div>

                                        <div className="relative overflow-hidden rounded-[2rem] border-2 border-border/50 shadow-2xl">
                                            <GoogleMap
                                                mapContainerStyle={mapContainerStyle}
                                                center={{ 
                                                    lat: roleProfile?.location?.latitude || defaultCenter.lat, 
                                                    lng: roleProfile?.location?.longitude || defaultCenter.lng 
                                                }}
                                                zoom={15}
                                                options={mapOptions}
                                                onClick={onMapClick}
                                            >
                                                {roleProfile?.location && (
                                                    <MarkerF 
                                                        position={{ 
                                                            lat: roleProfile.location.latitude, 
                                                            lng: roleProfile.location.longitude 
                                                        }}
                                                        draggable={true}
                                                        onDragEnd={(e) => {
                                                            if (e.latLng) {
                                                                setRoleProfile((prev: any) => ({ 
                                                                    ...prev, 
                                                                    location: { latitude: e.latLng!.lat(), longitude: e.latLng!.lng() } 
                                                                }));
                                                            }
                                                        }}
                                                    />
                                                )}
                                            </GoogleMap>
                                            <div className="absolute bottom-4 left-4 right-4 bg-background/90 backdrop-blur-md px-4 py-2 rounded-xl border border-border/50 flex items-center justify-between">
                                                <span className="text-[8px] font-black uppercase tracking-[0.3em] text-primary">Map Protocol AM-04 Active</span>
                                                <span className="text-[8px] font-black uppercase text-muted-foreground">Lat: {roleProfile?.location?.latitude?.toFixed(4)} • Lng: {roleProfile?.location?.longitude?.toFixed(4)}</span>
                                            </div>
                                        </div>
                                    </div>
                                </section>
                            )}

                            <div className="space-y-3 p-6 rounded-[2rem] bg-secondary/30 border border-border/50 shadow-inner">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-foreground flex items-center gap-2 mb-2">
                                    <Activity size={12} className="text-primary" /> Account Lifecycle Protocol
                                </Label>
                                <Select name="systemStatus" defaultValue={currentStatus}>
                                    <SelectTrigger className="h-14 bg-background border-border rounded-2xl font-black text-sm uppercase tracking-widest shadow-sm">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="active">Operational Node (Active)</SelectItem>
                                        <SelectItem value="pending_approval">Pending Hub Verification</SelectItem>
                                        <SelectItem value="suspended">Locked / Suspended Node</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            <Button type="submit" disabled={isSaving} className="w-full h-16 mt-4 font-black uppercase tracking-[0.2em] text-sm shadow-2xl shadow-primary/30 gap-4 group transition-all active:scale-[0.98]">
                                <Save className="size-5 group-hover:scale-110 transition-transform" />
                                {isSaving ? 'SYNCHRONIZING CORE...' : 'COMMIT INTELLIGENCE UPDATE'}
                            </Button>
                        </form>
                    </CardContent>
                </Card>

                <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2.5rem]">
                    <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
                        <CardTitle className="text-[10px] font-black uppercase tracking-[0.3em] text-foreground flex items-center gap-2">
                            <Lock className="size-4 text-primary" /> Security & Key Management
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="p-8 space-y-6">
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 p-6 rounded-[1.5rem] bg-secondary/50 border border-border/50">
                            <div className="space-y-1">
                                <p className="text-sm font-black uppercase tracking-tighter">Master Key Reset</p>
                                <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest leading-relaxed">Transmit recovery intelligence to {userProfile.email}</p>
                            </div>
                            <Button 
                                variant="outline" 
                                size="sm" 
                                onClick={handlePasswordReset} 
                                disabled={isResetting}
                                className="h-12 px-8 font-black text-[10px] uppercase tracking-widest border-primary/20 text-primary hover:bg-primary hover:text-white transition-all shadow-sm"
                            >
                                <Key className="size-3.5 mr-2" /> {isResetting ? 'DISPATCHING...' : 'INITIALIZE RESET'}
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
