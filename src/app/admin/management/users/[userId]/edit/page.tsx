'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, getDoc, updateDoc, serverTimestamp, arrayUnion } from 'firebase/firestore';
import { sendPasswordResetEmail, updateProfile } from 'firebase/auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { 
    ArrowLeft, 
    User, 
    Mail, 
    Phone, 
    Save, 
    Lock, 
    Key, 
    Activity, 
    Clock, 
    Image as ImageIcon, 
    LocateFixed, 
    Map as MapIcon,
    Camera,
    Loader2,
    UploadCloud,
    FileText,
    ShieldCheck
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import LoadingSpinner from '@/components/loading-spinner';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import { GoogleMap, useLoadScript, Autocomplete, MarkerF } from '@react-google-maps/api';
import { adminUpdateDocument } from '@/app/admin/admin-actions';
import { useS3Upload } from '@/hooks/use-s3-upload';

const libraries: ("places")[] = ["places"];

const mapContainerStyle = {
  width: '100%',
  height: '300px',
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
    const { uploadFile, isUploading } = useS3Upload();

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
        if (!firestore || !userProfile?.role || ['user', 'admin'].includes(userProfile.role)) {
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
            setRoleProfile((prev: any) => ({ ...prev, location: { latitude: lat, longitude: lng } }));
            
            const geocoder = new window.google.maps.Geocoder();
            geocoder.geocode({ location: e.latLng }, (results, status) => {
                if (status === 'OK' && results?.[0]) {
                    setRoleProfile((prev: any) => ({ ...prev, address: results[0].formatted_address }));
                }
            });
        }
    }, []);

    const handleAvatarSync = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !userRef) return;

        const role = userProfile?.role || 'users';
        const coll = role === 'driver' ? 'drivers' : (role === 'agent' ? 'agents' : (role === 'vendor' ? 'vendors' : 'users'));
        
        const result = await uploadFile(file, coll);
        if (result) {
            await adminUpdateDocument('users', userId, { photoURL: result.publicUrl });
            if (role !== 'user' && role !== 'admin') {
                await adminUpdateDocument(coll, userId, { photoUrl: result.publicUrl });
            }
            toast({ title: "Identity Manifest Synced" });
        }
    };

    const handleDocSync = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !userProfile?.role) return;

        const role = userProfile.role;
        const coll = role === 'driver' ? 'drivers' : (role === 'agent' ? 'agents' : 'vendors');
        
        const result = await uploadFile(file, coll);
        if (result) {
            await updateDoc(doc(firestore!, coll, userId), {
                documents: arrayUnion(result.publicUrl),
                updatedAt: serverTimestamp()
            });
            toast({ title: "Document Node Logged" });
        }
    };

    const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setIsSaving(true);
        const formData = new FormData(e.currentTarget);
        
        const updates = {
            firstName: formData.get('firstName') as string,
            lastName: formData.get('lastName') as string,
            phoneNumber: formData.get('phoneNumber') as string,
            role: formData.get('role') as string,
        };

        try {
            // 1. Update Core Identity via Admin SDK
            const identityResult = await adminUpdateDocument('users', userId, updates);
            if (!identityResult.success) throw new Error(identityResult.error);

            // 2. Update Role Profile if applicable
            if (userProfile?.role && !['user', 'admin'].includes(userProfile.role)) {
                const coll = userProfile.role === 'driver' ? 'drivers' : (userProfile.role === 'agent' ? 'agents' : 'vendors');
                const roleUpdates: any = { ...updates };
                
                if (coll === 'vendors') {
                    roleUpdates.name = `${updates.firstName} ${updates.lastName}`;
                    roleUpdates.estimatedPrepTime = Number(formData.get('estimatedPrepTime'));
                    roleUpdates.address = roleProfile.address;
                    roleUpdates.location = roleProfile.location;
                }

                const roleResult = await adminUpdateDocument(coll, userId, roleUpdates);
                if (!roleResult.success) throw new Error(roleResult.error);
            }

            toast({ title: "Intelligence Synchronized", description: "All database nodes updated via Admin SDK." });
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
            const authInstance = (await import('@/firebase')).getSdks(require('firebase/app').getApp()).auth;
            await sendPasswordResetEmail(authInstance, userProfile.email);
            toast({ title: "Recovery Dispatched", description: `Reset link sent to ${userProfile.email}.` });
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Reset Failed", description: error.message });
        } finally {
            setIsResetting(false);
        }
    };

    if (isLoading || isRoleLoading || !isLoaded) return <LoadingSpinner />;
    if (!userProfile) return <div className="p-20 text-center uppercase font-black text-muted-foreground opacity-20">Identity Node Missing</div>;

    return (
        <div className="w-full max-w-3xl mx-auto space-y-6 lg:space-y-8 animate-in fade-in duration-700">
            <div className="flex items-center gap-4">
                <Button variant="ghost" size="icon" className="rounded-2xl h-11 w-11 bg-secondary/50" onClick={() => router.back()}>
                    <ArrowLeft size={20} />
                </Button>
                <div>
                    <h2 className="text-3xl font-black uppercase tracking-tight text-foreground">Audit Intelligence</h2>
                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1 opacity-60">UID: {userId}</p>
                </div>
            </div>

            <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2.5rem]">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-10 text-center">
                    <div className="relative group/avatar mx-auto w-fit">
                        <Avatar className="size-28 border-4 border-background shadow-xl rounded-[2.2rem]">
                            <AvatarImage src={userProfile.photoURL} />
                            <AvatarFallback className="text-2xl font-black bg-secondary text-primary">{userProfile.firstName?.[0]}{userProfile.lastName?.[0]}</AvatarFallback>
                        </Avatar>
                        <input type="file" id="admin-user-avatar" className="sr-only" onChange={handleAvatarSync} accept="image/*" disabled={isUploading} />
                        <Label htmlFor="admin-user-avatar" className="absolute bottom-1 right-1 size-10 rounded-xl bg-primary text-white shadow-xl border-4 border-background flex items-center justify-center z-20 cursor-pointer hover:scale-110 transition-transform">
                            {isUploading ? <Loader2 className="animate-spin size-4" /> : <Camera className="size-4" />}
                        </Label>
                    </div>
                    <h2 className="text-2xl font-black uppercase tracking-tight mt-6">{userProfile.firstName} {userProfile.lastName}</h2>
                    <Badge variant="outline" className="mt-2 bg-primary/5 border-primary/20 text-primary font-black uppercase text-[9px] px-3 py-1 mx-auto w-fit">
                        {userProfile.role || 'User'} Node
                    </Badge>
                </CardHeader>
                <CardContent className="p-8 md:p-10">
                    <form onSubmit={handleSave} className="space-y-10">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                            <div className="space-y-3">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Legal First Name</Label>
                                <Input name="firstName" defaultValue={userProfile.firstName} required className="h-14 bg-secondary/50 border-none rounded-2xl font-bold px-6 shadow-inner" />
                            </div>
                            <div className="space-y-3">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Legal Last Name</Label>
                                <Input name="lastName" defaultValue={userProfile.lastName} required className="h-14 bg-secondary/50 border-none rounded-2xl font-bold px-6 shadow-inner" />
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                            <div className="space-y-3">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Verified Mobile</Label>
                                <Input name="phoneNumber" defaultValue={userProfile.phoneNumber} className="h-14 bg-secondary/50 border-none rounded-2xl font-bold px-6 shadow-inner" />
                            </div>
                            <div className="space-y-3">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">System Authorization Role</Label>
                                <Select name="role" defaultValue={userProfile.role || 'user'}>
                                    <SelectTrigger className="h-14 bg-secondary/50 border-none rounded-2xl font-black text-sm uppercase tracking-widest">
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

                        {roleProfile && (
                            <section className="space-y-8 pt-4">
                                <div className="flex items-center justify-between">
                                    <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary ml-1 flex items-center gap-2">
                                        <ShieldCheck size={14} /> Documentation Manifest
                                    </h3>
                                    <Label className="text-[10px] font-black text-primary uppercase tracking-widest flex items-center gap-2 cursor-pointer hover:underline">
                                        <input type="file" className="sr-only" onChange={handleDocSync} accept="image/*,application/pdf" disabled={isUploading} />
                                        {isUploading ? <Loader2 className="animate-spin size-3" /> : <UploadCloud size={14} />}
                                        Add Document
                                    </Label>
                                </div>
                                
                                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                    {roleProfile.documents?.map((url: string, i: number) => (
                                        <div key={i} className="aspect-square rounded-2xl bg-secondary/30 border border-border/50 overflow-hidden relative group">
                                            <Image src={url} alt="Doc Proof" fill className="object-cover opacity-60 group-hover:opacity-100 transition-all" />
                                            <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/40">
                                                <FileText className="text-white size-6" />
                                            </div>
                                        </div>
                                    ))}
                                    {(!roleProfile.documents || roleProfile.documents.length === 0) && (
                                        <div className="aspect-square rounded-2xl bg-secondary/30 border border-dashed border-border/50 flex flex-col items-center justify-center text-muted-foreground opacity-40">
                                            <Activity size={24} />
                                            <span className="text-[8px] font-black uppercase mt-2">Empty Registry</span>
                                        </div>
                                    )}
                                </div>
                            </section>
                        )}

                        {userProfile.role === 'vendor' && (
                            <div className="space-y-8 pt-4">
                                <div className="flex items-center gap-2">
                                    <MapIcon size={14} className="text-primary" />
                                    <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">Geospatial Coordination</h3>
                                </div>
                                
                                <div className="bg-secondary/30 rounded-[2rem] p-6 border border-border/50 space-y-6">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                        <div className="space-y-2">
                                            <Label className="text-[10px] font-black uppercase">Prep Velocity (Mins)</Label>
                                            <Input name="estimatedPrepTime" type="number" defaultValue={roleProfile?.estimatedPrepTime || 25} className="h-12 bg-background border-border rounded-xl font-black" />
                                        </div>
                                        <div className="space-y-2">
                                            <Label className="text-[10px] font-black uppercase">Asset Address Node</Label>
                                            <Autocomplete onLoad={setAutocomplete} onPlaceChanged={onPlaceChanged}>
                                                <Input className="h-12 bg-background border-border rounded-xl font-bold" value={roleProfile?.address || ''} readOnly />
                                            </Autocomplete>
                                        </div>
                                    </div>

                                    <div className="relative overflow-hidden rounded-2xl border border-border shadow-lg h-[300px]">
                                        <GoogleMap
                                            mapContainerStyle={mapContainerStyle}
                                            center={{ lat: roleProfile?.location?.latitude || defaultCenter.lat, lng: roleProfile?.location?.longitude || defaultCenter.lng }}
                                            zoom={15}
                                            options={mapOptions}
                                            onClick={onMapClick}
                                        >
                                            {roleProfile?.location && <MarkerF position={{ lat: roleProfile.location.latitude, lng: roleProfile.location.longitude }} />}
                                        </GoogleMap>
                                    </div>
                                </div>
                            </div>
                        )}

                        <div className="pt-6 border-t border-border/50 flex flex-col sm:flex-row gap-4">
                            <Button type="submit" disabled={isSaving} className="flex-1 h-16 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] shadow-xl shadow-primary/20 transition-all active:scale-[0.98]">
                                <Save className="size-5 mr-2" />
                                {isSaving ? 'Synchronizing Core...' : 'Commit Intelligence Update'}
                            </Button>
                            <Button type="button" variant="outline" onClick={handlePasswordReset} disabled={isResetting} className="h-16 rounded-2xl font-black uppercase text-[10px] tracking-widest border-primary/20 text-primary">
                                <Key className="size-4 mr-2" />
                                {isResetting ? 'Dispatching...' : 'Reset Master Key'}
                            </Button>
                        </div>
                    </form>
                </CardContent>
            </Card>
        </div>
    );
}
