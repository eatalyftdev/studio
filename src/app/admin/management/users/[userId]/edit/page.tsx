'use client';

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, serverTimestamp, getDoc, writeBatch } from 'firebase/firestore';
import { sendPasswordResetEmail } from 'firebase/auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft, User, ShieldCheck, Mail, Phone, Save, Lock, Key, AlertTriangle, Car, Truck, Store } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import LoadingSpinner from '@/components/loading-spinner';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';

export default function EditUserPage() {
    const params = useParams();
    const router = useRouter();
    const firestore = useFirestore();
    const { toast } = useToast();
    const userId = params.userId as string;

    const userRef = useMemoFirebase(() => firestore ? doc(firestore, 'users', userId) : null, [firestore, userId]);
    const { data: userProfile, isLoading } = useDoc(userRef);

    const [isSaving, setIsSaving] = useState(false);
    const [isResetting, setIsResetting] = useState(false);

    const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!userRef || !firestore) return;
        
        setIsSaving(true);
        const formData = new FormData(e.currentTarget);
        
        const firstName = formData.get('firstName') as string;
        const lastName = formData.get('lastName') as string;
        const phoneNumber = formData.get('phoneNumber') as string;
        const role = formData.get('role') as string;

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

            // 2. Sync to Role-Specific Collections if necessary
            const roleCollections = ['drivers', 'agents', 'vendors'];
            for (const coll of roleCollections) {
                const roleRef = doc(firestore, coll, userId);
                const roleSnap = await getDoc(roleRef);
                if (roleSnap.exists()) {
                    const updates: any = {
                        firstName,
                        lastName,
                        phoneNumber,
                        email: userProfile?.email // Ensure email matches
                    };
                    if (coll === 'vendors') {
                        updates.name = `${firstName} ${lastName}`; // Vendor name often follows owner
                    }
                    batch.update(roleRef, updates);
                }
            }

            await batch.commit();
            toast({ title: "Intelligence Synchronized", description: "Profile and role metadata have been updated across the ecosystem." });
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
            // Note: In client-side SDK, we can't change another user's password directly.
            // We trigger a reset email which is the secure administrative standard.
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

    if (isLoading) return <LoadingSpinner />;
    if (!userProfile) return <div className="p-8 text-center uppercase font-black text-muted-foreground">Identity Link Severed</div>;

    const getRoleIcon = () => {
        switch (userProfile.role) {
            case 'driver': return <Car className="size-4" />;
            case 'agent': return <Truck className="size-4" />;
            case 'vendor': return <Store className="size-4" />;
            default: return <User className="size-4" />;
        }
    };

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
                            <Avatar className="size-24 border-4 border-background shadow-xl">
                                <AvatarImage src={userProfile.photoURL} />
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

                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Registered Email (Immutable)</Label>
                                <div className="relative">
                                    <Input value={userProfile.email} disabled className="h-12 bg-secondary/30 border-none rounded-xl font-bold pl-10 opacity-60" />
                                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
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

                        <div className="p-4 rounded-xl bg-destructive/5 border border-destructive/10 flex items-start gap-4">
                            <AlertTriangle className="size-5 text-destructive shrink-0 mt-0.5" />
                            <div className="space-y-1">
                                <p className="text-xs font-black uppercase tracking-widest text-destructive">Administrative Protocol</p>
                                <p className="text-[10px] font-medium text-muted-foreground leading-relaxed">
                                    Identity updates trigger system-wide webhooks. Passwords cannot be viewed directly; only reset via encrypted verification tunnels.
                                </p>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
