'use client';

/**
 * @fileOverview Dispatcher Identity & Terminal Configuration.
 * Specialized terminal for dispatchers to manage their profile and grid synchronization settings.
 * Powered by EataSync S3 media protocol and Firestore identity core.
 */

import React, { useState, useEffect } from 'react';
import { useUser, useFirestore, useDoc, useMemoFirebase, useAuth } from '@/firebase';
import { supabase } from '@/lib/supabase/client';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';

import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { 
    User, 
    Mail, 
    Phone, 
    ShieldCheck, 
    Shield,
    Camera, 
    Loader2, 
    Save, 
    Zap, 
    Settings,
    Activity,
    Bell,
    Moon,
    Sun,
    Smartphone,
    Lock,
    Key
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useToast } from '@/hooks/use-toast';
import { useS3Upload } from '@/hooks/use-s3-upload';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';

export default function DispatchSettingsPage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const { uploadFile, isUploading } = useS3Upload();
    
    const [isSaving, setIsSaving] = useState(false);
    const [isDark, setIsDark] = useState(false);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'light';
        setIsDark(theme === 'dark');
    }, []);

    const toggleTheme = () => {
        const newTheme = !isDark;
        setIsDark(newTheme);
        localStorage.setItem('theme', newTheme ? 'dark' : 'light');
        if (newTheme) document.documentElement.classList.add('dark');
        else document.documentElement.classList.remove('dark');
    };

    const userRef = useMemoFirebase(() => (firestore && user) ? doc(firestore, 'users', user.uid) : null, [firestore, user]);
    const { data: profile, isLoading: isProfileLoading } = useDoc<any>(userRef);

    const [formData, setFormData] = useState({
        firstName: '',
        lastName: '',
        phoneNumber: ''
    });

    useEffect(() => {
        if (profile) {
            setFormData({
                firstName: profile.firstName || '',
                lastName: profile.lastName || '',
                phoneNumber: profile.phoneNumber || ''
            });
        }
    }, [profile]);

    const handleAvatarSync = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !user || !userRef) return;

        const result = await uploadFile(file, 'system');
        if (result) {
            await (supabase as any).from('profiles').update({ photo_url: result.publicUrl }).eq('id', user.uid);
            await updateDoc(userRef, { photoURL: result.publicUrl, updatedAt: serverTimestamp() });
            toast({ title: "Visual Node Synced", description: "Terminal portrait updated in the cloud registry." });
        }
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!userRef || !user) return;
        setIsSaving(true);
        try {
            await (supabase as any).from('profiles').update({ display_name: `${formData.firstName} ${formData.lastName}` }).eq('id', user.uid);
            await updateDoc(userRef, {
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

    if (isUserLoading || isProfileLoading) return <LoadingSpinner />;

    return (
        <div className={cn(
            "flex-1 flex flex-col animate-in fade-in duration-1000 overflow-y-auto no-scrollbar selection:bg-[#f20d0d] selection:text-white",
            isDark ? "bg-[#070707] text-white" : "bg-[#f2f2f2] text-slate-900"
        )}>
            <header className={cn(
                "sticky top-0 z-50 backdrop-blur-xl border-b px-8 h-24 flex items-center justify-between shrink-0",
                isDark ? "bg-[#070707]/80 border-white/[0.07]" : "bg-[#f2f2f2]/80 border-slate-200"
            )}>
                <div className="flex items-center gap-4">
                    <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shadow-xl border border-primary/5">
                        <Settings size={24} />
                    </div>
                    <div>
                        <h1 className="text-2xl font-black uppercase tracking-tighter leading-none">Profile Config</h1>
                        <p className="text-[10px] font-black text-primary uppercase tracking-[0.3em] mt-2 opacity-60">Identity & Terminal Node</p>
                    </div>
                </div>
                <Badge variant="outline" className={cn("h-10 px-5 rounded-xl font-black text-[9px] uppercase tracking-[0.3em] border-primary/20 text-primary", isDark ? "bg-[#0f0f0f]" : "bg-white")}>
                    <ShieldCheck size={14} className="mr-2" /> Authorized Session
                </Badge>
            </header>

            <main className="max-w-4xl mx-auto w-full p-8 md:p-12 pb-40 space-y-12">
                
                <section className="flex flex-col md:flex-row gap-12 items-start">
                    <aside className="w-full md:w-80 flex flex-col items-center gap-8">
                        <div className="relative group">
                            <div className="absolute inset-0 bg-primary/20 rounded-[3rem] blur-3xl animate-pulse opacity-40"></div>
                            <Avatar className="size-48 border-4 border-background shadow-2xl relative z-10 rounded-[3rem]">
                                <AvatarImage src={user?.photoURL || ''} className="object-cover" />
                                <AvatarFallback className="font-black text-5xl bg-secondary text-primary uppercase">{user?.displayName?.[0] || 'D'}</AvatarFallback>
                            </Avatar>
                            <input type="file" id="dispatch-photo-sync" className="sr-only" onChange={handleAvatarSync} accept="image/*" disabled={isUploading} />
                            <Label htmlFor="dispatch-photo-sync" className="absolute bottom-2 right-2 size-12 rounded-2xl bg-primary text-white shadow-xl border-4 border-background flex items-center justify-center z-20 cursor-pointer hover:scale-110 transition-transform active:scale-95">
                                {isUploading ? <Loader2 className="animate-spin size-5" /> : <Camera size={20} />}
                            </Label>
                        </div>
                        <div className="text-center space-y-2">
                            <h3 className="text-2xl font-black uppercase tracking-tighter">{user?.displayName || 'Dispatcher'}</h3>
                            <Badge className="bg-primary/10 text-primary border-primary/20 text-[9px] font-black uppercase tracking-[0.2em] px-3 h-6">Verified Personnel</Badge>
                        </div>

                        <div className={cn("w-full p-8 rounded-[2.5rem] text-center space-y-4 shadow-inner border", isDark ? "bg-white/[0.03] border-white/[0.06]" : "bg-slate-50 border-slate-200")}>
                            <div className={cn("size-12 rounded-xl mx-auto flex items-center justify-center border border-border shadow-sm text-primary", isDark ? "bg-[#1a1a1a]" : "bg-white")}>
                                <ShieldCheck size={24} />
                            </div>
                            <h4 className="text-xs font-black uppercase tracking-widest">Protocol Guard</h4>
                            <p className="text-[9px] text-muted-foreground font-medium px-4 leading-relaxed opacity-60">
                                Terminal identity nodes are end-to-end synchronized with the national logistics grid. Access is monitored.
                            </p>
                        </div>
                    </aside>

                    <div className="flex-1 space-y-10 w-full">
                        <Card className={cn("border-none shadow-sm rounded-[3rem] overflow-hidden", isDark ? "bg-[#0f0f0f] border border-white/[0.07]" : "bg-white border border-slate-200")}>
                            <CardHeader className="bg-secondary/30 border-b border-border/10 p-8">
                                <CardTitle className="text-lg font-black uppercase tracking-tight flex items-center gap-3">
                                    <User className="text-primary size-5" /> Legal Identity
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="p-8">
                                <form onSubmit={handleSave} className="space-y-8">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                        <div className="space-y-3">
                                            <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">First Name</Label>
                                            <Input className="h-14 rounded-2xl bg-secondary/50 border-none font-bold px-6 shadow-inner" value={formData.firstName} onChange={e => setFormData({...formData, firstName: e.target.value})} />
                                        </div>
                                        <div className="space-y-3">
                                            <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Last Name</Label>
                                            <Input className="h-14 rounded-2xl bg-secondary/50 border-none font-bold px-6 shadow-inner" value={formData.lastName} onChange={e => setFormData({...formData, lastName: e.target.value})} />
                                        </div>
                                    </div>
                                    <div className="space-y-3">
                                        <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Contact Terminal (Phone)</Label>
                                        <div className="relative group">
                                            <Phone className="absolute left-5 top-1/2 -translate-y-1/2 size-4 text-primary opacity-40 group-focus-within:opacity-100 transition-opacity" />
                                            <Input className="h-14 bg-secondary/50 border-none rounded-2xl font-bold pl-12 shadow-inner" value={formData.phoneNumber} onChange={e => setFormData({...formData, phoneNumber: e.target.value})} />
                                        </div>
                                    </div>
                                    <div className="space-y-3 opacity-60">
                                        <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Auth Proxy (Email)</Label>
                                        <div className="relative group">
                                            <Mail className="absolute left-5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                                            <Input className="h-14 bg-secondary/50 border-none rounded-2xl font-bold pl-12 shadow-inner" value={user?.email || ''} readOnly />
                                        </div>
                                    </div>
                                    <Button type="submit" disabled={isSaving} className="w-full h-16 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] text-[11px] shadow-xl shadow-primary/20 transition-all active:scale-95 group">
                                        {isSaving ? <Loader2 className="animate-spin mr-2" /> : <Save className="size-5 mr-2" />}
                                        Commit Manifest Sync
                                    </Button>
                                </form>
                            </CardContent>
                        </Card>

                        <section className="space-y-6">
                            <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary ml-1">Terminal Preferences</h3>
                            <div className="grid gap-4">
                                <div className={cn("p-6 rounded-[2rem] flex items-center justify-between group hover:border-[#f20d0d]/20 transition-all shadow-sm border", isDark ? "bg-[#0f0f0f] border-white/[0.07]" : "bg-white border-slate-200")}>
                                    <div className="flex items-center gap-5">
                                        <div className={cn("size-12 rounded-2xl flex items-center justify-center text-[#f20d0d] group-hover:bg-[#f20d0d] group-hover:text-white transition-all shadow-inner", isDark ? "bg-white/[0.06]" : "bg-slate-100")}>
                                            {isDark ? <Moon size={22}/> : <Sun size={22}/>}
                                        </div>
                                        <div>
                                            <p className="font-black text-sm uppercase tracking-tighter">Interface Protocol</p>
                                            <p className={cn("text-[9px] font-bold uppercase opacity-60", isDark ? "text-white/40" : "text-slate-400")}>Toggle Light / Dark Deck</p>
                                        </div>
                                    </div>
                                    <Switch checked={isDark} onCheckedChange={toggleTheme} />
                                </div>

                                <div className={cn("p-6 rounded-[2rem] flex items-center justify-between group hover:border-[#f20d0d]/20 transition-all shadow-sm border", isDark ? "bg-[#0f0f0f] border-white/[0.07]" : "bg-white border-slate-200")}>
                                    <div className="flex items-center gap-5">
                                        <div className={cn("size-12 rounded-2xl flex items-center justify-center text-[#f20d0d] group-hover:bg-[#f20d0d] group-hover:text-white transition-all shadow-inner", isDark ? "bg-white/[0.06]" : "bg-slate-100")}>
                                            <Bell size={22}/>
                                        </div>
                                        <div>
                                            <p className="font-black text-sm uppercase tracking-tighter">Auditory Alerts</p>
                                            <p className={cn("text-[9px] font-bold uppercase opacity-60", isDark ? "text-white/40" : "text-slate-400")}>Incoming mission notifications</p>
                                        </div>
                                    </div>
                                    <Switch defaultChecked />
                                </div>

                                <div className={cn("p-6 rounded-[2rem] flex items-center justify-between group hover:border-[#f20d0d]/20 transition-all shadow-sm border opacity-60", isDark ? "bg-[#0f0f0f] border-white/[0.07]" : "bg-white border-slate-200")}>
                                    <div className="flex items-center gap-5">
                                        <div className="size-12 rounded-2xl bg-secondary flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all shadow-inner">
                                            <Shield size={22}/>
                                        </div>
                                        <div>
                                            <p className="font-black text-sm uppercase tracking-tighter">Two-Factor Auth</p>
                                            <p className="text-[9px] font-bold text-muted-foreground uppercase opacity-60">Biometric manifest verify</p>
                                        </div>
                                    </div>
                                    <Badge variant="secondary" className="text-[8px] font-black uppercase h-5">PENDING</Badge>
                                </div>
                            </div>
                        </section>
                    </div>
                </section>
            </main>
        </div>
    );
}
