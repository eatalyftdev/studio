'use client';

/**
 * @fileOverview Influencer Professional Terminal.
 * Synchronized with the EataSync Identity and Financial Core.
 */

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useDoc, useMemoFirebase, useFirestore, useAuth } from '@/firebase';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { updateProfile } from 'firebase/auth';
import { performLogout } from '@/lib/logout';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { 
    ArrowLeft, 
    Edit, 
    ShieldCheck, 
    LogOut,
    Camera, 
    Loader2, 
    Phone, 
    Mail, 
    User, 
    Save, 
    Sun, 
    Moon, 
    Activity, 
    Star 
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { VerifiedBadge } from '@/components/ui/verified-badge';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useS3Upload } from '@/hooks/use-s3-upload';
import { cn } from '@/lib/utils';
import { PWAInstallButton } from '@/components/pwa-install-button';
import PWAInstallCard from '@/components/PWAInstallCard';

export default function InfluencerProfilePage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const auth = useAuth();
    const router = useRouter();
    const { toast } = useToast();
    const { uploadFile, isUploading } = useS3Upload();
    
    const [isSaving, setIsSaving] = useState(false);
    const [isDark, setIsDark] = useState(true);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'dark';
        setIsDark(theme === 'dark');
    }, []);

    const toggleTheme = () => {
        const newTheme = isDark ? 'light' : 'dark';
        setIsDark(newTheme === 'dark');
        localStorage.setItem('theme', newTheme);
        if (newTheme === 'dark') document.documentElement.classList.add('dark');
        else document.documentElement.classList.remove('dark');
    };

    const influencerRef = useMemoFirebase(() => (firestore && user) ? doc(firestore, 'influencers', user.uid) : null, [firestore, user]);
    const { data: influencer, isLoading: isProfileLoading } = useDoc<any>(influencerRef);

    const [formData, setFormData] = useState({
        name: '',
        phoneNumber: ''
    });

    useEffect(() => {
        if (influencer) {
            setFormData({
                name: influencer.name || '',
                phoneNumber: influencer.phoneNumber || ''
            });
        }
    }, [influencer]);

    const handleAvatarSync = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !user || !influencerRef) return;

        const result = await uploadFile(file, 'system');
        if (result) {
            await updateProfile(user, { photoURL: result.publicUrl });
            await updateDoc(influencerRef, { photoUrl: result.publicUrl, updatedAt: serverTimestamp() });
            toast({ title: "Visual Node Synced", description: "Identity portrait updated." });
        }
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!influencerRef || !user) return;
        setIsSaving(true);
        try {
            await updateProfile(user, { displayName: formData.name });
            await updateDoc(influencerRef, {
                ...formData,
                updatedAt: serverTimestamp()
            });
            toast({ title: "Intelligence Synchronized", description: "Identity manifest has been updated." });
        } catch (error) {
toast({ title: "Error", description: (error as Error).message, variant: "destructive" });
        } finally {
            setIsSaving(false);
        }
    };

    const handleLogout = () => { if (auth) performLogout(auth, '/login'); };

    if (isUserLoading || isProfileLoading) return <LoadingSpinner />;

    return (
        <div className="flex-1 flex flex-col space-y-10 animate-in fade-in duration-1000 p-6 md:p-10 lg:p-12">
            <header className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div>
                        <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground leading-none">Partner Manifest</h2>
                        <p className="text-[10px] font-black text-primary uppercase tracking-[0.3em] mt-2">Identity & Account Config</p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 active:scale-90 transition-all" onClick={toggleTheme}>
                        {isDark ? <Sun size={20} className="text-amber-500" /> : <Moon size={20} className="text-primary" />}
                    </Button>
                    <PWAInstallButton
                        label="Install App"
                        size="sm"
                        variant="outline"
                        className="rounded-2xl h-12 px-4 font-black uppercase tracking-widest text-[9px] border-primary/20 bg-primary/10 text-primary hover:bg-primary hover:text-white transition-all"
                    />
                    <Button onClick={handleLogout} variant="ghost" className="rounded-2xl h-12 px-6 font-black uppercase tracking-widest text-[9px] text-destructive hover:bg-destructive/5 transition-all">
                        <LogOut size={16} className="mr-2" /> Disconnect
                    </Button>
                </div>
            </header>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
                <aside className="lg:col-span-4 space-y-8">
                    <Card className="border-none shadow-2xl bg-card overflow-hidden rounded-[3rem] relative group">
                        <div className="absolute top-0 left-0 w-full h-1.5 bg-primary"></div>
                        <CardContent className="p-10 flex flex-col items-center text-center">
                            <div className="relative group/avatar cursor-pointer">
                                <input type="file" className="sr-only" id="creator-avatar-sync" onChange={handleAvatarSync} accept="image/*" disabled={isUploading} />
                                <Label htmlFor="creator-avatar-sync" className="cursor-pointer">
                                    <Avatar className="size-40 border-4 border-background shadow-2xl relative z-10 rounded-[2.5rem]">
                                        <AvatarImage src={user?.photoURL || ''} className="object-cover" />
                                        <AvatarFallback className="font-black text-4xl bg-secondary text-primary uppercase">{user?.displayName?.[0]}</AvatarFallback>
                                    </Avatar>
                                    {influencer?.isVerified && <VerifiedBadge className="absolute -bottom-1 -right-1 z-20 border-4 border-background size-10" />}
                                    <div className="absolute bottom-2 right-2 bg-primary text-white rounded-xl size-10 shadow-xl border-4 border-background flex items-center justify-center z-30 hover:scale-110 transition-transform">
                                        {isUploading ? <Loader2 className="animate-spin size-4" /> : <Camera size={24} />}
                                    </div>
                                </Label>
                            </div>
                            
                            <div className="mt-8 space-y-3">
                                <h3 className="text-3xl font-black uppercase tracking-tighter text-foreground leading-none">{formData.name || 'Creator Hub'}</h3>
                                <Badge className="bg-primary/10 text-primary border-primary/20 text-[10px] font-black uppercase tracking-widest px-3 h-6">Verified Creator Node</Badge>
                            </div>

                            <div className="w-full h-px bg-border/50 my-10"></div>

                            <div className="w-full space-y-4">
                                <div className="flex items-center gap-4 px-6 py-4 rounded-2xl bg-secondary/30 border border-border/50 text-left">
                                    <Mail className="size-4 text-primary" />
                                    <div className="flex flex-col min-w-0">
                                        <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">Digital Terminal</span>
                                        <span className="text-xs font-bold truncate">{user?.email}</span>
                                    </div>
                                </div>
                                <div className="flex items-center gap-4 px-6 py-4 rounded-2xl bg-secondary/30 border border-border/50 text-left">
                                    <Phone className="size-4 text-primary" />
                                    <div className="flex flex-col min-w-0">
                                        <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">Support Proxy</span>
                                        <span className="text-xs font-bold">{formData.phoneNumber || 'N/A'}</span>
                                    </div>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 text-center space-y-4 shadow-inner">
                        <div className="size-12 rounded-xl bg-background mx-auto flex items-center justify-center border border-border shadow-sm text-primary">
                            <ShieldCheck size={24} />
                        </div>
                        <h4 className="text-sm font-black uppercase tracking-widest text-foreground">Protocol Guard</h4>
                        <p className="text-[9px] text-muted-foreground font-medium px-4 leading-relaxed uppercase tracking-widest opacity-60">
                            Partner nodes are end-to-end synchronized with the national grid. Identity verification AM-04 active.
                        </p>
                    </div>
                </aside>

                <div className="lg:col-span-8 space-y-10">
                    <Card className="border-none shadow-sm bg-card rounded-[3rem] overflow-hidden">
                        <CardHeader className="bg-secondary/30 border-b border-border/10 p-8">
                            <CardTitle className="text-xl font-black uppercase tracking-tight flex items-center gap-3">
                                <User className="text-primary size-5" /> Profile Intelligence
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-8">
                            <form onSubmit={handleSave} className="space-y-8">
                                <div className="space-y-3">
                                    <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Legal Creator Name</Label>
                                    <Input className="h-14 rounded-2xl bg-secondary/50 border-none font-bold px-6 shadow-inner" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} />
                                </div>
                                <div className="space-y-3">
                                    <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Verified Mobile Proxy</Label>
                                    <Input className="h-14 rounded-2xl bg-secondary/50 border-none font-bold px-6 shadow-inner" value={formData.phoneNumber} onChange={e => setFormData({...formData, phoneNumber: e.target.value})} />
                                </div>
                                <Button type="submit" disabled={isSaving} className="w-full h-16 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] text-[11px] shadow-xl shadow-primary/20 transition-all active:scale-[0.98] group">
                                    {isSaving ? <Loader2 className="animate-spin mr-2" /> : <Save className="size-5 mr-2" />}
                                    Commit Protocol Update
                                </Button>
                            </form>
                        </CardContent>
                    </Card>

                    <section className="p-10 rounded-[3.5rem] bg-[#1c2434] text-white shadow-2xl relative overflow-hidden group">
                        <div className="absolute top-0 right-0 p-10 opacity-10 rotate-12 transition-transform group-hover:rotate-0 duration-1000">
                            <Star size={200} />
                        </div>
                        <div className="relative z-10 space-y-6">
                            <div className="size-14 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/10 shadow-xl">
                                <Star size={28} className="text-primary animate-pulse" />
                            </div>
                            <div className="space-y-2">
                                <h3 className="text-2xl font-black uppercase tracking-tighter">Ecosystem Loyalty</h3>
                                <p className="text-sm font-medium text-white/60 leading-relaxed uppercase tracking-widest opacity-80 max-w-md">
                                    As a verified creator, your performance nodes are tracked in the global reputation registry.
                                </p>
                            </div>
                        </div>
                    </section>

                    <PWAInstallCard />
                </div>
            </div>
        </div>
    );
}
