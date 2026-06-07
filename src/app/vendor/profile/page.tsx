'use client';

/**
 * @fileOverview Vendor Professional Identity Terminal — Horizon 2.0.
 * Full-spectrum premium rebuild: red #f20d0d accent, dark/light theme,
 * 2-column desktop layout, S3 photo sync, Firestore profile editing,
 * kitchen visibility toggle, PWA install, account deletion flow.
 */

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useUser, useFirestore, useDoc, useMemoFirebase, useAuth } from '@/firebase';
import { doc, collection, deleteDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { supabase } from '@/lib/supabase/client';
import { performLogout } from '@/lib/logout';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import {
    ArrowLeft, Camera, LogOut, Mail, Phone, MapPin, ChevronRight,
    X, Wallet, AlertTriangle, ShieldCheck, Activity, Loader2,
    Sun, Moon, Utensils, Star, Edit, Save, Power, Zap, Award
} from 'lucide-react';
import { VerifiedBadge } from '@/components/ui/verified-badge';
import Image from 'next/image';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useS3Upload } from '@/hooks/use-s3-upload';
import { PWAInstallButton } from '@/components/pwa-install-button';
import PWAInstallCard from '@/components/PWAInstallCard';
import { cn } from '@/lib/utils';

type VendorProfile = {
    id: string;
    name: string;
    description: string;
    cuisine: string[];
    phoneNumber: string;
    email: string;
    address: string;
    isVerified: boolean;
    photoUrl?: string;
    isOpen: boolean;
    slogan?: string;
    walletBalance?: number;
    createdAt?: any;
};

const profileSchema = z.object({
    name: z.string().min(1, 'Restaurant name is required.'),
    description: z.string().min(10, 'Description is too short.').optional().or(z.literal('')),
    phoneNumber: z.string().min(1, 'Phone number is required.'),
    email: z.string().email('Invalid email address.'),
    address: z.string().min(1, 'Address is required.'),
    isOpen: z.boolean(),
    slogan: z.string().optional(),
});

