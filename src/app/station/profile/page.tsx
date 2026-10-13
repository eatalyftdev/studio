'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useAuth } from '@/firebase';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { supabase } from '@/lib/supabase/client';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    ArrowLeft, Settings, User, Mail, Phone, MapPin, Building2,
    LogOut, ShieldCheck, Save, Loader2, LayoutDashboard, Activity,
    QrCode, BookOpen, Edit, BarChart3
} from 'lucide-react';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { performLogout } from '@/lib/logout';
import StationNav from '@/components/station/station-nav';

type UserProfile = {
    name: string; email: string; phoneNumber?: string;
    stationName: string; managedAgencyId: string; role: string;
};
type AgencyProfile = { name: string; isVerified?: boolean };

export default function StationProfilePage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const auth = useAuth();
    const router = useRouter();
    const { toast } = useToast();

    const [profile, setProfile] = useState<UserProfile | null>(null);
    const [agency, setAgency] = useState<AgencyProfile | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [isEditing, setIsEditing] = useState(false);

    const [form, setForm] = useState({ name: '', phoneNumber: '' });

    useEffect(() => {
        if (!user || !firestore) return;
        (async () => {
            const snap = await getDoc(doc(firestore, 'users', user.uid));
            if (snap.exists()) {
                const d = snap.data() as UserProfile;
                setProfile(d);
                setForm({ name: d.name || '', phoneNumber: d.phoneNumber || '' });
                const agSnap = await getDoc(doc(firestore, 'agencies', d.managedAgencyId));
                if (agSnap.exists()) setAgency(agSnap.data() as AgencyProfile);
            }
            setIsLoading(false);
        })();
    }, [user, firestore]);

    const handleSave = async () => {
        if (!user || !firestore) return;
        if (!form.name.trim()) {
            toast({ variant: 'destructive', title: 'Name required' }); return;
        }
        setIsSaving(true);
        try {
            await updateDoc(doc(firestore, 'users', user.uid), {
                name: form.name.trim(),
                phoneNumber: form.phoneNumber.trim(),
            });
            if (auth?.currentUser) {
                await (supabase as any).from('profiles').update({ display_name: form.name.trim() }).eq('id', user?.uid ?? '');
            }
            setProfile(prev => prev ? { ...prev, name: form.name.trim(), phoneNumber: form.phoneNumber.trim() } : prev);
            setIsEditing(false);
            toast({ title: 'Profile Updated', description: 'Your details have been saved.' });
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Save Failed', description: err.message });
        } finally {
            setIsSaving(false);
        }
    };

    const handleLogout = async () => {
        try { await performLogout(auth, '/signup/agency/login'); }
        catch { toast({ variant: 'destructive', title: 'Logout failed' }); }
    };

    if (isUserLoading || isLoading) return <LoadingSpinner />;

    const initials = profile?.name?.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || 'SM';

    return (
        <div className="min-h-screen bg-background font-display text-foreground">
            <main className="flex flex-col pb-32 overflow-x-hidden">
                <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 lg:hidden" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div className="flex-1">
                        <p className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Account</p>
                        <h1 className="text-xl font-black uppercase tracking-tighter leading-none">Profile</h1>
                    </div>
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50"
                        onClick={() => setIsEditing(!isEditing)}>
                        <Edit size={18} />
                    </Button>
                </header>

                <div className="p-6 space-y-6 max-w-2xl mx-auto w-full">
                    {/* Avatar */}
                    <div className="flex flex-col items-center gap-4 py-8">
                        <div className="size-24 rounded-[2rem] bg-primary/10 border-2 border-primary/20 flex items-center justify-center">
                            <span className="text-primary font-black text-3xl">{initials}</span>
                        </div>
                        <div className="text-center">
                            <p className="font-black text-xl uppercase tracking-tighter">{profile?.name}</p>
                            <Badge className="mt-2 bg-primary/10 text-primary border-primary/20 font-black text-[8px] uppercase">
                                Station Manager
                            </Badge>
                        </div>
                    </div>

                    {/* Agency info card */}
                    <div className="bg-secondary/30 border border-border/50 rounded-[2rem] p-5 flex items-center gap-4">
                        <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center">
                            <Building2 size={20} className="text-primary" />
                        </div>
                        <div className="flex-1 min-w-0">
                            <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Agency</p>
                            <p className="font-black uppercase tracking-tighter truncate">{agency?.name || '—'}</p>
                        </div>
                        {agency?.isVerified && <ShieldCheck size={18} className="text-primary shrink-0" />}
                    </div>

                    {/* Station card */}
                    <div className="bg-secondary/30 border border-border/50 rounded-[2rem] p-5 flex items-center gap-4">
                        <div className="size-12 rounded-2xl bg-emerald-500/10 flex items-center justify-center">
                            <MapPin size={20} className="text-emerald-500" />
                        </div>
                        <div className="flex-1">
                            <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Assigned Station</p>
                            <p className="font-black uppercase tracking-tighter">{profile?.stationName || '—'}</p>
                        </div>
                    </div>

                    {/* Editable fields */}
                    <div className="bg-card border border-border/50 rounded-[2rem] p-6 space-y-5">
                        <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Personal Details</p>

                        {[
                            { key: 'name', label: 'Full Name', icon: User, type: 'text', editable: true },
                            { key: 'email', label: 'Email', icon: Mail, type: 'email', editable: false, value: profile?.email },
                            { key: 'phoneNumber', label: 'Phone', icon: Phone, type: 'tel', editable: true },
                        ].map(field => (
                            <div key={field.key} className="space-y-1.5">
                                <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">{field.label}</Label>
                                <div className="relative">
                                    <field.icon size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
                                    <Input
                                        type={field.type}
                                        className={cn("pl-10 h-12 rounded-2xl border-border/50 font-bold text-sm",
                                            isEditing && field.editable ? "bg-background" : "bg-secondary/30 opacity-70"
                                        )}
                                        value={field.value !== undefined ? field.value : (form as any)[field.key]}
                                        onChange={e => field.editable && setForm(prev => ({ ...prev, [field.key]: e.target.value }))}
                                        readOnly={!isEditing || !field.editable}
                                    />
                                </div>
                            </div>
                        ))}

                        {isEditing && (
                            <div className="flex gap-3 pt-2">
                                <Button variant="outline" className="flex-1 h-12 rounded-2xl font-black uppercase tracking-widest text-[10px]"
                                    onClick={() => setIsEditing(false)}>
                                    Cancel
                                </Button>
                                <Button className="flex-1 h-12 rounded-2xl font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/20 gap-2"
                                    onClick={handleSave} disabled={isSaving}>
                                    {isSaving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                                    {isSaving ? 'Saving…' : 'Save Changes'}
                                </Button>
                            </div>
                        )}
                    </div>

                    {/* Sign out */}
                    <Button variant="outline" onClick={handleLogout}
                        className="w-full h-14 rounded-[2rem] font-black uppercase tracking-widest text-[10px] border-destructive/20 text-destructive hover:bg-destructive hover:text-white gap-3 lg:hidden">
                        <LogOut size={16} /> Sign Out
                    </Button>
                </div>
            </main>
            <StationNav />
        </div>
    );
}
