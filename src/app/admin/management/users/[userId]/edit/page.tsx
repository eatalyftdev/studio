'use client';

import React, { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, serverTimestamp } from 'firebase/firestore';
import { updateDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft, User, ShieldCheck, Mail, Phone, Save } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import LoadingSpinner from '@/components/loading-spinner';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

export default function EditUserPage() {
    const params = useParams();
    const router = useRouter();
    const firestore = useFirestore();
    const { toast } = useToast();
    const userId = params.userId as string;

    const userRef = useMemoFirebase(() => firestore ? doc(firestore, 'users', userId) : null, [firestore, userId]);
    const { data: userProfile, isLoading } = useDoc(userRef);

    const [isSaving, setIsSaving] = useState(false);

    const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!userRef) return;
        
        setIsSaving(true);
        const formData = new FormData(e.currentTarget);
        
        const data = {
            firstName: formData.get('firstName') as string,
            lastName: formData.get('lastName') as string,
            phoneNumber: formData.get('phoneNumber') as string,
            role: formData.get('role') as string,
            updatedAt: serverTimestamp(),
        };

        try {
            updateDocumentNonBlocking(userRef, data);
            toast({ title: "Profile Synchronized", description: "The core identity data has been updated." });
            router.back();
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Update Failed", description: error.message });
        } finally {
            setIsSaving(false);
        }
    };

    if (isLoading) return <LoadingSpinner />;
    if (!userProfile) return <div className="p-8 text-center uppercase font-black text-muted-foreground">User Trace Lost</div>;

    return (
        <div className="w-full max-w-2xl mx-auto space-y-6 lg:space-y-8 animate-in fade-in duration-700">
            <div className="flex items-center gap-4">
                <Button variant="outline" size="icon" className="rounded-full" onClick={() => router.back()}>
                    <ArrowLeft size={18} />
                </Button>
                <div>
                    <h2 className="text-3xl font-black uppercase tracking-tight text-foreground">Edit Identity</h2>
                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">Identity UID: {userId.substring(0,12)}...</p>
                </div>
            </div>

            <Card className="border-none shadow-sm bg-card overflow-hidden">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-8 text-center">
                    <div className="relative inline-block mx-auto">
                        <Avatar className="size-24 border-4 border-background shadow-xl">
                            <AvatarImage src={userProfile.photoURL} />
                            <AvatarFallback className="text-2xl font-black">{userProfile.firstName?.[0]}{userProfile.lastName?.[0]}</AvatarFallback>
                        </Avatar>
                        <div className="absolute -bottom-1 -right-1 size-8 bg-primary rounded-full border-4 border-background flex items-center justify-center text-white shadow-lg">
                            <User size={14} />
                        </div>
                    </div>
                    <CardTitle className="text-xl font-black uppercase tracking-tight mt-4">{userProfile.firstName} {userProfile.lastName}</CardTitle>
                    <CardDescription className="text-[10px] font-bold uppercase tracking-widest text-primary">System Role: {userProfile.role || 'User'}</CardDescription>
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
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Registered Email (Read Only)</Label>
                            <div className="relative">
                                <Input value={userProfile.email} disabled className="h-12 bg-secondary/30 border-none rounded-xl font-bold pl-10 opacity-60" />
                                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Phone Number</Label>
                                <div className="relative group">
                                    <Input name="phoneNumber" defaultValue={userProfile.phoneNumber} className="h-12 bg-secondary/50 border-none rounded-xl font-bold pl-10" />
                                    <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Platform Role</Label>
                                <Select name="role" defaultValue={userProfile.role || 'user'}>
                                    <SelectTrigger className="h-12 bg-secondary/50 border-none rounded-xl font-bold">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="user">Standard User</SelectItem>
                                        <SelectItem value="admin">Administrator</SelectItem>
                                        <SelectItem value="driver">Lyft Pilot</SelectItem>
                                        <SelectItem value="agent">Fleet Agent</SelectItem>
                                        <SelectItem value="vendor">Culinary Vendor</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        <Button type="submit" disabled={isSaving} className="w-full h-14 mt-4 font-black uppercase tracking-widest text-sm shadow-xl shadow-primary/20 gap-3 group">
                            <Save className="size-5 group-hover:scale-110 transition-transform" />
                            {isSaving ? 'Synchronizing Intelligence...' : 'Update Core Profile'}
                        </Button>
                    </form>
                </CardContent>
            </Card>
        </div>
    );
}