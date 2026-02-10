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
import { ArrowLeft, User, ShieldCheck, Mail, Phone, Save, Lock, Key, AlertTriangle, Car, Truck, Store, Activity, Clock, Image as ImageIcon, LocateFixed, Map as MapIcon } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import LoadingSpinner from '@/components/loading-spinner';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import { GoogleMap, useLoadScript, Autocomplete, MarkerF } from '@react-google-maps/api';

const libraries: ("places")[] = ["places"];

const mapContainerStyle = {
  width: '100%',
  height: '250px',
  borderRadius: '1rem',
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
                setRoleProfile(snap.data());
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
                        updates.location = {
                            latitude: Number(roleProfile.location?.latitude),
                            longitude: Number(roleProfile.location?.longitude)
                        };
                    } else {
                        updates.accountStatus = systemStatus;
                    }

                    batch.update(roleRef, updates);
                }
            }

            await batch.commit();
            toast({ title: "Intelligence Synchronized", description: "Profile and ecosystem status have been updated." });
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
    if (!userProfile) return <div className="p-8 text-center uppercase font-black text-muted-foreground">Identity Link Severed</div>;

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
        <div className="w-full max-w-2xl mx-auto space-y-6 lg:space-y-8 animate-in fade-in duration-700">
            <div className="flex items-center gap-4">
                <Button variant="outline" size="icon" className="rounded-full h-10 w-10" onClick={() => router.back()}>
                    <ArrowLeft size={18} />
                </Button>
                <div>
                    <h2 className="text-3xl font-black uppercase tracking-tight text-foreground">Account Intelligence</h2>
                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">Identity UID: {userId.substring(0,12)}...</p>
                </div>
            </div>

            <div className="grid grid-cols-1 gap-6">
                <Card className="border-none shadow-sm bg-card overflow-hidden">
                    <CardHeader className="bg-secondary/30 border-b border-border/10 pb-8 text-center">
                        <div className="relative inline-block mx-auto">
                            <Avatar className="size-24 border-4 border-background shadow-xl rounded-[2rem]">
                                <AvatarImage src={roleProfile?.photoUrl || userProfile.photoURL} />
                                <AvatarFallback className="text-2xl font-black">{userProfile.firstName?.[0]}{userProfile.lastName?.[0]}</AvatarFallback>
                            </Avatar>
                            <div className="absolute -bottom-1 -right-1 size-8 bg-primary rounded-full border-4 border-background flex items-center justify-center text-white shadow-lg">
                                {getRoleIcon()}
                            </div>
                        </div>
                        <CardTitle className="text-xl font-black uppercase tracking-tight mt-4">{userProfile.firstName} {userProfile.lastName}</CardTitle>
                        <CardDescription className="text-[10px] font-bold uppercase tracking-widest text-primary flex items-center justify-center gap-2">
                            <ShieldCheck className="size-3" /> System Role: {userProfile.role || 'User'}
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="pt-8">
                        <form onSubmit={handleSave} className="space-y-6">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">First Name</Label>
                                    <div className="relative group">
                                        <Input name="firstName" defaultValue={userProfile.firstName} required className="h-12 bg-secondary/50 border-none rounded-xl font-bold pl-10" />
                                        <User className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Last Name</Label>
                                    <div className="relative group">
                                        <Input name="lastName" defaultValue={userProfile.lastName} required className="h-12 bg-secondary/50 border-none rounded-xl font-bold pl-10" />
                                        <User className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Contact Mobile</Label>
                                    <div className="relative group">
                                        <Input name="phoneNumber" defaultValue={userProfile.phoneNumber} className="h-12 bg-secondary/50 border-none rounded-xl font-bold pl-10" />
                                        <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Ecosystem Role</Label>
                                    <Select name="role" defaultValue={userProfile.role || 'user'}>
                                        <SelectTrigger className="h-12 bg-secondary/50 border-none rounded-xl font-bold">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="user">Standard Identity</SelectItem>
                                            <SelectItem value="admin">Administrator</SelectItem>
                                            <SelectItem value="driver">Lyft Pilot</SelectItem>
                                            <SelectItem value="agent">Fleet Agent</SelectItem>
                                            <SelectItem value="vendor">Culinary Partner</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>

                            {/* Vendor Specific Intelligence */}
                            {userProfile.role === 'vendor' && (
                                <>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6 rounded-2xl bg-primary/5 border border-primary/10">
                                        <div className="space-y-2">
                                            <Label className="text-[10px] font-black uppercase tracking-widest text-primary ml-1">Prep Time (Mins)</Label>
                                            <div className="relative group">
                                                <Clock className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-primary" />
                                                <Input name="estimatedPrepTime" type="number" defaultValue={roleProfile?.estimatedPrepTime || 25} className="h-12 bg-background border-border rounded-xl font-black pl-10" />
                                            </div>
                                        </div>
                                        <div className="space-y-2">
                                            <Label className="text-[10px] font-black uppercase tracking-widest text-primary ml-1">Visual Node URL</Label>
                                            <div className="relative group">
                                                <ImageIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-primary" />
                                                <Input name="photoUrl" defaultValue={roleProfile?.photoUrl || ''} className="h-12 bg-background border-border rounded-xl font-mono text-[10px] pl-10" placeholder="https://..." />
                                            </div>
                                        </div>
                                    </div>

                                    <section className="space-y-4">
                                        <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary ml-1 flex items-center gap-2">
                                            <MapIcon size={14} /> Kitchen Node Location
                                        </h3>
                                        <div className="bg-secondary/30 rounded-[2rem] p-5 border border-border/50 shadow-inner space-y-6">
                                            <div className="space-y-2">
                                                <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground ml-1">Search Address</Label>
                                                <div className="relative group">
                                                    <LocateFixed className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary" />
                                                    <Autocomplete 
                                                        onLoad={setAutocomplete} 
                                                        onPlaceChanged={onPlaceChanged}
                                                        fields={['formatted_address', 'geometry']}
                                                    >
                                                        <Input 
                                                            className="h-14 pl-12 rounded-2xl bg-background border-border/50 font-bold text-sm shadow-sm" 
                                                            placeholder="Search for kitchen address..." 
                                                            value={roleProfile?.address || ''}
                                                            onChange={(e) => setRoleProfile((prev: any) => ({ ...prev, address: e.target.value }))}
                                                        />
                                                    </Autocomplete>
                                                </div>
                                            </div>

                                            <div className="relative overflow-hidden rounded-[1.5rem] border border-border/50 shadow-lg">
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
                                                        />
                                                    )}
                                                </GoogleMap>
                                            </div>
                                        </div>
                                    </section>
                                </>
                            )}

                            {/* Partner Status Control */}
                            {(userProfile.role !== 'user' && userProfile.role !== 'admin') && (
                                <div className="space-y-2 p-4 rounded-xl bg-secondary/30 border border-border/50">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-foreground flex items-center gap-2 mb-2">
                                        <Activity size={12} /> Partner Lifecycle Status
                                    </Label>
                                    <Select name="systemStatus" defaultValue={currentStatus}>
                                        <SelectTrigger className="h-12 bg-background border-border rounded-xl font-bold">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="active">Active / Approved</SelectItem>
                                            <SelectItem value="pending_approval">Pending Approval</SelectItem>
                                            <SelectItem value="suspended">Suspended / Blocked</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            )}

                            <Button type="submit" disabled={isSaving} className="w-full h-14 mt-4 font-black uppercase tracking-widest text-sm shadow-xl shadow-primary/20 gap-3 group">
                                <Save className="size-5 group-hover:scale-110 transition-transform" />
                                {isSaving ? 'Synchronizing Ecosystem...' : 'Commit Intelligence Update'}
                            </Button>
                        </form>
                    </CardContent>
                </Card>

                <Card className="border-none shadow-sm bg-card overflow-hidden">
                    <CardHeader className="bg-secondary/30 border-b border-border/10 pb-4">
                        <CardTitle className="text-sm font-black uppercase tracking-widest text-foreground flex items-center gap-2">
                            <Lock className="size-4 text-primary" /> Security & Access
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="pt-6 space-y-6">
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 rounded-xl bg-secondary/50 border border-border/50">
                            <div className="space-y-1">
                                <p className="text-sm font-bold">Master Key Reset</p>
                                <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-widest">Send password recovery instructions to user</p>
                            </div>
                            <Button 
                                variant="outline" 
                                size="sm" 
                                onClick={handlePasswordReset} 
                                disabled={isResetting}
                                className="h-10 px-6 font-black text-[10px] uppercase tracking-widest border-primary/20 text-primary hover:bg-primary hover:text-white"
                            >
                                <Key className="size-3 mr-2" /> {isResetting ? 'Dispatching...' : 'Reset Key'}
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
