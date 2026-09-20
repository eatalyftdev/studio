
'use client';

/**
 * @fileOverview Universal Administrative Entity Editor.
 * Provides high-authority oversight for Users, Drivers, Agents, and Vendors.
 * Synchronized with the EataSync S3 media protocol.
 */

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, getDoc, updateDoc, serverTimestamp, arrayUnion } from 'firebase/firestore';
import { supabase } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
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
    ShieldCheck,
    Briefcase,
    Zap,
    ChevronRight,
    Trash2,
    Wallet
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import LoadingSpinner from '@/components/loading-spinner';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import { GoogleMap, Autocomplete } from '@react-google-maps/api';
import { AdvancedMarker } from '@/components/advanced-marker';
import { useGoogleMaps } from '@/hooks/use-google-maps';
import { adminUpdateDocument, adminUpdateUserAuth } from '@/app/admin/admin-actions';
import { useS3Upload } from '@/hooks/use-s3-upload';
import Image from 'next/image';


const mapContainerStyle = { width: '100%', height: '300px', borderRadius: '1.5rem' };
const defaultCenter = { lat: 4.04827, lng: 9.70428 };
const mapOptions = {
    disableDefaultUI: true,
    zoomControl: true,
    styles: [{ elementType: "geometry", stylers: [{ color: "#242f3e" }] }, { featureType: "road", elementType: "geometry", stylers: [{ color: "#38414e" }] }],
};

