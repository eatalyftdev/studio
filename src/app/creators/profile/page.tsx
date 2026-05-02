'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useDoc, useMemoFirebase, useFirestore, useAuth } from '@/firebase';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { updateProfile } from 'firebase/auth';
import { performLogout } from '@/lib/logout';
import LoadingSpinner from '@/components/loading-spinner';
import {
    Edit, ShieldCheck, LogOut, Camera, Loader2, Phone, Mail,
    User, Save, Star, CheckCircle2, Zap, ArrowRight,
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { VerifiedBadge } from '@/components/ui/verified-badge';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useS3Upload } from '@/hooks/use-s3-upload';
import { cn } from '@/lib/utils';
import { PWAInstallButton } from '@/components/pwa-install-button';
import { motion } from 'framer-motion';

export default function CreatorProfilePage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const auth = useAuth();
    const router = useRouter();
    const { toast } = useToast();
    const { uploadFile, isUploading } = useS3Upload();

    const [isSaving, setIsSaving] = useState(false);
    const [isEditing, setIsEditing] = useState(false);

    const profileRef = useMemoFirebase(() =>
        (firestore && user) ? doc(firestore, 'influencers', user.uid) : null,
        [firestore, user]);

    const { data: profile, isLoading: isProfileLoading } = useDoc<any>(profileRef);

    const [formData, setFormData] = useState({ name: '', phoneNumber: '', bio: '', niche: '' });

    useEffect(() => {
        setFormData({
            name: profile?.name || user?.displayName || '',
            phoneNumber: profile?.phoneNumber || user?.phoneNumber || '',
            bio: profile?.bio || '',
            niche: profile?.niche || '',
        });
    }, [profile, user]);

    const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !user || !profileRef) return;
        const result = await uploadFile(file, 'system');
        if (result) {
            await updateProfile(user, { photoURL: result.publicUrl });
            await updateDoc(profileRef, { photoUrl: result.publicUrl, updatedAt: serverTimestamp() });
            toast({ title: 'Photo updated' });
        }
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!profileRef || !user) return;
        setIsSaving(true);
        try {
            await updateProfile(user, { displayName: formData.name });
            await updateDoc(profileRef, { ...formData, updatedAt: serverTimestamp() });
            toast({ title: 'Profile saved', description: 'Your creator profile has been updated.' });
            setIsEditing(false);
        } catch (err) {
            toast({ title: 'Error', description: (err as Error).message, variant: 'destructive' });
        } finally {
            setIsSaving(false);
        }
    };

    const handleLogout = () => { if (auth) performLogout(auth, '/creators'); };

    if (isUserLoading || isProfileLoading) return <LoadingSpinner />;
    if (!user) return null;

    const displayName = formData.name || user.displayName || 'Creator';

    return (
        <div className="min-h-screen bg-[#070707] text-white pb-32 lg:pb-10">

            {/* ─── HEADER ─── */}
            <header className="sticky top-0 z-30 bg-[#070707]/80 backdrop-blur-xl border-b border-white/[0.06] px-5 md:px-8 py-4 flex items-center justify-between">
                <div>
                    <p className="text-[10px] font-black text-fuchsia-400 uppercase tracking-[0.3em]">Creator Studio</p>
                    <h1 className="text-xl font-black text-white mt-0.5">Profile</h1>
                </div>
                <div className="flex items-center gap-2">
                    <PWAInstallButton label="Install" size="sm" variant="outline"
                        className="hidden sm:flex h-9 px-4 rounded-xl font-black text-[9px] uppercase tracking-widest border-fuchsia-500/20 bg-fuchsia-500/10 text-fuchsia-400 hover:bg-fuchsia-500/20 transition-all border" />
                    <button onClick={handleLogout}
                        className="h-9 px-4 rounded-xl flex items-center gap-1.5 text-[10px] font-black text-red-400 uppercase tracking-widest hover:bg-red-500/10 border border-red-500/20 transition-all touch-manipulation">
                        <LogOut size={12} /> Sign Out
                    </button>
                </div>
            </header>

            <div className="max-w-4xl mx-auto px-5 md:px-8 py-6">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">

                    {/* ─── LEFT COLUMN ─── */}
                    <aside className="lg:col-span-4 space-y-4">

                        {/* Avatar card */}
                        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                            className="relative overflow-hidden rounded-3xl bg-[#0e0e0e] border border-white/[0.07] p-7 text-center">
                            <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-fuchsia-500/40 to-transparent" />

                            <div className="relative inline-block mb-5">
                                <input type="file" id="avatar-upload" className="sr-only"
                                    onChange={handleAvatarUpload} accept="image/*" disabled={isUploading} />
                                <label htmlFor="avatar-upload" className="cursor-pointer block group">
                                    <Avatar className="size-28 rounded-[1.5rem] ring-2 ring-fuchsia-500/30 ring-offset-4 ring-offset-[#0e0e0e]">
                                        <AvatarImage src={user.photoURL ?? undefined} className="object-cover" />
                                        <AvatarFallback className="font-black text-3xl bg-fuchsia-500/20 text-fuchsia-300 rounded-[1.5rem]">
                                            {displayName.charAt(0).toUpperCase()}
                                        </AvatarFallback>
                                    </Avatar>
                                    <div className="absolute -bottom-1 -right-1 size-9 rounded-xl bg-gradient-to-br from-fuchsia-600 to-pink-600 flex items-center justify-center shadow-xl border-2 border-[#0e0e0e] group-hover:scale-105 transition-transform">
                                        {isUploading ? <Loader2 size={14} className="animate-spin text-white" /> : <Camera size={14} className="text-white" />}
                                    </div>
                                </label>
                                {profile?.isVerified && (
                                    <VerifiedBadge className="absolute -top-1 -right-1 size-6 border-2 border-[#0e0e0e]" />
                                )}
                            </div>

                            <h2 className="text-xl font-black text-white">{displayName}</h2>
                            <p className="text-[11px] text-white/40 mb-3">{user.email}</p>

                            <div className="flex items-center justify-center gap-2 flex-wrap">
                                <Badge className="bg-fuchsia-500/15 text-fuchsia-300 border-0 text-[9px] font-black uppercase tracking-widest">
                                    {profile?.isVerified ? 'Verified Creator' : 'Creator'}
                                </Badge>
                                <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15">
                                    <span className="size-1.5 rounded-full bg-emerald-400 animate-pulse" />
                                    <span className="text-[9px] font-black text-emerald-400">Live</span>
                                </div>
                            </div>

                            {/* Quick stats */}
                            <div className="mt-5 pt-4 border-t border-white/[0.06] grid grid-cols-2 gap-2">
                                {[
                                    { label: 'Followers', value: profile?.followers?.toLocaleString() || '0' },
                                    { label: 'Impact',    value: profile?.impactScore || '—' },
                                ].map(({ label, value }) => (
                                    <div key={label} className="rounded-xl bg-[#141414] border border-white/[0.06] p-3">
                                        <p className="text-[9px] font-black text-white/30 uppercase tracking-widest">{label}</p>
                                        <p className="text-lg font-black text-white">{value}</p>
                                    </div>
                                ))}
                            </div>
                        </motion.div>

                        {/* Contact info */}
                        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }}
                            className="rounded-2xl bg-[#0e0e0e] border border-white/[0.07] overflow-hidden divide-y divide-white/[0.05]">
                            {[
                                { label: 'Email', value: user.email || 'Not set', icon: Mail },
                                { label: 'Phone', value: formData.phoneNumber || 'Not set', icon: Phone },
                            ].map(({ label, value, icon: Icon }) => (
                                <div key={label} className="flex items-center gap-3 px-4 py-3.5">
                                    <div className="size-8 rounded-lg bg-fuchsia-500/10 flex items-center justify-center shrink-0">
                                        <Icon size={13} className="text-fuchsia-400" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-[9px] font-black text-white/30 uppercase tracking-widest">{label}</p>
                                        <p className="text-[12px] font-bold text-white truncate">{value}</p>
                                    </div>
                                </div>
                            ))}
                        </motion.div>

                        {/* Protocol guard */}
                        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }}
                            className="rounded-2xl bg-[#0e0e0e] border border-white/[0.07] p-5 text-center space-y-2">
                            <div className="size-10 rounded-xl bg-[#1a1a1a] border border-white/10 flex items-center justify-center mx-auto">
                                <ShieldCheck size={16} className="text-fuchsia-400" />
                            </div>
                            <p className="text-[11px] font-black text-white">Protocol Guard</p>
                            <p className="text-[10px] text-white/30 leading-relaxed">
                                Identity synced with the EataLyft network. Verification AM-04 active.
                            </p>
                        </motion.div>
                    </aside>

                    {/* ─── RIGHT COLUMN ─── */}
                    <div className="lg:col-span-8 space-y-4">

                        {/* Edit form */}
                        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.04 }}
                            className="rounded-3xl bg-[#0e0e0e] border border-white/[0.07] overflow-hidden">
                            <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.06]">
                                <div className="flex items-center gap-3">
                                    <div className="size-8 rounded-xl bg-fuchsia-500/10 flex items-center justify-center">
                                        <User size={13} className="text-fuchsia-400" />
                                    </div>
                                    <p className="text-[13px] font-black text-white">Profile Information</p>
                                </div>
                                <button onClick={() => setIsEditing(v => !v)}
                                    className={cn('h-8 px-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all touch-manipulation flex items-center gap-1.5 border',
                                        isEditing
                                            ? 'bg-red-500/10 text-red-400 border-red-500/20'
                                            : 'bg-fuchsia-500/10 text-fuchsia-400 border-fuchsia-500/20 hover:bg-fuchsia-500/20'
                                    )}>
                                    <Edit size={10} /> {isEditing ? 'Cancel' : 'Edit'}
                                </button>
                            </div>
                            <form onSubmit={handleSave} className="p-5 space-y-4">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <Label className="text-[10px] font-black text-white/30 uppercase tracking-widest">Creator Name</Label>
                                        <Input value={formData.name} disabled={!isEditing}
                                            onChange={e => setFormData(d => ({ ...d, name: e.target.value }))}
                                            className={cn('h-11 rounded-xl font-bold text-white transition-colors',
                                                isEditing ? 'bg-[#1c1c1c] border-white/10 focus:border-fuchsia-500/50' : 'bg-[#141414] border-white/5 text-white/50')} />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label className="text-[10px] font-black text-white/30 uppercase tracking-widest">Phone Number</Label>
                                        <Input value={formData.phoneNumber} disabled={!isEditing}
                                            onChange={e => setFormData(d => ({ ...d, phoneNumber: e.target.value }))}
                                            className={cn('h-11 rounded-xl font-bold text-white transition-colors',
                                                isEditing ? 'bg-[#1c1c1c] border-white/10 focus:border-fuchsia-500/50' : 'bg-[#141414] border-white/5 text-white/50')} />
                                    </div>
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-[10px] font-black text-white/30 uppercase tracking-widest">Content Niche</Label>
                                    <Input value={formData.niche} disabled={!isEditing} placeholder="e.g. Food, Tech, Lifestyle…"
                                        onChange={e => setFormData(d => ({ ...d, niche: e.target.value }))}
                                        className={cn('h-11 rounded-xl font-bold text-white transition-colors',
                                            isEditing ? 'bg-[#1c1c1c] border-white/10 focus:border-fuchsia-500/50 placeholder:text-white/20' : 'bg-[#141414] border-white/5 text-white/50')} />
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-[10px] font-black text-white/30 uppercase tracking-widest">Bio</Label>
                                    <textarea value={formData.bio} disabled={!isEditing} rows={4}
                                        placeholder="Tell brands and followers about yourself…"
                                        onChange={e => setFormData(d => ({ ...d, bio: e.target.value }))}
                                        className={cn('w-full rounded-xl font-bold text-white resize-none px-4 py-3 text-sm outline-none transition-colors border',
                                            isEditing
                                                ? 'bg-[#1c1c1c] border-white/10 focus:border-fuchsia-500/50 placeholder:text-white/20'
                                                : 'bg-[#141414] border-white/5 text-white/50')} />
                                </div>
                                {isEditing && (
                                    <button type="submit" disabled={isSaving}
                                        className="w-full h-13 py-3.5 rounded-2xl bg-gradient-to-r from-fuchsia-600 to-pink-600 hover:opacity-90 disabled:opacity-40 text-white font-black text-sm uppercase tracking-widest transition-all active:scale-[0.98] touch-manipulation flex items-center justify-center gap-2 shadow-lg shadow-fuchsia-500/20">
                                        {isSaving ? <><Loader2 size={15} className="animate-spin" /> Saving…</> : <><Save size={15} /> Save Profile</>}
                                    </button>
                                )}
                            </form>
                        </motion.div>

                        {/* Loyalty section */}
                        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
                            className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#1a0030] via-[#14002a] to-[#0e0e0e] border border-fuchsia-900/30 p-6">
                            <div className="absolute -top-12 -right-12 size-48 rounded-full bg-fuchsia-500/10 blur-3xl pointer-events-none" />
                            <div className="absolute opacity-5 -bottom-4 -right-4 rotate-12"><Star size={160} /></div>
                            <div className="relative z-10 flex items-center justify-between gap-4">
                                <div>
                                    <div className="flex items-center gap-2 mb-2">
                                        <Star size={12} className="text-fuchsia-400 fill-fuchsia-400" />
                                        <span className="text-[9px] font-black text-fuchsia-400 uppercase tracking-widest">Ecosystem Loyalty</span>
                                    </div>
                                    <h3 className="text-lg font-black text-white">Creator Loyalty Program</h3>
                                    <p className="text-[11px] text-white/40 leading-relaxed mt-1 max-w-xs">
                                        Your performance is tracked in the global reputation registry. Earn bonuses as you grow.
                                    </p>
                                </div>
                                <div className="size-14 rounded-2xl bg-fuchsia-500/15 border border-fuchsia-500/25 flex items-center justify-center shrink-0 hidden sm:flex">
                                    <Zap size={24} className="text-fuchsia-400" />
                                </div>
                            </div>
                        </motion.div>

                        {/* Account actions */}
                        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.14 }}
                            className="rounded-3xl bg-[#0e0e0e] border border-white/[0.07] overflow-hidden divide-y divide-white/[0.05]">
                            {[
                                { label: 'Security & Privacy', sub: 'Manage access and permissions', icon: ShieldCheck, red: false, action: () => {} },
                            ].map(({ label, sub, icon: Icon, action }) => (
                                <button key={label} onClick={action}
                                    className="w-full flex items-center gap-4 px-5 py-4 hover:bg-white/[0.03] transition-colors text-left touch-manipulation">
                                    <div className="size-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                                        <Icon size={14} className="text-white/40" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className="text-[13px] font-black text-white">{label}</p>
                                        <p className="text-[10px] text-white/30">{sub}</p>
                                    </div>
                                    <ArrowRight size={13} className="text-white/20 shrink-0" />
                                </button>
                            ))}
                            <button onClick={handleLogout}
                                className="w-full flex items-center gap-4 px-5 py-4 hover:bg-red-500/5 transition-colors text-left touch-manipulation">
                                <div className="size-9 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center shrink-0">
                                    <LogOut size={14} className="text-red-400" />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="text-[13px] font-black text-red-400">Sign Out</p>
                                    <p className="text-[10px] text-white/30">End your creator session</p>
                                </div>
                            </button>
                        </motion.div>
                    </div>
                </div>
            </div>
        </div>
    );
}