export default function VendorProfilePage() {
    const { user, isUserLoading, reauthenticate } = useUser();
    const firestore = useFirestore();
    const auth = useAuth();
    const router = useRouter();
    const { toast } = useToast();
    const { uploadFile, isUploading } = useS3Upload();

    const [loading, setLoading] = useState(false);
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
    const [isReauthDialogOpen, setIsReauthDialogOpen] = useState(false);
    const [reauthPassword, setReauthPassword] = useState('');
    const [isDeleting, setIsDeleting] = useState(false);
    const [isDark, setIsDark] = useState(true);
    const [isEditOpen, setIsEditOpen] = useState(false);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'dark';
        setIsDark(theme === 'dark');
        if (theme === 'dark') document.documentElement.classList.add('dark');
        else document.documentElement.classList.remove('dark');
    }, []);

    const toggleTheme = () => {
        const next = !isDark;
        setIsDark(next);
        localStorage.setItem('theme', next ? 'dark' : 'light');
        if (next) document.documentElement.classList.add('dark');
        else document.documentElement.classList.remove('dark');
    };

    const vendorRef = useMemoFirebase(() => {
        if (!firestore || !user) return null;
        return doc(firestore, `vendors/${user.uid}`);
    }, [firestore, user]);

    const { data: vendorProfile, isLoading: isProfileLoading } = useDoc<VendorProfile>(vendorRef);

    const form = useForm<z.infer<typeof profileSchema>>({
        resolver: zodResolver(profileSchema),
        values: {
            name: vendorProfile?.name || '',
            description: vendorProfile?.description || '',
            phoneNumber: vendorProfile?.phoneNumber || '',
            email: vendorProfile?.email || user?.email || '',
            address: vendorProfile?.address || '',
            isOpen: vendorProfile?.isOpen ?? true,
            slogan: vendorProfile?.slogan || '',
        },
    });

    const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !vendorRef || !user) return;
        const result = await uploadFile(file, 'vendors', { docType: 'profile_photo', role: 'vendor' });
        if (result) {
            await updateDoc(vendorRef, { photoUrl: result.publicUrl, updatedAt: serverTimestamp() });
            const userRef = doc(firestore!, 'users', user.uid);
            await updateDoc(userRef, { photoURL: result.publicUrl });
            await (supabase as any).from('profiles').update({
                photo_url: result.publicUrl,
                avatar_url: result.publicUrl,
                ...(result.objectKey ? { avatar_object_key: result.objectKey } : {}),
            }).eq('id', user.uid);
            toast({ title: 'Hero Image Synchronized', description: 'Business visual manifest updated.' });
        }
    };

    const handleLogout = () => { if (auth) performLogout(auth, '/vendor/login'); };

    const onSubmit = async (data: z.infer<typeof profileSchema>) => {
        if (!vendorRef) return;
        setLoading(true);
        try {
            setDocumentNonBlocking(vendorRef, {
                name: data.name,
                description: data.description,
                phoneNumber: data.phoneNumber,
                address: data.address,
                isOpen: data.isOpen,
                slogan: data.slogan,
                updatedAt: new Date(),
            }, { merge: true });
            toast({ title: 'Intelligence Updated', description: 'Business profile synchronized.' });
            setIsEditOpen(false);
        } catch (error) {
            toast({ title: 'Error', description: (error as Error).message, variant: 'destructive' });
        } finally {
            setLoading(false);
        }
    };

    const handleDeleteAccount = async () => {
        setIsDeleting(true);
        try {
            await reauthenticate(reauthPassword);
            if (vendorRef) await deleteDoc(vendorRef);
            await fetch('/api/account/delete', { method: 'POST', credentials: 'include' }).catch(() => {});
            toast({ title: 'Identity Scrubbed', description: 'All business records erased.' });
            router.push('/');
        } catch (error) {
            toast({ title: 'Error', description: (error as Error).message, variant: 'destructive' });
        } finally {
            setIsDeleting(false);
            setReauthPassword('');
        }
    };

    if (isUserLoading || isProfileLoading) return <LoadingSpinner />;
    if (!vendorProfile) return (
        <div className="flex min-h-screen items-center justify-center font-display bg-background text-foreground">
            <p className="text-[10px] font-black uppercase tracking-[0.4em] opacity-20">Vendor Node Offline</p>
        </div>
    );

    const isUrlValid = (url?: string) => !!url && url.startsWith('http') && !url.includes('https://.s3');
    const photoUrl = (isUrlValid(vendorProfile.photoUrl) ? vendorProfile.photoUrl : undefined) || 'https://picsum.photos/seed/restaurant/400/400';

    return (
        <div className="min-h-screen font-display selection:bg-[#f20d0d] selection:text-white transition-colors duration-700 bg-background text-foreground">

            {/* Sticky Header */}
            <header className={cn(
                "sticky top-0 z-50 px-6 py-4 flex items-center justify-between border-b backdrop-blur-xl",
                isDark ? "bg-[#070707]/80 border-white/[0.07]" : "bg-[#f2f2f2]/80 border-slate-200"
            )}>
                <div className="flex items-center gap-4">
                    <button
                        onClick={() => router.back()}
                        className={cn("size-11 rounded-2xl flex items-center justify-center transition-all active:scale-90", isDark ? "bg-white/[0.06] hover:bg-white/10" : "bg-slate-200 hover:bg-slate-300")}
                    >
                        <ArrowLeft size={20} />
                    </button>
                    <div>
                        <span className="text-[10px] font-black text-[#f20d0d] uppercase tracking-[0.3em]">Vendor Hub</span>
                        <h1 className="text-xl font-black uppercase tracking-tighter leading-none">Business Identity</h1>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <button
                        onClick={toggleTheme}
                        className={cn("size-11 rounded-2xl flex items-center justify-center transition-all active:scale-90", isDark ? "bg-white/[0.06] hover:bg-white/10" : "bg-slate-200 hover:bg-slate-300")}
                    >
                        {isDark ? <Sun size={18} className="text-amber-400" /> : <Moon size={18} className="text-[#f20d0d]" />}
                    </button>
                    <button
                        onClick={() => setIsEditOpen(true)}
                        className="size-11 rounded-2xl flex items-center justify-center bg-[#f20d0d] text-white shadow-xl shadow-[#f20d0d]/30 active:scale-90 transition-all"
                    >
                        <Edit size={18} />
                    </button>
                </div>
            </header>

            <main className="max-w-7xl mx-auto p-6 md:p-10 lg:p-12 pb-40">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">

                    {/* Left Sidebar — Identity Card */}
                    <aside className="lg:col-span-4 space-y-8 animate-in fade-in slide-in-from-left-4 duration-1000">

                        {/* Profile Card */}
                        <div className={cn(
                            "rounded-[3rem] overflow-hidden relative shadow-2xl",
                            isDark ? "bg-[#0f0f0f] border border-white/[0.07]" : "bg-white border border-slate-200"
                        )}>
                            <div className="h-1.5 w-full bg-[#f20d0d]" />

                            {/* Hero Photo */}
                            <div className="relative h-48 overflow-hidden">
                                <Image src={photoUrl} alt={vendorProfile.name} fill className="object-cover opacity-70" sizes="500px" unoptimized={photoUrl.startsWith('blob:') || photoUrl.startsWith('data:')} />
                                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                                <input type="file" className="sr-only" id="photo-upload" onChange={handlePhotoUpload} accept="image/*" disabled={isUploading} />
                                <Label htmlFor="photo-upload" className="absolute bottom-4 right-4 bg-[#f20d0d] text-white rounded-xl size-10 shadow-xl flex items-center justify-center z-20 hover:scale-110 transition-transform active:scale-95 cursor-pointer">
                                    {isUploading ? <Loader2 className="animate-spin size-4" /> : <Camera className="size-4" />}
                                </Label>
                                {/* Floating name over photo */}
                                <div className="absolute bottom-4 left-5">
                                    <h2 className="text-2xl font-black tracking-tighter text-white uppercase leading-none drop-shadow-lg">{vendorProfile.name}</h2>
                                </div>
                            </div>

                            <div className="p-8 flex flex-col gap-6">
                                {/* Status badges */}
                                <div className="flex flex-wrap items-center gap-2">
                                    {vendorProfile.isVerified ? (
                                        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#f20d0d]/10 border border-[#f20d0d]/20">
                                            <ShieldCheck className="size-3 text-[#f20d0d]" />
                                            <span className="text-[#f20d0d] font-black text-[9px] uppercase tracking-widest">Verified Partner</span>
                                        </div>
                                    ) : (
                                        <Badge variant="secondary" className="text-[9px] font-black uppercase">Standard Tier</Badge>
                                    )}
                                    <div className={cn(
                                        "flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[9px] font-black uppercase tracking-widest transition-all",
                                        vendorProfile.isOpen
                                            ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-500"
                                            : isDark ? "bg-white/5 border-white/10 text-white/40" : "bg-slate-100 border-slate-300 text-slate-400"
                                    )}>
                                        <div className={cn("size-1.5 rounded-full", vendorProfile.isOpen ? "bg-emerald-500 animate-pulse" : "bg-current opacity-40")} />
                                        {vendorProfile.isOpen ? 'Kitchen Live' : 'Closed'}
                                    </div>
                                </div>

                                {/* Slogan */}
                                {vendorProfile.slogan && (
                                    <p className={cn("text-xs font-medium italic leading-relaxed", isDark ? "text-white/50" : "text-slate-500")}>
                                        "{vendorProfile.slogan}"
                                    </p>
                                )}

                                {/* Stats */}
                                <div className="grid grid-cols-2 gap-3">
                                    {[
                                        { label: 'Balance', value: `₣${(vendorProfile.walletBalance || 0).toLocaleString()}`, icon: Wallet },
                                        { label: 'Cuisine', value: (vendorProfile.cuisine?.[0] || 'Various').slice(0, 10), icon: Utensils },
                                    ].map(({ label, value, icon: Icon }) => (
                                        <div key={label} className={cn("p-4 rounded-2xl flex flex-col gap-2", isDark ? "bg-white/[0.04] border border-white/[0.06]" : "bg-slate-50 border border-slate-200")}>
                                            <Icon size={14} className="text-[#f20d0d]" />
                                            <p className="text-base font-black tracking-tighter leading-none">{value}</p>
                                            <p className={cn("text-[8px] font-black uppercase tracking-widest", isDark ? "text-white/30" : "text-slate-400")}>{label}</p>
                                        </div>
                                    ))}
                                </div>

                                <div className={cn("h-px w-full", isDark ? "bg-white/[0.06]" : "bg-slate-200")} />

                                {/* Contact info */}
                                {[
                                    { icon: Phone, label: 'Direct Proxy', value: vendorProfile.phoneNumber },
                                    { icon: Mail, label: 'Digital Terminal', value: vendorProfile.email },
                                    { icon: MapPin, label: 'Operational Node', value: vendorProfile.address },
                                ].map(({ icon: Icon, label, value }) => (
                                    <div key={label} className={cn("flex items-center gap-3 px-4 py-3 rounded-xl", isDark ? "bg-white/[0.03]" : "bg-slate-50")}>
                                        <Icon size={14} className="text-[#f20d0d] shrink-0" />
                                        <div className="min-w-0">
                                            <p className={cn("text-[8px] font-black uppercase tracking-widest", isDark ? "text-white/30" : "text-slate-400")}>{label}</p>
                                            <p className="text-xs font-bold truncate">{value}</p>
                                        </div>
                                    </div>
                                ))}

                                {/* CTA buttons */}
                                <div className="flex flex-col gap-3 pt-2">
                                    <Link href="/vendor/wallet" className="h-14 rounded-2xl bg-[#f20d0d] hover:bg-red-600 text-white font-black uppercase tracking-widest text-[10px] shadow-xl shadow-[#f20d0d]/20 flex items-center justify-center gap-2 transition-all active:scale-95">
                                        <Wallet size={16} /> Earnings Ledger
                                    </Link>
                                    <PWAInstallButton
                                        label="Install EataLyft"
                                        fullWidth
                                        variant="outline"
                                        size="default"
                                        className={cn("w-full h-12 rounded-2xl font-black uppercase tracking-widest text-[10px] border-[#f20d0d]/20 bg-[#f20d0d]/5 text-[#f20d0d] hover:bg-[#f20d0d] hover:text-white transition-all")}
                                    />
                                    <button onClick={handleLogout} className={cn("h-12 rounded-2xl font-black uppercase tracking-widest text-[10px] flex items-center justify-center gap-2 transition-all active:scale-95", isDark ? "text-white/30 hover:text-white hover:bg-white/5" : "text-slate-400 hover:text-slate-700 hover:bg-slate-100")}>
                                        <LogOut size={14} /> Terminate Session
                                    </button>
                                </div>
                            </div>
                        </div>

                        <PWAInstallCard />
                    </aside>

                    {/* Right Content */}
                    <div className="lg:col-span-8 space-y-10 animate-in fade-in slide-in-from-right-4 duration-1000">

                        {/* Quick links */}
                        <section className="space-y-4">
                            <p className={cn("text-[10px] font-black uppercase tracking-[0.4em] ml-1", isDark ? "text-white/30" : "text-slate-400")}>Asset Control</p>
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                {[
                                    { href: '/vendor/orders', icon: Activity, label: 'Active Orders', sub: 'Real-time Pulse' },
                                    { href: '/vendor/menu', icon: Utensils, label: 'Menu Assets', sub: 'Item Architecture' },
                                    { href: '/vendor/wallet', icon: Wallet, label: 'Settlement', sub: `₣${(vendorProfile.walletBalance || 0).toLocaleString()}` },
                                    { href: '/vendor/reviews', icon: Star, label: 'Trust Score', sub: 'Community Audit' },
                                ].map(({ href, icon: Icon, label, sub }) => (
                                    <Link key={href} href={href} className={cn(
                                        "group flex flex-col gap-4 p-5 rounded-[1.5rem] border transition-all active:scale-[0.98] hover:border-[#f20d0d]/30",
                                        isDark ? "bg-[#0f0f0f] border-white/[0.07] hover:bg-[#f20d0d]/5" : "bg-white border-slate-200 hover:bg-[#f20d0d]/5"
                                    )}>
                                        <div className="size-10 rounded-xl bg-[#f20d0d]/10 flex items-center justify-center text-[#f20d0d] group-hover:bg-[#f20d0d] group-hover:text-white transition-all duration-500 shadow-sm">
                                            <Icon className="size-5" />
                                        </div>
                                        <div>
                                            <p className="font-black text-xs uppercase tracking-tighter">{label}</p>
                                            <p className={cn("text-[9px] font-bold uppercase tracking-widest mt-1", isDark ? "text-white/30" : "text-slate-400")}>{sub}</p>
                                        </div>
                                    </Link>
                                ))}
                            </div>
                        </section>

                        {/* Profile Intelligence */}
                        <section className="space-y-4">
                            <div className="flex items-center justify-between px-1">
                                <p className="text-[10px] font-black text-[#f20d0d] uppercase tracking-[0.4em]">Profile Intelligence</p>
                                <button onClick={() => setIsEditOpen(true)} className="text-[9px] font-black text-[#f20d0d] uppercase tracking-widest hover:underline flex items-center gap-1">
                                    <Edit size={10} /> Edit Node
                                </button>
                            </div>
                            <div className={cn("rounded-[2.5rem] border p-8 space-y-6", isDark ? "bg-[#0f0f0f] border-white/[0.07]" : "bg-white border-slate-200")}>
                                {/* Name & description */}
                                <div className="space-y-3">
                                    <div>
                                        <p className={cn("text-[8px] font-black uppercase tracking-widest mb-1", isDark ? "text-white/30" : "text-slate-400")}>Business Name</p>
                                        <p className="text-xl font-black uppercase tracking-tighter">{vendorProfile.name}</p>
                                    </div>
                                    {vendorProfile.description && (
                                        <div>
                                            <p className={cn("text-[8px] font-black uppercase tracking-widest mb-1", isDark ? "text-white/30" : "text-slate-400")}>Description</p>
                                            <p className={cn("text-sm font-medium leading-relaxed", isDark ? "text-white/60" : "text-slate-600")}>{vendorProfile.description}</p>
                                        </div>
                                    )}
                                </div>

                                <div className={cn("h-px", isDark ? "bg-white/[0.06]" : "bg-slate-200")} />

                                {/* Kitchen Visibility */}
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-4">
                                        <div className={cn("size-11 rounded-2xl flex items-center justify-center", isDark ? "bg-white/[0.04]" : "bg-slate-50")}>
                                            <Power size={18} className="text-[#f20d0d]" />
                                        </div>
                                        <div>
                                            <p className="text-sm font-black uppercase tracking-tighter">Kitchen Visibility</p>
                                            <p className={cn("text-[9px] font-bold uppercase tracking-widest mt-0.5", isDark ? "text-white/30" : "text-slate-400")}>Broadcast to ecosystem</p>
                                        </div>
                                    </div>
                                    <Controller name="isOpen" control={form.control} render={({ field }) => (
                                        <Switch checked={field.value} onCheckedChange={(v) => {
                                            field.onChange(v);
                                            if (vendorRef) updateDoc(vendorRef, { isOpen: v, updatedAt: serverTimestamp() });
                                        }} />
                                    )} />
                                </div>

                                {/* Cuisine tags */}
                                {vendorProfile.cuisine?.length > 0 && (
                                    <div>
                                        <p className={cn("text-[8px] font-black uppercase tracking-widest mb-3", isDark ? "text-white/30" : "text-slate-400")}>Cuisine Nodes</p>
                                        <div className="flex flex-wrap gap-2">
                                            {vendorProfile.cuisine.map(c => (
                                                <span key={c} className={cn("px-3 py-1 rounded-xl text-[9px] font-black uppercase tracking-widest", isDark ? "bg-white/[0.06] text-white/60" : "bg-slate-100 text-slate-600")}>
                                                    {c}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </section>

                        {/* Security & Account */}
                        <section className="space-y-4">
                            <p className="text-[10px] font-black text-[#f20d0d] uppercase tracking-[0.4em] ml-1">Security Protocol</p>
                            <div className={cn("rounded-[2.5rem] border p-8 flex flex-col md:flex-row items-center gap-8", isDark ? "bg-[#0f0f0f] border-white/[0.07]" : "bg-white border-slate-200")}>
                                <div className={cn("size-16 rounded-2xl flex items-center justify-center shrink-0", isDark ? "bg-white/[0.04]" : "bg-slate-50")}>
                                    <ShieldCheck size={28} className="text-[#f20d0d]" />
                                </div>
                                <div className="flex-1 space-y-1 text-center md:text-left">
                                    <h4 className="text-sm font-black uppercase tracking-widest">Protocol Guard Active</h4>
                                    <p className={cn("text-[9px] font-medium leading-relaxed uppercase tracking-widest", isDark ? "text-white/30" : "text-slate-400")}>
                                        Identity and financial records protected. Node AM-04 synchronized with EataGrid v2.0.
                                    </p>
                                </div>
                                <div className="flex flex-col gap-3 w-full md:w-auto">
                                    <button
                                        onClick={() => setIsDeleteDialogOpen(true)}
                                        className="h-12 px-6 rounded-2xl border border-red-500/20 bg-red-500/5 text-red-500 font-black uppercase tracking-widest text-[10px] hover:bg-red-500 hover:text-white transition-all flex items-center gap-2 justify-center"
                                    >
                                        <X size={14} /> Nuclear Wipe
                                    </button>
                                </div>
                            </div>
                        </section>

                    </div>
                </div>
            </main>

            {/* Edit Profile Modal */}
            {isEditOpen && (
                <div className="fixed inset-0 z-[100] flex items-end md:items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-500">
                    <div className={cn(
                        "w-full max-w-lg rounded-[3rem] overflow-hidden shadow-2xl animate-in slide-in-from-bottom-10 duration-700",
                        isDark ? "bg-[#0f0f0f] border border-white/[0.07]" : "bg-white border border-slate-200"
                    )}>
                        <div className="h-1 bg-[#f20d0d]" />
                        <div className="p-8 space-y-8">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="size-10 rounded-xl bg-[#f20d0d]/10 flex items-center justify-center"><Edit size={18} className="text-[#f20d0d]" /></div>
                                    <h3 className="text-xl font-black uppercase tracking-tighter">Manifest Update</h3>
                                </div>
                                <button onClick={() => setIsEditOpen(false)} className={cn("size-10 rounded-xl flex items-center justify-center transition-all", isDark ? "bg-white/[0.06] hover:bg-white/10" : "bg-slate-100 hover:bg-slate-200")}>
                                    <X size={18} />
                                </button>
                            </div>

                            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 max-h-[65vh] overflow-y-auto no-scrollbar">
                                <div className="space-y-2">
                                    <Label className={cn("text-[9px] font-black uppercase tracking-widest ml-1", isDark ? "text-white/40" : "text-slate-400")}>Business Name</Label>
                                    <Input
                                        className={cn("h-12 rounded-xl font-bold border-none", isDark ? "bg-white/[0.06] text-white placeholder:text-white/20" : "bg-slate-100 text-slate-900")}
                                        {...form.register('name')}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label className={cn("text-[9px] font-black uppercase tracking-widest ml-1", isDark ? "text-white/40" : "text-slate-400")}>Business Slogan</Label>
                                    <Input
                                        className={cn("h-12 rounded-xl font-bold border-none", isDark ? "bg-white/[0.06] text-white placeholder:text-white/20" : "bg-slate-100 text-slate-900")}
                                        {...form.register('slogan')}
                                        placeholder="Taste the future..."
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label className={cn("text-[9px] font-black uppercase tracking-widest ml-1", isDark ? "text-white/40" : "text-slate-400")}>Description</Label>
                                    <Textarea
                                        className={cn("rounded-xl font-medium border-none resize-none", isDark ? "bg-white/[0.06] text-white placeholder:text-white/20" : "bg-slate-100 text-slate-900")}
                                        rows={3}
                                        {...form.register('description')}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label className={cn("text-[9px] font-black uppercase tracking-widest ml-1", isDark ? "text-white/40" : "text-slate-400")}>Contact Terminal</Label>
                                    <div className="relative">
                                        <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-[#f20d0d] opacity-60" />
                                        <Input className={cn("h-12 rounded-xl font-bold border-none pl-10", isDark ? "bg-white/[0.06] text-white" : "bg-slate-100 text-slate-900")} {...form.register('phoneNumber')} />
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <Label className={cn("text-[9px] font-black uppercase tracking-widest ml-1", isDark ? "text-white/40" : "text-slate-400")}>Operational Node (Address)</Label>
                                    <div className="relative">
                                        <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-[#f20d0d] opacity-60" />
                                        <Input className={cn("h-12 rounded-xl font-bold border-none pl-10", isDark ? "bg-white/[0.06] text-white" : "bg-slate-100 text-slate-900")} {...form.register('address')} />
                                    </div>
                                </div>
                                <div className="flex items-center justify-between pt-2">
                                    <div>
                                        <p className="text-xs font-black uppercase tracking-tighter">Kitchen Visibility</p>
                                        <p className={cn("text-[9px] font-bold uppercase tracking-widest mt-0.5", isDark ? "text-white/30" : "text-slate-400")}>Broadcast to ecosystem</p>
                                    </div>
                                    <Controller name="isOpen" control={form.control} render={({ field }) => (
                                        <Switch checked={field.value} onCheckedChange={field.onChange} />
                                    )} />
                                </div>
                                <Button type="submit" disabled={loading} className="w-full h-14 rounded-2xl bg-[#f20d0d] hover:bg-red-600 text-white font-black uppercase tracking-widest text-[10px] shadow-xl shadow-[#f20d0d]/20">
                                    {loading ? <Loader2 className="animate-spin mr-2 size-4" /> : <Save size={16} className="mr-2" />}
                                    Synchronize Manifest
                                </Button>
                            </form>
                        </div>
                    </div>
                </div>
            )}

            {/* Delete Confirmation */}
            <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                <AlertDialogContent className={cn("rounded-[2.5rem] border-none shadow-2xl p-8", isDark ? "bg-[#0f0f0f] text-white" : "bg-white text-slate-900")}>
                    <AlertDialogHeader className="mb-4">
                        <AlertDialogTitle className="text-2xl font-black uppercase tracking-tighter text-red-500 text-center flex items-center justify-center gap-3">
                            <AlertTriangle className="size-6" /> Nuclear Deletion
                        </AlertDialogTitle>
                        <AlertDialogDescription className={cn("text-center font-medium leading-relaxed mt-2", isDark ? "text-white/60" : "text-slate-600")}>
                            This will permanently erase <strong>{vendorProfile.name}</strong> from the Eatalyft core. All menu assets, order logs, and wallet history will be scrubbed.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="flex-col gap-2">
                        <Button className="w-full h-14 rounded-2xl bg-red-500 hover:bg-red-700 text-white font-black uppercase tracking-widest text-xs shadow-xl" onClick={() => { setIsDeleteDialogOpen(false); setIsReauthDialogOpen(true); }}>
                            Proceed to Authorization
                        </Button>
                        <AlertDialogCancel className={cn("w-full h-14 rounded-2xl font-bold uppercase tracking-widest text-xs border-none", isDark ? "bg-white/[0.06] text-white hover:bg-white/10" : "bg-slate-100 text-slate-700 hover:bg-slate-200")}>
                            Abort Operation
                        </AlertDialogCancel>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Re-auth Dialog */}
            <Dialog open={isReauthDialogOpen} onOpenChange={(open) => setIsReauthDialogOpen(open)}>
                <DialogContent className={cn("max-w-md rounded-[2.5rem] p-8 border-none shadow-2xl", isDark ? "bg-[#0f0f0f] text-white" : "bg-white text-slate-900")}>
                    <DialogHeader className="mb-6">
                        <DialogTitle className="text-xl font-black uppercase tracking-tighter">Authorization Required</DialogTitle>
                        <DialogDescription className={cn("text-xs font-bold uppercase tracking-widest mt-1", isDark ? "text-white/40" : "text-slate-500")}>Enter master key to confirm terminal deletion.</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-6">
                        <div className="space-y-2">
                            <Label className={cn("text-[10px] font-black uppercase tracking-widest ml-1", isDark ? "text-white/40" : "text-slate-400")}>Master Key</Label>
                            <Input
                                type="password"
                                placeholder="••••••••"
                                className={cn("h-14 rounded-2xl font-bold text-center text-xl tracking-[0.5em] border-none", isDark ? "bg-white/[0.06] text-white" : "bg-slate-100 text-slate-900")}
                                value={reauthPassword}
                                onChange={(e) => setReauthPassword(e.target.value)}
                            />
                        </div>
                        <Button
                            className="w-full h-14 rounded-2xl bg-red-500 hover:bg-red-700 text-white font-black uppercase tracking-widest text-xs"
                            onClick={handleDeleteAccount}
                            disabled={!reauthPassword || isDeleting}
                        >
                            {isDeleting ? 'Erasing Core...' : 'Execute Wipe'}
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