export default function EditUserPage() {
    const params = useParams();
    const router = useRouter();
    const firestore = useFirestore();
    const { toast } = useToast();
    const userId = params.userId as string;
    const { uploadFile, isUploading } = useS3Upload();

    const { isLoaded, loadError } = useGoogleMaps();

    const userRef = useMemoFirebase(() => firestore ? doc(firestore, 'users', userId) : null, [firestore, userId]);
    const { data: userProfile, isLoading } = useDoc(userRef);

    const [roleProfile, setRoleProfile] = useState<any>(null);
    const [isRoleLoading, setIsRoleLoading] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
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
            if (place.formatted_address) setRoleProfile((prev: any) => ({ ...prev, address: place.formatted_address }));
            if (place.geometry?.location) setRoleProfile((prev: any) => ({ ...prev, location: { latitude: place.geometry!.location!.lat(), longitude: place.geometry!.location!.lng() } }));
        }
    };

    const handleAvatarSync = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !userRef) return;

        const role = userProfile?.role || 'users';
        const folder = role === 'driver' ? 'drivers' : (role === 'agent' ? 'agents' : (role === 'vendor' ? 'vendors' : 'users'));
        
        const result = await uploadFile(file, folder);
        if (result) {
            // Update central identity and auth profile
            await adminUpdateDocument('users', userId, { photoURL: result.publicUrl });
            await adminUpdateUserAuth(userId, { photoURL: result.publicUrl });
            
            // Update role-specific document
            if (role !== 'user' && role !== 'admin') {
                const coll = role === 'driver' ? 'drivers' : (role === 'agent' ? 'agents' : 'vendors');
                await adminUpdateDocument(coll, userId, { photoUrl: result.publicUrl, profileImageUrl: result.publicUrl });
            }
            toast({ title: "Identity Manifest Synced" });
        }
    };

    const handleDocSync = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !userProfile?.role) return;

        const role = userProfile.role;
        const folder = role === 'driver' ? 'drivers' : (role === 'agent' ? 'agents' : 'vendors');
        
        const result = await uploadFile(file, folder);
        if (result) {
            const coll = role === 'driver' ? 'drivers' : (role === 'agent' ? 'agents' : 'vendors');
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
            const identityResult = await adminUpdateDocument('users', userId, updates);
            if (!identityResult.success) throw new Error((identityResult as any).error);

            // Sync display name to auth
            await adminUpdateUserAuth(userId, { displayName: `${updates.firstName} ${updates.lastName}` });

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
                if (!roleResult.success) throw new Error((roleResult as any).error);
            }

            toast({ title: "Intelligence Synchronized" });
            router.back();
        } catch (error) {
            toast({ variant: 'destructive', title: "Update Failed", description: (error as Error).message });
        } finally {
            setIsSaving(false);
        }
    };

    if (isLoading || isRoleLoading || !isLoaded) return <LoadingSpinner />;
    if (!userProfile) return <div className="p-20 text-center uppercase font-black opacity-20">Identity Node Missing</div>;

    return (
        <div className="w-full max-w-4xl mx-auto space-y-8 animate-in fade-in duration-700">
            <header className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-2xl h-11 w-11 bg-secondary/50" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div>
                        <h2 className="text-3xl font-black uppercase tracking-tight">Administrative Audit</h2>
                        <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1 opacity-60">Entity ID: {userId}</p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Badge variant="outline" className="bg-primary/5 border-primary/20 text-primary font-black uppercase text-[10px] px-4 py-1.5 h-10 rounded-xl">
                        {userProfile.role || 'Standard'} Node
                    </Badge>
                </div>
            </header>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                <aside className="lg:col-span-4 space-y-8">
                    <Card className="border-none shadow-xl bg-card overflow-hidden rounded-[3rem] relative group">
                        <div className="absolute top-0 left-0 w-full h-1.5 bg-primary"></div>
                        <CardContent className="p-10 flex flex-col items-center text-center">
                            <div className="relative group/avatar cursor-pointer">
                                <Avatar className="size-32 border-4 border-background shadow-2xl rounded-[2.5rem]">
                                    <AvatarImage src={userProfile.photoURL} className="object-cover" />
                                    <AvatarFallback className="font-black text-3xl bg-secondary text-primary">{userProfile.firstName?.[0]}</AvatarFallback>
                                </Avatar>
                                <input type="file" id="admin-photo-sync" className="sr-only" onChange={handleAvatarSync} accept="image/*" disabled={isUploading} />
                                <Label htmlFor="admin-photo-sync" className="absolute bottom-1 right-1 size-10 rounded-xl bg-primary text-white shadow-xl border-4 border-background flex items-center justify-center z-20 cursor-pointer hover:scale-110 transition-transform">
                                    {isUploading ? <Loader2 className="animate-spin size-4" /> : <Camera className="size-4" />}
                                </Label>
                            </div>
                            <h2 className="text-2xl font-black uppercase tracking-tighter mt-8">{userProfile.firstName} {userProfile.lastName}</h2>
                            <p className="text-muted-foreground text-[10px] font-bold uppercase tracking-widest mt-2">{userProfile.email}</p>
                            
                            <div className="w-full h-px bg-border/50 my-10"></div>
                            
                            <div className="w-full space-y-4">
                                <Button variant="outline" className="w-full h-14 rounded-2xl font-black uppercase text-[10px] tracking-widest gap-2" onClick={() => router.push(`/admin/management/users/${userId}/wallet`)}>
                                    <Wallet className="size-4" /> Audit Ledger
                                </Button>
                                <Button variant="ghost" className="w-full h-14 rounded-2xl font-black uppercase text-[10px] tracking-widest text-destructive hover:bg-destructive/10">
                                    <Trash2 className="size-4 mr-2" /> Execute Wipe
                                </Button>
                            </div>
                        </CardContent>
                    </Card>

                    <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 text-center space-y-4 shadow-inner">
                        <div className="size-12 rounded-xl bg-background mx-auto flex items-center justify-center border border-border">
                            <ShieldCheck className="text-primary size-6" />
                        </div>
                        <h4 className="text-sm font-black uppercase tracking-widest">Protocol Guard</h4>
                        <p className="text-[10px] text-muted-foreground font-medium px-4 leading-relaxed">Administrator-level override enabled. All changes are logged in the global system ledger.</p>
                    </div>

                    <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 text-center space-y-3 shadow-inner">
                        <h4 className="text-sm font-black uppercase tracking-widest">Identity Verification</h4>
                        <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                            {(userProfile as any).kycStatus || 'unverified'} · Tier {(userProfile as any).kycTier ?? 0}
                        </p>
                        <Button variant="outline" className="w-full h-12 rounded-2xl font-black uppercase text-[10px] tracking-widest gap-2" onClick={() => router.push('/admin/kyc/queue')}>
                            <ShieldCheck className="size-4" /> Open KYC Queue
                        </Button>
                    </div>
                </aside>

                <div className="lg:col-span-8 space-y-8">
                    <form onSubmit={handleSave} className="space-y-10">
                        <Card className="border-none shadow-sm bg-card rounded-[3rem] overflow-hidden">
                            <CardHeader className="bg-secondary/30 border-b border-border/10 p-8">
                                <CardTitle className="text-xl font-black uppercase tracking-tight flex items-center gap-3">
                                    <FileText className="text-primary" /> Identity Manifest
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="p-8 md:p-10 space-y-10">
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
                                        <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">System Auth Role</Label>
                                        <Select name="role" defaultValue={userProfile.role || 'user'}>
                                            <SelectTrigger className="h-14 bg-secondary/50 border-none rounded-2xl font-black text-sm uppercase tracking-widest px-6 shadow-inner">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="user">Consumer</SelectItem>
                                                <SelectItem value="admin">Administrator</SelectItem>
                                                <SelectItem value="driver">Lyft Pilot</SelectItem>
                                                <SelectItem value="agent">Fleet Agent</SelectItem>
                                                <SelectItem value="vendor">Culinary Partner</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {roleProfile && (
                            <section className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-700">
                                <div className="flex items-center justify-between px-1">
                                    <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary flex items-center gap-2">
                                        <ShieldCheck size={14} /> Documentation Vault
                                    </h3>
                                    <Label className="text-[10px] font-black text-primary uppercase tracking-widest flex items-center gap-2 cursor-pointer hover:underline">
                                        <input type="file" className="sr-only" onChange={handleDocSync} accept="image/*,application/pdf" disabled={isUploading} />
                                        {isUploading ? <Loader2 className="animate-spin size-3" /> : <UploadCloud size={14} />}
                                        Initialize Proof
                                    </Label>
                                </div>
                                
                                <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                                    {roleProfile.documents?.map((url: string, i: number) => (
                                        <div key={i} className="aspect-square rounded-[2rem] bg-secondary/30 border border-border/50 overflow-hidden relative group shadow-sm">
                                            <Image src={url} alt="Doc Proof" fill className="object-cover opacity-60 group-hover:opacity-100 transition-all duration-700 group-hover:scale-110" />
                                            <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/40">
                                                <FileText className="text-white size-8" />
                                            </div>
                                        </div>
                                    ))}
                                    {(!roleProfile.documents || roleProfile.documents.length === 0) && (
                                        <div className="aspect-square rounded-[2rem] bg-secondary/20 border-2 border-dashed border-border flex flex-col items-center justify-center text-muted-foreground opacity-30 gap-3">
                                            <Zap size={24} />
                                            <span className="text-[8px] font-black uppercase tracking-widest">No Manifest</span>
                                        </div>
                                    )}
                                </div>
                            </section>
                        )}

                        <div className="pt-6 border-t border-border/50 flex flex-col sm:flex-row gap-4">
                            <Button type="submit" disabled={isSaving} className="flex-[2] h-16 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] shadow-xl shadow-primary/20 transition-all active:scale-[0.98]">
                                <Save className="size-5 mr-2" />
                                {isSaving ? 'Synchronizing Core...' : 'Commit Audit Changes'}
                            </Button>
                            <Button type="button" variant="outline" className="flex-1 h-16 rounded-2xl font-black uppercase text-[10px] tracking-widest border-border bg-secondary/30 hover:bg-secondary">
                                <Key className="size-4 mr-2" /> Reset Key
                            </Button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
}
