'use client';

/**
 * @fileOverview Redefined FixHub Professional Terminal.
 * Featuring the EataSync S3 media protocol for high-fidelity profile management.
 */

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { useUser, useDoc, useCollection, useFirestore, useMemoFirebase, useAuth } from '@/firebase';
import { doc, serverTimestamp, updateDoc, collection, query, where, limit, orderBy, arrayUnion, arrayRemove } from 'firebase/firestore';
import { supabase } from '@/lib/supabase/client';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { 
    ArrowLeft, 
    Edit, 
    Star, 
    ShieldCheck, 
    Award, 
    CheckCircle2, 
    ChevronRight, 
    Activity as ActivityIcon,
    LogOut,
    Briefcase,
    Shield,
    Loader2,
    Camera,
    UploadCloud,
    FileText,
    Key,
    Phone,
    Mail,
    Wrench,
    X,
    Settings,
    Quote,
    Trash2,
    Sun,
    Moon,
    MapPin,
    MessageSquare
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { useS3Upload } from '@/hooks/use-s3-upload';
import { VerifiedBadge } from '@/components/ui/verified-badge';
import HandymanNav from '@/components/handyman/handyman-nav';
import Image from 'next/image';
import { PWAInstallButton } from '@/components/pwa-install-button';
import PWAInstallCard from '@/components/PWAInstallCard';

type HandymanProfile = {
    id: string;
    firstName: string;
    lastName: string;
    specialty: string;
    rating: number;
    jobsCompleted: number;
    ratePerHour: number;
    profileImageUrl?: string;
    portfolioImages?: string[];
    isVerified: boolean;
    isOnline: boolean;
    bio?: string;
    address?: string;
    experience?: number;
    availability?: string;
    phone?: string;
    skills?: string[];
};

type Review = {
    id: string;
    userName: string;
    rating: number;
    comment: string;
    userAvatar?: string;
    createdAt?: any;
};

const StatNode = ({ label, value, color, icon: Icon }: { label: string, value: string, color?: string, icon?: any }) => (
    <div className="flex flex-col items-center justify-center p-4 rounded-3xl bg-secondary/30 border border-border/50 shadow-inner group hover:border-primary/30 transition-all overflow-hidden relative">
        {Icon && <Icon size={14} className={cn("mb-2 opacity-40", color)} />}
        <p className={cn("text-lg font-black tracking-tighter leading-none relative z-10", color || "text-foreground")}>{value}</p>
        <p className="text-[8px] font-black uppercase tracking-widest text-muted-foreground mt-1.5 opacity-60 relative z-10">{label}</p>
        <div className="absolute -right-4 -bottom-4 size-12 bg-primary/5 rounded-full blur-xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
    </div>
);

export default function HandymanProfilePage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const router = useRouter();
    const auth = useAuth();
    const { toast } = useToast();
    const { uploadFile, isUploading: isFileLoading } = useS3Upload();

    const [isEditing, setIsEditDialogOpen] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [isDark, setIsDark] = useState(true);

    const proRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'handymen', user.uid);
    }, [user, firestore]);

    const { data: pro, isLoading: isProLoading } = useDoc<HandymanProfile>(proRef);

    const reviewsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(
            collection(firestore, 'reviews'),
            where('targetId', '==', user.uid),
            orderBy('createdAt', 'desc'),
            limit(5)
        );
    }, [user, firestore]);

    const { data: reviews, isLoading: isReviewsLoading } = useCollection<Review>(reviewsQuery);

    const [formData, setFormData] = useState({
        firstName: '',
        lastName: '',
        specialty: '',
        ratePerHour: 0,
        bio: '',
        address: '',
        experience: 0,
        availability: '',
        phone: '',
        skills: ''
    });

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'dark';
        setIsDark(theme === 'dark');
        if (pro) {
            setFormData({
                firstName: pro.firstName || '',
                lastName: pro.lastName || '',
                specialty: pro.specialty || 'repair',
                ratePerHour: pro.ratePerHour || 0,
                bio: pro.bio || '',
                address: pro.address || '',
                experience: pro.experience || 0,
                availability: pro.availability || '',
                phone: pro.phone || '',
                skills: (pro.skills || []).join(', ')
            });
        }
    }, [pro]);

    const toggleTheme = () => {
        const newTheme = !isDark;
        setIsDark(newTheme);
        localStorage.setItem('theme', newTheme ? 'dark' : 'light');
        if (newTheme) document.documentElement.classList.add('dark');
        else document.documentElement.classList.remove('dark');
    };

    const handleSaveProfile = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!proRef) return;
        setIsSaving(true);
        try {
            const { skills, ...rest } = formData;
            await updateDoc(proRef, {
                ...rest,
                skills: skills.split(',').map(s => s.trim()).filter(Boolean),
                updatedAt: serverTimestamp()
            });
            toast({ title: "Intelligence Synchronized", description: "Your profile node has been updated." });
            setIsEditDialogOpen(false);
        } catch (error) {
toast({ title: "Error", description: (error as Error).message, variant: "destructive" });
        } finally {
            setIsSaving(false);
        }
    };

    const handleAvatarSync = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !proRef) return;

        const result = await uploadFile(file, 'handyman', { docType: 'profile_photo', role: 'handyman' });
        if (result) {
            await updateDoc(proRef, {
                profileImageUrl: result.publicUrl,
                updatedAt: serverTimestamp()
            });
            const userRef = doc(firestore!, 'users', user!.uid);
            await updateDoc(userRef, { photoURL: result.publicUrl });
            
            toast({ title: "Avatar Synchronized" });
        }
    };

    const handlePortfolioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !proRef) return;

        const result = await uploadFile(file, 'handyman', { docType: 'skill_cert', role: 'handyman' });
        if (result) {
            await updateDoc(proRef, {
                portfolioImages: arrayUnion(result.publicUrl),
                updatedAt: serverTimestamp()
            });
            toast({ title: "Portfolio Updated", description: "Service visuals synchronized." });
        }
    };

    const handleRemovePortfolioImage = async (url: string) => {
        if (!proRef) return;
        try {
            await updateDoc(proRef, {
                portfolioImages: arrayRemove(url),
                updatedAt: serverTimestamp()
            });
            toast({ title: "Asset Purged" });
        } catch (e: any) {
            toast({ variant: 'destructive', title: "Error", description: e.message });
        }
    };

    const handleLogout = async () => {
        const { performLogout } = await import('@/lib/logout');
        await performLogout(null, '/handyman/login');
    };

    if (isUserLoading || isProLoading || isReviewsLoading) return <LoadingSpinner />;
    if (!pro) return <div className="p-20 text-center font-black uppercase opacity-20 text-foreground">Node Missing</div>;

    const displayReviews = reviews?.filter(r => r.id !== '_init') || [];

    return (
        <div className={cn(
            "min-h-screen font-display selection:bg-[#f20d0d] selection:text-white pb-40 transition-all duration-700",
            isDark ? "bg-[#070707] text-white" : "bg-[#f2f2f2] text-slate-900"
        )}>
            <header className={cn(
                "sticky top-0 z-50 backdrop-blur-xl border-b px-6 py-4 flex items-center justify-between",
                isDark ? "bg-[#070707]/90 border-white/[0.07]" : "bg-[#f2f2f2]/90 border-slate-200"
            )}>
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 active:scale-90 transition-all" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div className="flex flex-col">
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.3em]">Partner Hub</span>
                        <h1 className="text-xl font-black uppercase tracking-tighter leading-none">Identity Manager</h1>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 active:scale-90 transition-all" onClick={toggleTheme}>
                        {isDark ? <Sun className="size-5 text-amber-500" /> : <Moon className="size-5 text-primary" />}
                    </Button>
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-primary text-white shadow-xl shadow-primary/30 active:scale-90 transition-all" onClick={() => setIsEditDialogOpen(true)}>
                        <Edit size={20} />
                    </Button>
                </div>
            </header>

            <main className="max-w-7xl mx-auto p-6 md:p-10 lg:p-12">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
                    
                    <aside className="lg:col-span-4 space-y-8 animate-in fade-in slide-in-from-left-4 duration-1000">
                        <Card className={cn("border-none shadow-2xl overflow-hidden rounded-[3rem] relative group", isDark ? "bg-[#0f0f0f] border border-white/[0.07]" : "bg-white border border-slate-200")}>
                            <div className="absolute top-0 left-0 w-full h-1.5 bg-primary"></div>
                            <CardContent className="p-10 flex flex-col items-center text-center">
                                <div className="relative group/avatar cursor-pointer">
                                    <input type="file" className="sr-only" id="avatar-sync" onChange={handleAvatarSync} accept="image/*" disabled={isFileLoading} />
                                    <Label htmlFor="avatar-sync" className="cursor-pointer">
                                        <div className="absolute inset-0 bg-primary/20 rounded-full blur-3xl animate-pulse"></div>
                                        <Avatar className="size-40 border-4 border-background shadow-2xl relative z-10 rounded-[2.5rem]">
                                            <AvatarImage src={pro.profileImageUrl} className="object-cover" />
                                            <AvatarFallback className="font-black text-4xl bg-secondary text-primary uppercase">{pro.firstName[0]}</AvatarFallback>
                                        </Avatar>
                                        {pro.isVerified && <VerifiedBadge className="absolute -bottom-1 -right-1 z-20 border-4 border-background size-10" />}
                                        <div className="absolute bottom-1 right-1 bg-primary text-white rounded-xl size-10 shadow-xl border-4 border-background flex items-center justify-center z-30 hover:scale-110 transition-transform">
                                            {isFileLoading ? <Loader2 className="animate-spin size-4" /> : <Camera className="size-4" />}
                                        </div>
                                    </Label>
                                </div>
                                
                                <div className="mt-8 space-y-3">
                                    <h3 className="text-3xl font-black uppercase tracking-tighter text-foreground leading-none">{pro.firstName} {pro.lastName}</h3>
                                    <div className="flex flex-col items-center gap-2">
                                        <Badge className="bg-primary/10 text-primary border-primary/20 text-[10px] font-black uppercase tracking-widest px-3 py-1">
                                            Verified Pro Partner
                                        </Badge>
                                        <p className="text-muted-foreground text-[10px] font-black uppercase tracking-widest opacity-60 flex items-center justify-center gap-2 mt-1">
                                            <MapPin size={12} className="text-primary" /> {pro.address?.split(',')[0] || 'Cameroon'}
                                        </p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-3 w-full mt-10 gap-4">
                                    <StatNode label="Rating" value={pro.rating?.toFixed(1) || '5.0'} color="text-primary" icon={Star} />
                                    <StatNode label="Exp" value="8+ Yrs" color="text-foreground" icon={Award} />
                                    <StatNode label="Tasks" value={pro.jobsCompleted?.toString() || '0'} color="text-foreground" icon={CheckCircle2} />
                                </div>

                                <div className="w-full h-px bg-border/50 my-10"></div>

                                <div className="w-full flex flex-col gap-4">
                                    <Button className="w-full bg-primary hover:bg-red-600 text-white font-black h-16 rounded-[1.5rem] shadow-xl shadow-primary/20 uppercase tracking-widest text-xs gap-3" onClick={() => setIsEditDialogOpen(true)}>
                                        <Edit size={18} /> Edit Manifest
                                    </Button>
                                    <Button asChild variant="outline" className="w-full h-16 rounded-[1.5rem] border-primary/20 bg-primary/5 text-primary font-black uppercase tracking-widest text-[10px] hover:bg-primary hover:text-white transition-all gap-2">
                                        <Link href={`/handyman/${user?.uid}/portfolio`}>
                                            <Briefcase size={18} /> View Portfolio
                                        </Link>
                                    </Button>
                                    <PWAInstallButton
                                        label="Install EataLyft"
                                        fullWidth
                                        variant="outline"
                                        size="default"
                                        className="w-full h-16 rounded-[1.5rem] border-primary/20 bg-primary/5 text-primary font-black uppercase tracking-widest text-[10px] hover:bg-primary hover:text-white transition-all"
                                    />
                                    <Button variant="outline" className="w-full h-16 rounded-[1.5rem] border-destructive/20 bg-destructive/5 text-destructive font-black uppercase tracking-widest text-[10px] hover:bg-destructive hover:text-white" onClick={handleLogout}>
                                        <LogOut size={18} className="mr-2" /> Disconnect Session
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    </aside>

                    <div className="lg:col-span-8 space-y-12">
                        <section className="space-y-6">
                            <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary">Professional Narrative</h3>
                            <div className={cn("p-10 rounded-[3rem] shadow-inner relative overflow-hidden group hover:border-[#f20d0d]/30 transition-all duration-700", isDark ? "bg-[#0f0f0f] border border-white/[0.07]" : "bg-white border border-slate-200")}>
                                <Quote className="absolute left-6 top-6 size-10 text-primary opacity-5" />
                                <p className="leading-relaxed text-lg font-medium italic pl-6 relative z-10">
                                    "{pro.bio || 'Certified specialist dedicated to providing integrated technical solutions designed for the modern nomadic lifestyle.'}"
                                </p>
                            </div>
                        </section>

                        <section className="space-y-6">
                            <div className="flex justify-between items-end px-1">
                                <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary leading-none">Visual Manifests</h3>
                                <Label className={cn("text-[10px] font-black text-muted-foreground uppercase tracking-widest flex items-center gap-2 group cursor-pointer hover:text-primary transition-colors", isFileLoading && "animate-pulse")}>
                                    <input type="file" className="sr-only" id="portfolio-sync" onChange={handlePortfolioUpload} accept="image/*" disabled={isFileLoading} />
                                    {isFileLoading ? <Loader2 className="animate-spin size-3" /> : <UploadCloud size={14} />}
                                    Sync Project Media
                                </Label>
                            </div>
                            <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest ml-1 opacity-60">Max size: 5MB per visual node (JPEG, PNG, WEBP)</p>
                            
                            <div className="grid grid-cols-2 md:grid-cols-3 gap-6">
                                {pro.portfolioImages?.map((url, i) => (
                                    <div key={i} className="aspect-square rounded-[2.5rem] overflow-hidden relative border border-border/50 group shadow-lg">
                                        <Image src={url} alt="Mission Proof" fill className="object-cover opacity-80 group-hover:scale-110 transition-all [transition-duration:2000ms]" />
                                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                            <Button variant="destructive" size="icon" className="rounded-xl h-10 w-10 active:scale-90" onClick={() => handleRemovePortfolioImage(url)}>
                                                <Trash2 size={18} />
                                            </Button>
                                        </div>
                                    </div>
                                ))}
                                {(!pro.portfolioImages || pro.portfolioImages.length < 3) && [1, 2, 3].map(i => (
                                    <div key={`fb-${i}`} className="aspect-square rounded-[2.5rem] bg-secondary/30 border border-dashed border-border/50 flex items-center justify-center opacity-40">
                                        <Wrench className="size-8 text-muted-foreground" />
                                    </div>
                                ))}
                            </div>
                        </section>

                        <section className="space-y-8 pb-10">
                            <div className="flex items-center justify-between px-1">
                                <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary">Community Verdict</h3>
                                <button className="text-[9px] font-black text-muted-foreground uppercase tracking-widest hover:text-primary transition-colors">Audit All Logs</button>
                            </div>
                            <div className="flex gap-6 overflow-x-auto no-scrollbar pb-6 snap-x">
                                {displayReviews.length > 0 ? displayReviews.map(review => (
                                    <div key={review.id} className={cn(
                                        "min-w-[300px] p-8 rounded-[3rem] shadow-xl snap-center relative overflow-hidden group hover:border-[#f20d0d]/30 transition-all",
                                        isDark ? "bg-[#0f0f0f] border border-white/[0.07]" : "bg-white border border-slate-200"
                                    )}>
                                        <Quote className="absolute right-8 top-8 size-8 text-primary opacity-5 group-hover:opacity-10 transition-opacity" />
                                        <div className="flex items-center gap-4 mb-8 relative z-10">
                                            <Avatar className="size-12 border-2 border-primary/10 rounded-2xl shadow-md">
                                                <AvatarImage src={review.userAvatar} />
                                                <AvatarFallback className="font-black bg-secondary text-primary text-xs">{review.userName[0]}</AvatarFallback>
                                            </Avatar>
                                            <div>
                                                <p className="font-black text-sm uppercase tracking-tighter text-foreground">{review.userName}</p>
                                                <div className="flex gap-0.5 mt-1">
                                                    {Array.from({length: 5}).map((_, i) => (
                                                        <Star key={i} size={10} className={cn(i < review.rating ? "text-amber-500 fill-current" : "text-border")} />
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                        <p className="text-sm text-muted-foreground italic font-medium leading-relaxed">"{review.comment}"</p>
                                    </div>
                                )) : (
                                    <div className="w-full py-20 text-center opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[3rem] bg-secondary/10 flex flex-col items-center justify-center gap-4">
                                        <MessageSquare size={48} className="text-muted-foreground" />
                                        <span className="text-[10px] font-black uppercase tracking-[0.3em]">No testimonials in cluster</span>
                                    </div>
                                )}
                            </div>
                        </section>
                    </div>
                </div>
            </main>

            {isEditing && (
                <div className="fixed inset-0 z-[100] flex items-end md:items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-500">
                    <div className={cn("w-full max-w-lg rounded-[3rem] p-10 space-y-10 shadow-2xl animate-in slide-in-from-bottom-10 transition-all duration-700", isDark ? "bg-[#0f0f0f] text-white border border-white/[0.07]" : "bg-white text-slate-900 border border-slate-200")}>
                        <div className="flex justify-between items-center">
                            <div className="flex items-center gap-4">
                                <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary"><Settings size={20} /></div>
                                <h3 className="text-2xl font-black uppercase tracking-tighter">Manifest Update</h3>
                            </div>
                            <Button variant="ghost" size="icon" className="rounded-full h-10 w-10 bg-secondary/50 hover:bg-destructive hover:text-white" onClick={() => setIsEditDialogOpen(false)}>
                                <X size={24} />
                            </Button>
                        </div>

                        <form onSubmit={handleSaveProfile} className="space-y-6 max-h-[70vh] overflow-y-auto pr-2">
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">First Name</Label>
                                    <Input className="h-12 rounded-2xl bg-secondary/50 border-none font-bold px-5 shadow-inner" value={formData.firstName} onChange={e => setFormData({...formData, firstName: e.target.value})} />
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Last Name</Label>
                                    <Input className="h-12 rounded-2xl bg-secondary/50 border-none font-bold px-5 shadow-inner" value={formData.lastName} onChange={e => setFormData({...formData, lastName: e.target.value})} />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Specialty / Trade</Label>
                                <Input className="h-12 rounded-2xl bg-secondary/50 border-none font-bold px-5 shadow-inner" placeholder="e.g. Electrician, Plumber, Painter" value={formData.specialty} onChange={e => setFormData({...formData, specialty: e.target.value})} />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Hourly Rate (₣)</Label>
                                    <Input type="number" className="h-12 rounded-2xl bg-secondary/50 border-none font-bold px-5 shadow-inner" value={formData.ratePerHour} onChange={e => setFormData({...formData, ratePerHour: Number(e.target.value)})} />
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Experience (Years)</Label>
                                    <Input type="number" className="h-12 rounded-2xl bg-secondary/50 border-none font-bold px-5 shadow-inner" value={formData.experience} onChange={e => setFormData({...formData, experience: Number(e.target.value)})} />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Phone Number</Label>
                                <Input className="h-12 rounded-2xl bg-secondary/50 border-none font-bold px-5 shadow-inner" placeholder="+237 6XX XXX XXX" value={formData.phone} onChange={e => setFormData({...formData, phone: e.target.value})} />
                            </div>
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Location / Address</Label>
                                <Input className="h-12 rounded-2xl bg-secondary/50 border-none font-bold px-5 shadow-inner" placeholder="e.g. Akwa, Douala" value={formData.address} onChange={e => setFormData({...formData, address: e.target.value})} />
                            </div>
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Availability</Label>
                                <Input className="h-12 rounded-2xl bg-secondary/50 border-none font-bold px-5 shadow-inner" placeholder="e.g. Mon-Sat 7am-7pm" value={formData.availability} onChange={e => setFormData({...formData, availability: e.target.value})} />
                            </div>
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Skills / Services (comma-separated)</Label>
                                <Input className="h-12 rounded-2xl bg-secondary/50 border-none font-bold px-5 shadow-inner" placeholder="Wiring, Plumbing, Tiling, Painting" value={formData.skills} onChange={e => setFormData({...formData, skills: e.target.value})} />
                            </div>
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Professional Bio</Label>
                                <Textarea className="rounded-[2rem] bg-secondary/50 border-none font-medium text-sm leading-relaxed min-h-[100px] p-5 shadow-inner" value={formData.bio} onChange={e => setFormData({...formData, bio: e.target.value})} />
                            </div>
                            <Button type="submit" disabled={isSaving} className="w-full h-14 bg-primary hover:bg-red-600 text-white font-black rounded-3xl shadow-2xl transition-all active:scale-95">
                                {isSaving ? 'SYNCHRONIZING...' : 'COMMIT PROFILE UPDATE'}
                            </Button>
                        </form>
                    </div>
                </div>
            )}

            <div className="px-4 max-w-2xl mx-auto pb-24">
              <PWAInstallCard />
            </div>

            <HandymanNav />
        </div>
    );
}
