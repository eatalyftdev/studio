'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useDoc, useMemoFirebase, useFirestore, useAuth } from '@/firebase';
import { doc, setDoc, getDoc, serverTimestamp } from 'firebase/firestore';
import { supabase } from '@/lib/supabase/client';
import { performLogout } from '@/lib/logout';
import LoadingSpinner from '@/components/loading-spinner';
import {
    Edit3, ShieldCheck, LogOut, Camera, Loader2, Phone, Mail,
    User, Save, Star, CheckCircle2, Zap, ChevronRight, Bell,
    Lock, Instagram, Twitter, Youtube, Globe, Copy, Sun, Moon,
    TrendingUp, Users, Trophy, Gift, X,
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { VerifiedBadge } from '@/components/ui/verified-badge';
import { useToast } from '@/hooks/use-toast';
import { useS3Upload } from '@/hooks/use-s3-upload';
import { cn } from '@/lib/utils';
import { PWAInstallButton } from '@/components/pwa-install-button';
import { motion, AnimatePresence } from 'framer-motion';
import { useCreatorTheme } from '@/components/creator/theme-context';
import Link from 'next/link';

/* ─── Tier system ── */
type TierKey = 'Bronze' | 'Silver' | 'Gold' | 'Diamond';
const TIERS: Record<TierKey, { label: string; min: number; color: string; bg: string; border: string; glow: string; emoji: string }> = {
    Bronze:  { label: 'Bronze',  min: 0,       color: 'text-orange-400',  bg: 'bg-orange-500/10',  border: 'border-orange-500/30',  glow: 'shadow-orange-500/20', emoji: '🥉' },
    Silver:  { label: 'Silver',  min: 50000,   color: 'text-slate-300',   bg: 'bg-slate-400/10',   border: 'border-slate-400/30',   glow: 'shadow-slate-400/20',  emoji: '🥈' },
    Gold:    { label: 'Gold',    min: 200000,  color: 'text-yellow-400',  bg: 'bg-yellow-500/10',  border: 'border-yellow-500/30',  glow: 'shadow-yellow-500/20', emoji: '🏆' },
    Diamond: { label: 'Diamond', min: 500000,  color: 'text-blue-400',    bg: 'bg-blue-500/10',    border: 'border-blue-500/30',    glow: 'shadow-blue-500/20',   emoji: '💎' },
};

function getTier(earnings: number): TierKey {
    if (earnings >= 500000) return 'Diamond';
    if (earnings >= 200000) return 'Gold';
    if (earnings >= 50000)  return 'Silver';
    return 'Bronze';
}

const NEXT_TIER_MIN: Record<TierKey, number> = { Bronze: 50000, Silver: 200000, Gold: 500000, Diamond: Infinity };

type FormData = { name: string; phoneNumber: string; bio: string; niche: string; handle: string; instagram: string; twitter: string; youtube: string; website: string };

export default function CreatorProfilePage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const auth = useAuth();
    const router = useRouter();
    const { toast } = useToast();
    const { isDark, toggleTheme } = useCreatorTheme();
    const { uploadFile, isUploading } = useS3Upload();

    const [isSaving, setIsSaving] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [copying, setCopying] = useState(false);
    const [form, setForm] = useState<FormData>({ name: '', phoneNumber: '', bio: '', niche: '', handle: '', instagram: '', twitter: '', youtube: '', website: '' });

    const profileRef = useMemoFirebase(() =>
        (firestore && user) ? doc(firestore, 'influencers', user.uid) : null, [firestore, user]);
    const statsRef = useMemoFirebase(() =>
        (firestore && user) ? doc(firestore, 'creator_stats', user.uid) : null, [firestore, user]);
    const walletRef = useMemoFirebase(() =>
        (firestore && user) ? doc(firestore, 'wallets', user.uid) : null, [firestore, user]);

    const { data: profile, isLoading: isProfileLoading } = useDoc<any>(profileRef);
    const { data: stats } = useDoc<any>(statsRef);
    const { data: wallet } = useDoc<any>(walletRef);

    useEffect(() => {
        if (!profile && !user) return;
        setForm({
            name:        profile?.name        || user?.displayName || '',
            phoneNumber: profile?.phoneNumber || user?.phoneNumber  || '',
            bio:         profile?.bio         || '',
            niche:       profile?.niche       || '',
            handle:      profile?.handle      || '',
            instagram:   profile?.instagram   || '',
            twitter:     profile?.twitter     || '',
            youtube:     profile?.youtube     || '',
            website:     profile?.website     || '',
        });
    }, [profile, user]);

    const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !user || !profileRef) return;
        const result = await uploadFile(file, 'system');
        if (result) {
            await (supabase as any).from('profiles').update({ photo_url: result.publicUrl }).eq('id', user.uid);
            await setDoc(profileRef, { photoUrl: result.publicUrl, updatedAt: serverTimestamp() }, { merge: true });
            toast({ title: 'Photo updated ✓' });
        }
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!profileRef || !user) return;
        setIsSaving(true);
        try {
            await (supabase as any).from('profiles').update({ display_name: form.name }).eq('id', user.uid);
            
            // Generate promo code if missing
            let currentPromo = profile?.promoCode;
            if (!currentPromo) {
                currentPromo = form.handle ? `EATA${form.handle.toUpperCase()}` : `EATA${user.uid.slice(0,6).toUpperCase()}`;
            }
            
            await setDoc(profileRef, { 
                ...form, 
                promoCode: currentPromo,
                updatedAt: serverTimestamp() 
            }, { merge: true });

            // Create the promo code in the database if it doesn't exist
            if (firestore) {
                const promoDocRef = doc(firestore, 'promo_codes', currentPromo);
                const promoSnap = await getDoc(promoDocRef);
                if (!promoSnap.exists()) {
                    await setDoc(promoDocRef, {
                        code: currentPromo,
                        creatorId: user.uid,
                        isActive: true,
                        discountType: 'fixed',
                        discountValue: 500, // 500 FCFA discount for referrals
                        usedCount: 0,
                        maxUsesPerUser: 1,
                        createdAt: serverTimestamp(),
                        type: 'creator_referral',
                        description: `Creator referral code for ${form.name || form.handle}`
                    });
                }
            }

            toast({ title: 'Profile saved', description: 'Your creator profile has been updated.' });
            setIsEditing(false);
        } catch (err) {
            toast({ title: 'Error', description: (err as Error).message, variant: 'destructive' });
        } finally {
            setIsSaving(false);
        }
    };

    const copyCode = async () => {
        const code = profile?.promoCode ?? '';
        if (!code || copying) return;
        setCopying(true);
        try { await navigator.clipboard.writeText(code); } catch {}
        toast({ title: 'Copied!', description: `${code} copied` });
        setTimeout(() => setCopying(false), 2000);
    };

    const handleLogout = () => { if (auth) performLogout(auth, '/creators'); };

    if (isUserLoading || isProfileLoading) return <LoadingSpinner />;
    if (!user) return null;

    /* ── Computed values ── */
    const displayName   = form.name || user.displayName || 'Creator';
    const totalEarnings = stats?.totalEarnings ?? wallet?.balance ?? 0;
    const invites       = stats?.invites ?? 0;
    const eataPoints    = wallet?.points ?? 0;
    const myRank        = profile?.rank ?? null;
    const promoCode     = profile?.promoCode ?? '';
    const tierKey       = getTier(totalEarnings);
    const tier          = TIERS[tierKey];
    const nextMin       = NEXT_TIER_MIN[tierKey];
    const tierPct       = nextMin === Infinity ? 100 : Math.min(100, Math.round((totalEarnings / nextMin) * 100));

    /* ── Theme classes ── */
    const bg    = isDark ? 'bg-[#070707]'         : 'bg-[#f2f2f2]';
    const card  = isDark ? 'bg-[#0f0f0f] border-white/[0.07]' : 'bg-white border-gray-200';
    const card2 = isDark ? 'bg-[#141414] border-white/[0.07]' : 'bg-gray-50 border-gray-200';
    const txt   = isDark ? 'text-white'            : 'text-gray-900';
    const sub   = isDark ? 'text-white/50'         : 'text-gray-500';
    const sub2  = isDark ? 'text-white/25'         : 'text-gray-400';
    const div   = isDark ? 'border-white/[0.07]'   : 'border-gray-200';
    const inp   = isDark ? 'bg-[#1a1a1a] border-white/10 text-white placeholder:text-white/20' : 'bg-white border-gray-200 text-gray-900 placeholder:text-gray-400';
    const inpD  = isDark ? 'bg-[#141414] border-white/5 text-white/40' : 'bg-gray-50 border-gray-100 text-gray-400';

    const ACCOUNT_SETTINGS = [
        { label: 'Security & Privacy',  sub: 'Password, 2FA, sessions',       icon: Lock,     action: () => {} },
        { label: 'Notifications',        sub: 'Email, push, WhatsApp alerts',  icon: Bell,     action: () => {} },
        { label: 'Growth Analytics',     sub: 'View your performance stats',   icon: TrendingUp, href: '/creators/growth' },
        { label: 'Reward Milestones',    sub: 'Track your next reward',        icon: Gift,     href: '/creators/rewards' },
    ];

    return (
        <div className={cn('min-h-screen pb-28 lg:pb-10 transition-colors duration-300', bg, txt)}>

            {/* ── HEADER ── */}
            <header className={cn('sticky top-0 z-30 backdrop-blur-xl border-b px-5 md:px-8 py-4 flex items-center justify-between',
                isDark ? 'bg-[#070707]/80 border-white/[0.06]' : 'bg-white/80 border-gray-200')}>
                <div>
                    <p className="text-[10px] font-black text-[#f20d0d] uppercase tracking-[0.3em]">Creators Hub</p>
                    <h1 className={cn('text-xl font-black mt-0.5', txt)}>Profile</h1>
                </div>
                <div className="flex items-center gap-2">
                    <button onClick={toggleTheme}
                        className={cn('size-9 rounded-xl flex items-center justify-center transition-colors',
                            isDark ? 'bg-white/5 hover:bg-white/10 text-white/40' : 'bg-gray-100 hover:bg-gray-200 text-gray-400')}>
                        {isDark ? <Sun size={15} /> : <Moon size={15} />}
                    </button>
                    <button onClick={handleLogout}
                        className="h-9 px-4 rounded-xl flex items-center gap-1.5 text-[10px] font-black text-[#f20d0d] uppercase tracking-widest hover:bg-[#f20d0d]/10 border border-[#f20d0d]/20 transition-all touch-manipulation">
                        <LogOut size={12} /> Sign Out
                    </button>
                </div>
            </header>

            <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">

                    {/* ══ LEFT COLUMN ══ */}
                    <aside className="lg:col-span-4 space-y-4">

                        {/* ── Hero profile card ── */}
                        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                            className={cn('relative overflow-hidden rounded-3xl border text-center', card)}>
                            {/* Animated cover */}
                            <div className="relative h-28 overflow-hidden">
                                <div className="absolute inset-0 bg-gradient-to-br from-[#f20d0d]/30 via-[#f20d0d]/10 to-transparent" />
                                <div className="absolute -top-8 -right-8 size-40 rounded-full bg-[#f20d0d]/20 blur-3xl" />
                                <div className="absolute -bottom-4 -left-4 size-24 rounded-full bg-[#f20d0d]/10 blur-2xl" />
                                {/* Tier emoji overlay */}
                                <div className="absolute top-3 right-4 text-3xl opacity-20">{tier.emoji}</div>
                            </div>

                            {/* Avatar + info */}
                            <div className="relative px-6 pb-6 -mt-14">
                                <div className="relative inline-block mb-3">
                                    <input type="file" id="avatar-upload" className="sr-only"
                                        onChange={handleAvatarUpload} accept="image/*" disabled={isUploading} />
                                    <label htmlFor="avatar-upload" className="cursor-pointer block group">
                                        <Avatar className={cn('size-24 rounded-[1.2rem] ring-4 ring-offset-4',
                                            `ring-[${tier.color}]`,
                                            isDark ? 'ring-offset-[#0f0f0f]' : 'ring-offset-white',
                                            'ring-[#f20d0d]/40')}>
                                            <AvatarImage src={user.photoURL ?? undefined} className="object-cover" />
                                            <AvatarFallback className="font-black text-3xl bg-[#f20d0d]/20 text-[#f20d0d] rounded-[1.2rem]">
                                                {displayName.charAt(0).toUpperCase()}
                                            </AvatarFallback>
                                        </Avatar>
                                        <div className={cn('absolute -bottom-1 -right-1 size-8 rounded-xl bg-[#f20d0d] flex items-center justify-center shadow-xl border-2',
                                            isDark ? 'border-[#0f0f0f]' : 'border-white',
                                            'group-hover:scale-110 transition-transform')}>
                                            {isUploading ? <Loader2 size={12} className="animate-spin text-white" /> : <Camera size={12} className="text-white" />}
                                        </div>
                                    </label>
                                    {profile?.isVerified && (
                                        <VerifiedBadge className="absolute -top-1 -right-1 size-6 border-2 border-[#0f0f0f]" />
                                    )}
                                </div>

                                <h2 className={cn('text-xl font-black', txt)}>{displayName}</h2>
                                {form.handle && <p className="text-[#f20d0d] text-[12px] font-bold mt-0.5">@{form.handle}</p>}
                                <p className={cn('text-[11px] mt-0.5', sub)}>{user.email}</p>

                                {/* Tier badge */}
                                <div className={cn('inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border mt-3 text-[10px] font-black uppercase tracking-widest',
                                    tier.bg, tier.border, tier.color)}>
                                    <span>{tier.emoji}</span> {tier.label} Creator
                                </div>

                                {/* Tier progress */}
                                {tierKey !== 'Diamond' && (
                                    <div className="mt-3">
                                        <div className="flex items-center justify-between mb-1">
                                            <span className={cn('text-[9px] font-bold', sub2)}>Progress to {tierKey === 'Bronze' ? 'Silver' : tierKey === 'Silver' ? 'Gold' : 'Diamond'}</span>
                                            <span className="text-[9px] font-black text-[#f20d0d]">{tierPct}%</span>
                                        </div>
                                        <div className={cn('h-1.5 rounded-full overflow-hidden', isDark ? 'bg-white/10' : 'bg-gray-200')}>
                                            <div className="h-full bg-[#f20d0d] rounded-full transition-all duration-700" style={{ width: `${tierPct}%` }} />
                                        </div>
                                        <p className={cn('text-[9px] mt-1', sub2)}>{totalEarnings.toLocaleString()} / {nextMin.toLocaleString()} FCFA</p>
                                    </div>
                                )}
                            </div>

                            {/* Quick stats */}
                            <div className={cn('grid grid-cols-2 divide-x border-t', div, isDark ? 'divide-white/[0.07]' : 'divide-gray-100')}>
                                {[
                                    { label: 'Earned',   value: totalEarnings >= 1000 ? `${(totalEarnings/1000).toFixed(0)}K` : totalEarnings.toString(), suffix: 'FCFA' },
                                    { label: 'Invites',  value: invites.toLocaleString(), suffix: '' },
                                    { label: 'Rank',     value: myRank ? `#${myRank}` : '—', suffix: '' },
                                    { label: 'Points',   value: eataPoints.toLocaleString(), suffix: 'pts' },
                                ].map(({ label, value, suffix }) => (
                                    <div key={label} className={cn('p-3 text-center', isDark ? 'bg-[#0a0a0a]' : 'bg-gray-50')}>
                                        <p className={cn('text-sm font-black', txt)}>{value} <span className="text-[9px] text-[#f20d0d]">{suffix}</span></p>
                                        <p className={cn('text-[9px] font-bold uppercase tracking-widest mt-0.5', sub2)}>{label}</p>
                                    </div>
                                ))}
                            </div>
                        </motion.div>

                        {/* ── Promo code card ── */}
                        {promoCode && (
                            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}
                                className={cn('rounded-2xl border p-4', card)}>
                                <p className={cn('text-[10px] font-black uppercase tracking-widest mb-2', sub)}>Your Promo Code</p>
                                <div className={cn('flex items-center justify-between rounded-xl border px-4 py-2.5', div, isDark ? 'bg-[#1a1a1a]' : 'bg-gray-50')}>
                                    <span className={cn('font-black text-lg tracking-[0.2em]', txt)}>{promoCode}</span>
                                    <button onClick={copyCode}
                                        className={cn('size-7 rounded-lg flex items-center justify-center transition-colors',
                                            copying ? 'text-emerald-400' : isDark ? 'text-white/40 hover:text-white' : 'text-gray-400 hover:text-gray-700')}>
                                        {copying ? <CheckCircle2 size={14} /> : <Copy size={14} />}
                                    </button>
                                </div>
                            </motion.div>
                        )}

                        {/* ── Social links ── */}
                        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }}
                            className={cn('rounded-2xl border overflow-hidden divide-y', card, isDark ? 'divide-white/[0.05]' : 'divide-gray-100')}>
                            {[
                                { label: 'Instagram', icon: Instagram, field: 'instagram' as const, placeholder: '@yourhandle', color: 'text-pink-400' },
                                { label: 'Twitter/X', icon: Twitter,   field: 'twitter'   as const, placeholder: '@yourhandle', color: 'text-sky-400' },
                                { label: 'YouTube',   icon: Youtube,   field: 'youtube'   as const, placeholder: 'Channel URL', color: 'text-red-500' },
                                { label: 'Website',   icon: Globe,     field: 'website'   as const, placeholder: 'https://...', color: 'text-emerald-400' },
                            ].map(({ label, icon: Icon, field, placeholder, color }) => (
                                <div key={label} className={cn('flex items-center gap-3 px-4 py-3', isDark ? 'hover:bg-white/[0.02]' : 'hover:bg-gray-50')}>
                                    <Icon size={15} className={color} />
                                    <div className="flex-1 min-w-0">
                                        <p className={cn('text-[9px] font-black uppercase tracking-widest', sub2)}>{label}</p>
                                        {isEditing ? (
                                            <input value={form[field]} placeholder={placeholder}
                                                onChange={e => setForm(d => ({ ...d, [field]: e.target.value }))}
                                                className={cn('w-full text-[12px] font-bold outline-none bg-transparent border-b pb-0.5 transition-colors', isDark ? 'border-white/10 text-white placeholder:text-white/20' : 'border-gray-200 text-gray-900 placeholder:text-gray-300')} />
                                        ) : (
                                            <p className={cn('text-[12px] font-bold truncate', form[field] ? txt : sub2)}>
                                                {form[field] || placeholder}
                                            </p>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </motion.div>
                    </aside>

                    {/* ══ RIGHT COLUMN ══ */}
                    <div className="lg:col-span-8 space-y-4">

                        {/* ── Edit form ── */}
                        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.04 }}
                            className={cn('rounded-3xl border overflow-hidden', card)}>
                            <div className={cn('flex items-center justify-between px-6 py-4 border-b', div)}>
                                <div className="flex items-center gap-3">
                                    <div className="size-8 rounded-xl bg-[#f20d0d]/10 flex items-center justify-center">
                                        <User size={13} className="text-[#f20d0d]" />
                                    </div>
                                    <p className={cn('text-[13px] font-black', txt)}>Profile Information</p>
                                </div>
                                <button onClick={() => setIsEditing(v => !v)}
                                    className={cn('h-8 px-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all touch-manipulation flex items-center gap-1.5 border',
                                        isEditing
                                            ? 'bg-red-500/10 text-red-400 border-red-500/20'
                                            : 'bg-[#f20d0d]/10 text-[#f20d0d] border-[#f20d0d]/20 hover:bg-[#f20d0d]/20')}>
                                    {isEditing ? <><X size={10} /> Cancel</> : <><Edit3 size={10} /> Edit</>}
                                </button>
                            </div>
                            <form onSubmit={handleSave} className="p-5 space-y-4">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    {[
                                        { label: 'Creator Name',  field: 'name'        as const, placeholder: 'Your full name' },
                                        { label: 'Handle',        field: 'handle'      as const, placeholder: '@yourname' },
                                        { label: 'Phone Number',  field: 'phoneNumber' as const, placeholder: '+237 6XX XXX XXX' },
                                        { label: 'Content Niche', field: 'niche'       as const, placeholder: 'Food, Tech, Lifestyle…' },
                                    ].map(({ label, field, placeholder }) => (
                                        <div key={label} className="space-y-1.5">
                                            <label className={cn('text-[10px] font-black uppercase tracking-widest', sub)}>{label}</label>
                                            <input value={form[field]} disabled={!isEditing} placeholder={placeholder}
                                                onChange={e => setForm(d => ({ ...d, [field]: e.target.value }))}
                                                className={cn('w-full h-11 px-3 rounded-xl text-sm font-bold outline-none border transition-colors',
                                                    isEditing ? inp + ' focus:border-[#f20d0d]/50' : inpD)} />
                                        </div>
                                    ))}
                                </div>
                                <div className="space-y-1.5">
                                    <label className={cn('text-[10px] font-black uppercase tracking-widest', sub)}>Bio</label>
                                    <textarea value={form.bio} disabled={!isEditing} rows={4}
                                        placeholder="Tell brands and followers about yourself…"
                                        onChange={e => setForm(d => ({ ...d, bio: e.target.value }))}
                                        className={cn('w-full rounded-xl font-bold resize-none px-3 py-2.5 text-sm outline-none border transition-colors',
                                            isEditing ? inp + ' focus:border-[#f20d0d]/50' : inpD)} />
                                </div>
                                <AnimatePresence>
                                    {isEditing && (
                                        <motion.button type="submit" disabled={isSaving}
                                            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}
                                            className="w-full h-12 rounded-2xl bg-[#f20d0d] hover:bg-[#d40b0b] disabled:opacity-40 text-white font-black text-sm uppercase tracking-widest transition-all active:scale-[0.98] touch-manipulation flex items-center justify-center gap-2 shadow-lg shadow-[#f20d0d]/20">
                                            {isSaving ? <><Loader2 size={15} className="animate-spin" /> Saving…</> : <><Save size={15} /> Save Profile</>}
                                        </motion.button>
                                    )}
                                </AnimatePresence>
                            </form>
                        </motion.div>

                        {/* ── Tier Loyalty Card ── */}
                        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }}
                            className={cn('relative overflow-hidden rounded-3xl border p-6', card)}>
                            <div className="absolute inset-0 bg-gradient-to-br from-[#f20d0d]/8 via-transparent to-transparent pointer-events-none" />
                            <div className="absolute -top-10 -right-10 size-40 rounded-full bg-[#f20d0d]/10 blur-3xl pointer-events-none" />
                            <div className="relative z-10">
                                <div className="flex items-center justify-between gap-4">
                                    <div>
                                        <div className="flex items-center gap-2 mb-2">
                                            <span className="text-xl">{tier.emoji}</span>
                                            <span className={cn('text-[10px] font-black uppercase tracking-widest', tier.color)}>{tier.label} Creator</span>
                                        </div>
                                        <h3 className={cn('text-lg font-black', txt)}>Creator Loyalty Program</h3>
                                        <p className={cn('text-[11px] leading-relaxed mt-1 max-w-xs', sub)}>
                                            {tierKey === 'Diamond'
                                                ? 'You have reached the highest tier. Elite perks and brand deals await.'
                                                : `Earn ${(nextMin - totalEarnings).toLocaleString()} FCFA more to reach ${tierKey === 'Bronze' ? 'Silver' : tierKey === 'Silver' ? 'Gold' : 'Diamond'}.`}
                                        </p>
                                    </div>
                                    <div className={cn('size-14 rounded-2xl flex items-center justify-center shrink-0 hidden sm:flex border', tier.bg, tier.border)}>
                                        <Zap size={22} className={tier.color} />
                                    </div>
                                </div>
                                {tierKey !== 'Diamond' && (
                                    <div className="mt-4">
                                        <div className={cn('h-2 rounded-full overflow-hidden', isDark ? 'bg-white/10' : 'bg-gray-100')}>
                                            <div className="h-full bg-[#f20d0d] rounded-full transition-all duration-700" style={{ width: `${tierPct}%` }} />
                                        </div>
                                    </div>
                                )}
                            </div>
                        </motion.div>

                        {/* ── Account Settings ── */}
                        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }}
                            className={cn('rounded-3xl border overflow-hidden divide-y', card, isDark ? 'divide-white/[0.05]' : 'divide-gray-100')}>
                            <div className={cn('px-5 py-3.5 border-b', div)}>
                                <p className={cn('text-[11px] font-black uppercase tracking-widest', sub)}>Account</p>
                            </div>
                            {ACCOUNT_SETTINGS.map(({ label, sub: subText, icon: Icon, action, href }) => (
                                href ? (
                                    <Link key={label} href={href}
                                        className={cn('flex items-center gap-4 px-5 py-4 transition-colors text-left',
                                            isDark ? 'hover:bg-white/[0.03]' : 'hover:bg-gray-50')}>
                                        <div className={cn('size-9 rounded-xl flex items-center justify-center shrink-0 border',
                                            isDark ? 'bg-white/5 border-white/10' : 'bg-gray-100 border-gray-200')}>
                                            <Icon size={14} className={isDark ? 'text-white/40' : 'text-gray-400'} />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className={cn('text-[13px] font-black', txt)}>{label}</p>
                                            <p className={cn('text-[10px]', sub)}>{subText}</p>
                                        </div>
                                        <ChevronRight size={13} className={isDark ? 'text-white/20' : 'text-gray-300'} />
                                    </Link>
                                ) : (
                                    <button key={label} onClick={action}
                                        className={cn('w-full flex items-center gap-4 px-5 py-4 transition-colors text-left touch-manipulation',
                                            isDark ? 'hover:bg-white/[0.03]' : 'hover:bg-gray-50')}>
                                        <div className={cn('size-9 rounded-xl flex items-center justify-center shrink-0 border',
                                            isDark ? 'bg-white/5 border-white/10' : 'bg-gray-100 border-gray-200')}>
                                            <Icon size={14} className={isDark ? 'text-white/40' : 'text-gray-400'} />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className={cn('text-[13px] font-black', txt)}>{label}</p>
                                            <p className={cn('text-[10px]', sub)}>{subText}</p>
                                        </div>
                                        <ChevronRight size={13} className={isDark ? 'text-white/20' : 'text-gray-300'} />
                                    </button>
                                )
                            ))}
                            {/* Theme toggle row */}
                            <button onClick={toggleTheme}
                                className={cn('w-full flex items-center gap-4 px-5 py-4 transition-colors text-left touch-manipulation',
                                    isDark ? 'hover:bg-white/[0.03]' : 'hover:bg-gray-50')}>
                                <div className={cn('size-9 rounded-xl flex items-center justify-center shrink-0 border',
                                    isDark ? 'bg-amber-500/10 border-amber-500/20' : 'bg-amber-50 border-amber-200')}>
                                    {isDark ? <Sun size={14} className="text-amber-400" /> : <Moon size={14} className="text-amber-600" />}
                                </div>
                                <div className="flex-1">
                                    <p className={cn('text-[13px] font-black', txt)}>{isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}</p>
                                    <p className={cn('text-[10px]', sub)}>Change the portal appearance</p>
                                </div>
                                <div className={cn('w-9 h-5 rounded-full flex items-center transition-colors px-0.5',
                                    isDark ? 'bg-[#f20d0d] justify-end' : 'bg-gray-200 justify-start')}>
                                    <div className="size-4 rounded-full bg-white shadow-sm" />
                                </div>
                            </button>
                            {/* Install PWA */}
                            <div className={cn('px-5 py-4', isDark ? 'hover:bg-white/[0.03]' : 'hover:bg-gray-50')}>
                                <PWAInstallButton label="Install EataLyft App" size="sm" variant="outline"
                                    className={cn('w-full h-9 rounded-xl font-black text-[10px] uppercase tracking-widest border transition-all',
                                        isDark ? 'border-white/10 bg-white/5 text-white/50 hover:bg-white/10' : 'border-gray-200 bg-gray-50 text-gray-500 hover:bg-gray-100')} />
                            </div>
                            {/* Logout */}
                            <button onClick={handleLogout}
                                className={cn('w-full flex items-center gap-4 px-5 py-4 transition-colors text-left touch-manipulation',
                                    isDark ? 'hover:bg-red-500/5' : 'hover:bg-red-50')}>
                                <div className="size-9 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center shrink-0">
                                    <LogOut size={14} className="text-red-400" />
                                </div>
                                <div className="flex-1">
                                    <p className="text-[13px] font-black text-red-400">Sign Out</p>
                                    <p className={cn('text-[10px]', sub)}>End your creator session</p>
                                </div>
                            </button>
                        </motion.div>

                        {/* Security badge */}
                        <div className={cn('flex items-center justify-center gap-2 text-[9px] font-black uppercase tracking-widest', sub2)}>
                            <ShieldCheck size={10} /> EataLyft Creator Protocol · Verification AM-04 Active
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
