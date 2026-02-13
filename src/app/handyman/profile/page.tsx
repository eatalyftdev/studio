
'use client';

/**
 * @fileOverview Redefined FixHub Professional Terminal.
 * Featuring the EataSync S3 media protocol for high-fidelity portfolio management.
 */

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { useUser, useDoc, useFirestore, useMemoFirebase, useCollection, useAuth } from '@/firebase';
import { doc, serverTimestamp, updateDoc, collection, query, where, limit, orderBy, arrayUnion } from 'firebase/firestore';
import { signOut } from 'firebase/auth';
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
    MapPin,
    Activity,
    Save,
    X,
    Moon,
    Sun,
    Sparkles,
    UploadCloud,
    Quote,
    Wrench,
    Bolt,
    MessageSquare,
    Settings,
    LogOut,
    Briefcase,
    Activity as ActivityIcon,
    Hammer,
    Paintbrush,
    Scissors,
    User,
    Shield,
    Loader2,
    Camera
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import HandymanNav from '@/components/handyman/handyman-nav';
import Image from 'next/image';
import { formatDistanceToNow } from 'date-fns';
import { useS3Upload } from '@/hooks/use-s3-upload';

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
    <div className="flex flex-col items-center justify-center p-6 rounded-[2rem] bg-secondary/30 border border-border/50 shadow-inner group hover:border-primary/30 transition-all duration-500 overflow-hidden relative">
        {Icon && <Icon size={16} className={cn("mb-3 opacity-40", color)} />}
        <p className={cn("text-2xl font-black tracking-tighter leading-none relative z-10", color || "text-foreground")}>{value}</p>
        <p className="text-[9px] font-black uppercase tracking-[0.3em] text-muted-foreground mt-2 opacity-60 relative z-10">{label}</p>
        <div className="absolute -right-4 -bottom-4 size-16 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
    </div>
);

const RateItem = ({ label, icon: Icon, rate, per = 'HR', isDark }: { label: string, icon: any, rate: number, per?: string, isDark: boolean }) => (
    <div className={cn(
        "flex justify-between items-center p-6 rounded-[2.5rem] border transition-all duration-500 group hover:border-primary/30",
        isDark ? "bg-white/5 border-white/5" : "bg-card border-border shadow-sm"
    )}>
        <div className="flex items-center gap-5">
            <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all duration-500">
                <Icon size={24} />
            </div>
            <div className="flex flex-col">
                <span className="font-black text-sm uppercase tracking-tighter">{label}</span>
                <span className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest mt-0.5">Verified Rate</span>
            </div>
        </div>
        <div className="text-right">
            <p className="text-primary font-black text-2xl tracking-tighter leading-none">
                ₣ {rate.toLocaleString()}
            </p>
            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-1">PER {per}</p>
        </div>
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
        address: ''
    });

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'dark';
        setIsDark(theme === 'dark');
        if (pro) {
            setFormData({
                firstName: pro.firstName || '',
                lastName: pro.lastName || '',
                specialty: pro.specialty || '',
                ratePerHour: pro.ratePerHour || 0,
                bio: pro.bio || '',
                address: pro.address || ''
            });
        }
    }, [pro]);

    const toggleTheme = () => {
        const newTheme = !isDark;
        setIsDark(newTheme);
        const themeStr = newTheme ? 'dark' : 'light';
        localStorage.setItem('theme', themeStr);
        if (newTheme) document.documentElement.classList.add('dark');
        else document.documentElement.classList.remove('dark');
    };

    const handleSaveProfile = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!proRef) return;
        setIsSaving(true);
        try {
            await updateDoc(proRef, {
                ...formData,
                updatedAt: serverTimestamp()
            });
            toast({ title: "Intelligence Synchronized", description: "Your professional node has been updated." });
            setIsEditDialogOpen(false);
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Sync Failure", description: error.message });
        } finally {
            setIsSaving(false);
        }
    };

    const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !proRef) return;

        const result = await uploadFile(file, 'handyman');
        if (result) {
            await updateDoc(proRef, {
                profileImageUrl: result.publicUrl,
                updatedAt: serverTimestamp()
            });
            toast({ title: "Avatar Synchronized", description: "Your profile portrait has been updated." });
        }
    };

    const handlePortfolioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !proRef) return;

        const result = await uploadFile(file, 'handyman');
        if (result) {
            await updateDoc(proRef, {
                portfolioImages: arrayUnion(result.publicUrl),
                updatedAt: serverTimestamp()
            });
            toast({ title: "Portfolio Expanded", description: "Cinema manifest updated successfully." });
        }
    };

    const handleLogout = async () => {
        if (auth) {
            await signOut(auth);
            router.push('/');
        }
    };

    if (isUserLoading || isProLoading || isReviewsLoading) return <LoadingSpinner />;
    if (!pro) return <div className="p-20 text-center font-black uppercase opacity-20 text-foreground">Node Missing</div>;

    const displayReviews = reviews?.filter(r => r.id !== '_init') || [];

    return (
        <div className={cn(
            "min-h-screen font-display selection:bg-primary selection:text-white pb-40 transition-all duration-700",
            isDark ? "bg-[#120808] text-slate-100" : "bg-slate-50 text-slate-900"
        )}>
            {/* Header Hub */}
            <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between shadow-sm">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 active:scale-90 transition-all" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div className="flex flex-col">
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.3em]">Partner Core</span>
                        <h1 className="text-xl font-black uppercase tracking-tighter leading-none">Administrative Profile</h1>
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
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
                    
                    {/* Left Pane: Identity Context */}
                    <aside className="lg:col-span-4 space-y-8 animate-in fade-in slide-in-from-left-4 duration-1000">
                        <Card className="border-none shadow-2xl bg-card overflow-hidden rounded-[3rem] relative group">
                            <div className="absolute top-0 left-0 w-full h-1.5 bg-primary"></div>
                            <CardContent className="p-10 flex flex-col items-center text-center">
                                <div className="relative group/avatar cursor-pointer">
                                    <input type="file" className="sr-only" id="avatar-upload" onChange={handleAvatarUpload} accept="image/*" disabled={isFileLoading} />
                                    <Label htmlFor="avatar-upload" className="cursor-pointer">
                                        <div className="absolute inset-0 bg-primary/20 rounded-full blur-3xl group-hover/avatar:bg-primary/40 transition-all duration-700 animate-pulse"></div>
                                        <div className="size-40 rounded-full p-1.5 border-2 border-primary/20 border-dashed animate-[spin_25s_linear_infinite] absolute inset-0"></div>
                                        <Avatar className="size-40 border-4 border-background shadow-2xl relative z-10 rounded-[2.5rem]">
                                            <AvatarImage src={pro.profileImageUrl} className="object-cover" />
                                            <AvatarFallback className="font-black text-4xl bg-secondary text-primary uppercase">{pro.firstName[0]}</AvatarFallback>
                                        </Avatar>
                                        <div className="absolute bottom-1 right-1 bg-primary text-white rounded-xl size-10 shadow-xl border-4 border-background flex items-center justify-center z-20 hover:scale-110 transition-transform active:scale-95 group-hover/avatar:rotate-12">
                                            {isFileLoading ? <Loader2 className="animate-spin size-4" /> : <Camera className="size-4" />}
                                        </div>
                                    </Label>
                                </div>
                                
                                <div className="mt-8 space-y-3">
                                    <h3 className="text-3xl font-black uppercase tracking-tighter text-foreground leading-none">{pro.firstName} {pro.lastName}</h3>
                                    <div className="flex flex-col items-center gap-2">
                                        <Badge className="bg-primary/10 text-primary border-primary/20 text-[10px] font-black uppercase tracking-widest px-4 py-1.5 rounded-xl">
                                            Verified Pro Hub
                                        </Badge>
                                        <p className="text-muted-foreground text-[10px] font-black uppercase tracking-widest opacity-60 flex items-center justify-center gap-2 mt-1">
                                            <MapPin size={12} className="text-primary" /> {pro.address?.split(',')[0] || 'Cameroon'}
                                        </p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-3 w-full mt-12 gap-4">
                                    <StatNode label="Rating" value={pro.rating?.toFixed(1) || '5.0'} color="text-primary" icon={Star} />
                                    <StatNode label="Exp" value="12+" color="text-foreground" icon={Award} />
                                    <StatNode label="Tasks" value={pro.jobsCompleted?.toString() || '0'} color="text-foreground" icon={CheckCircle2} />
                                </div>

                                <div className="w-full h-px bg-border/50 my-12"></div>

                                <div className="w-full space-y-4">
                                    <Button className="w-full bg-primary hover:bg-red-600 text-white font-black h-16 rounded-[1.5rem] shadow-2xl shadow-primary/30 transition-all active:scale-[0.98] uppercase tracking-[0.2em] text-xs gap-3" onClick={() => setIsEditDialogOpen(true)}>
                                        <Edit size={18} /> Edit Professional Node
                                    </Button>
                                    <Button variant="outline" className="w-full h-16 rounded-[1.5rem] border-destructive/20 bg-destructive/5 text-destructive font-black uppercase tracking-[0.2em] text-[10px] hover:bg-destructive hover:text-white transition-all shadow-sm" onClick={handleLogout}>
                                        <LogOut size={18} className="mr-2" /> Disconnect Session
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>

                        <div className="p-10 rounded-[3rem] bg-secondary/30 border border-border/50 text-center space-y-6">
                            <div className="size-16 rounded-[1.5rem] bg-background mx-auto flex items-center justify-center border border-border shadow-inner">
                                <ShieldCheck className="size-10 text-primary" />
                            </div>
                            <div className="space-y-2">
                                <h4 className="text-lg font-black uppercase tracking-tighter">Horizon Security</h4>
                                <p className="text-[10px] text-muted-foreground font-medium px-4 leading-relaxed uppercase tracking-widest opacity-60">
                                    Identity and mission telemetry are protected by the platform's core encryption. Node AM-04 verified.
                                </p>
                            </div>
                        </div>
                    </aside>

                    {/* Right Pane: Operational Manifest */}
                    <div className="lg:col-span-8 space-y-12 animate-in fade-in slide-in-from-right-4 duration-1000">
                        
                        {/* Narrative Section */}
                        <section className="space-y-6">
                            <div className="flex items-center justify-between px-1">
                                <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary">Professional Narrative</h3>
                                <ActivityIcon size={14} className="text-primary animate-pulse" />
                            </div>
                            <div className={cn(
                                "p-10 rounded-[3rem] shadow-inner relative overflow-hidden group hover:border-primary/30 transition-all duration-700",
                                isDark ? "bg-white/5 border border-white/10" : "bg-white border border-slate-200"
                            )}>
                                <Quote className="absolute left-6 top-6 size-10 text-primary opacity-10 group-hover:opacity-20 transition-opacity" />
                                <p className={cn(
                                    "leading-relaxed text-lg md:text-xl font-medium italic pl-6 relative z-10",
                                    isDark ? "text-slate-300" : "text-slate-700"
                                )}>
                                    "{pro.bio || `Master Technician specializing in ${pro.specialty}. Providing high-fidelity technical solutions synchronized with the EataLyft professional manifest since 2022.`}"
                                </p>
                                <div className="flex flex-wrap gap-3 mt-10 pl-6 relative z-10">
                                    {['Precision Installation', 'Protocol Safety', 'Rapid Dispatch', 'verified-pro'].map(tag => (
                                        <Badge key={tag} variant="outline" className="px-4 py-1.5 bg-primary/5 border-primary/20 text-primary text-[9px] font-black uppercase tracking-widest h-7">
                                            {tag.replace('-', ' ')}
                                        </Badge>
                                    ))}
                                </div>
                                <div className="absolute -right-6 -bottom-6 size-32 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                            </div>
                        </section>

                        {/* Settlement Matrix */}
                        <section className="space-y-6">
                            <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary ml-1">Settlement Rates</h3>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <RateItem label="Standard Repair" icon={Wrench} rate={pro.ratePerHour} isDark={isDark} />
                                <RateItem label="Install Protocol" icon={Bolt} rate={Math.floor(pro.ratePerHour * 1.5)} isDark={isDark} />
                                <RateItem label="Emergency Dispatch" icon={Sparkles} rate={Math.floor(pro.ratePerHour * 2.5)} per="FIX" isDark={isDark} />
                                <RateItem label="Consultation Node" icon={Briefcase} rate={Math.floor(pro.ratePerHour * 0.5)} isDark={isDark} />
                            </div>
                        </section>

                        {/* Visual Asset Archive */}
                        <section className="space-y-6">
                            <div className="flex justify-between items-end px-1">
                                <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary leading-none">Visual Archives</h3>
                                <Link href="#" className="text-[10px] font-black text-muted-foreground uppercase tracking-widest flex items-center gap-2 group hover:text-primary transition-colors">
                                    Browse Full Manifest <ChevronRight size={14} className="group-hover:translate-x-1 transition-transform" />
                                </Link>
                            </div>
                            <div className="grid grid-cols-2 md:grid-cols-3 gap-6">
                                <Label className={cn(
                                    "aspect-square rounded-[2.5rem] border-2 border-dashed flex flex-col items-center justify-center gap-4 transition-all duration-700 group cursor-pointer",
                                    isDark ? "bg-white/5 border-white/10 hover:bg-primary/5 hover:border-primary/30" : "bg-slate-100 border-slate-300 hover:bg-primary/5 hover:border-primary/30"
                                )}>
                                    <input type="file" className="sr-only" onChange={handlePortfolioUpload} accept="image/*" disabled={isFileLoading} />
                                    <div className="size-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary group-hover:scale-110 group-hover:rotate-6 transition-all duration-700">
                                        {isFileLoading ? <Loader2 className="animate-spin" /> : <UploadCloud size={28} />}
                                    </div>
                                    <span className="text-[10px] font-black uppercase tracking-widest opacity-60">{isFileLoading ? 'Syncing...' : 'Sync Media'}</span>
                                </Label>
                                {pro.portfolioImages?.map((url, i) => (
                                    <div key={i} className="aspect-square rounded-[2.5rem] overflow-hidden relative border border-border/50 group shadow-lg">
                                        <Image 
                                            src={url} 
                                            alt="Work Manifest" 
                                            fill 
                                            className="object-cover opacity-80 transition-all duration-[2000ms] group-hover:scale-110" 
                                        />
                                        <div className="absolute inset-0 bg-primary/10 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                                        <div className="absolute bottom-4 left-4 right-4 translate-y-4 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 transition-all duration-700">
                                            <Badge className="bg-background/90 backdrop-blur-md text-foreground border-none font-black text-[8px] uppercase px-2 h-5">Mission Node Verified</Badge>
                                        </div>
                                    </div>
                                ))}
                                {/* Fallback static images if portfolio is empty */}
                                {(!pro.portfolioImages || pro.portfolioImages.length < 2) && [1, 2].map(i => (
                                    <div key={`fb-${i}`} className="aspect-square rounded-[2.5rem] overflow-hidden relative border border-border/50 group shadow-lg opacity-40">
                                        <Image 
                                            src={`https://picsum.photos/seed/fixhub-fb-${i}/600/600`} 
                                            alt="Work Manifest" 
                                            fill 
                                            className="object-cover grayscale" 
                                        />
                                    </div>
                                ))}
                            </div>
                        </section>

                        {/* Testimonials Ledger */}
                        <section className="space-y-8 pb-10">
                            <div className="flex items-center justify-between px-1">
                                <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary">Community Verdict</h3>
                                <button className="text-[9px] font-black text-muted-foreground uppercase tracking-widest hover:text-primary transition-colors">Audit All Logs</button>
                            </div>
                            <div className="flex gap-6 overflow-x-auto no-scrollbar pb-10 snap-x">
                                {displayReviews.length > 0 ? displayReviews.map(review => (
                                    <div key={review.id} className={cn(
                                        "min-w-[320px] md:min-w-[400px] p-10 rounded-[3rem] border shadow-2xl snap-center relative overflow-hidden group hover:border-primary/30 transition-all duration-700",
                                        isDark ? "bg-card border-white/5" : "bg-white border-slate-200"
                                    )}>
                                        <Quote className="absolute right-8 top-8 size-10 text-primary opacity-5 group-hover:opacity-10 transition-opacity" />
                                        <div className="flex items-center gap-5 mb-8 relative z-10">
                                            <Avatar className="size-14 border-2 border-primary/10 rounded-2xl shadow-xl transition-transform group-hover:scale-105 duration-700">
                                                <AvatarImage src={review.userAvatar} className="object-cover" />
                                                <AvatarFallback className="font-black bg-secondary text-primary text-xs uppercase">{review.userName[0]}</AvatarFallback>
                                            </Avatar>
                                            <div className="min-w-0">
                                                <p className="font-black text-base uppercase tracking-tighter text-foreground truncate">{review.userName}</p>
                                                <div className="flex gap-1 mt-1.5">
                                                    {Array.from({length: 5}).map((_, i) => (
                                                        <Star key={i} size={12} className={cn("transition-all duration-500", i < review.rating ? "text-amber-500 fill-amber-500 scale-110" : "text-border opacity-30")} />
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                        <p className="text-base text-muted-foreground italic font-medium leading-relaxed">"{review.comment}"</p>
                                        <div className="mt-8 flex items-center justify-between opacity-40">
                                            <span className="text-[8px] font-black uppercase tracking-[0.3em]">Protocol Log Sync</span>
                                            <span className="text-[8px] font-bold uppercase">{review.createdAt ? formatDistanceToNow(review.createdAt.toDate(), { addSuffix: true }) : 'Live'}</span>
                                        </div>
                                    </div>
                                )) : (
                                    <div className="w-full py-24 text-center opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[3rem] bg-secondary/10 flex flex-col items-center justify-center gap-6">
                                        <div className="size-16 rounded-[1.5rem] bg-background flex items-center justify-center border border-border shadow-inner">
                                            <MessageSquare size={32} className="text-muted-foreground" />
                                        </div>
                                        <div className="space-y-1">
                                            <h4 className="text-xl font-black uppercase tracking-tighter">Inquiry Hub Idle</h4>
                                            <p className="text-[10px] font-black uppercase tracking-widest opacity-60">No testimonials in the current node</p>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </section>
                    </div>
                </div>
            </main>

            {/* Professional Edit Terminal Modal */}
            {isEditing && (
                <div className="fixed inset-0 z-[100] flex items-end md:items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-500">
                    <div className={cn(
                        "w-full max-w-lg rounded-[3rem] p-10 space-y-10 shadow-2xl animate-in slide-in-from-bottom-10 transition-all duration-700",
                        isDark ? "bg-[#1a0c0c] text-white border border-white/10" : "bg-white text-slate-900 border border-slate-200"
                    )}>
                        <div className="flex justify-between items-center">
                            <div className="flex items-center gap-4">
                                <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary"><Settings size={20} /></div>
                                <h3 className="text-2xl font-black uppercase tracking-tighter">Manifest Update</h3>
                            </div>
                            <Button variant="ghost" size="icon" className="rounded-full h-10 w-10 bg-secondary/50 hover:bg-destructive hover:text-white transition-all" onClick={() => setIsEditDialogOpen(false)}>
                                <X size={24} />
                            </Button>
                        </div>

                        <form onSubmit={handleSaveProfile} className="space-y-8">
                            <div className="grid grid-cols-2 gap-6">
                                <div className="space-y-3">
                                    <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Legal First Name</Label>
                                    <Input 
                                        className="h-14 rounded-2xl bg-secondary/50 border-none font-bold text-base shadow-inner focus:ring-1 focus:ring-primary/30"
                                        value={formData.firstName}
                                        onChange={e => setFormData({...formData, firstName: e.target.value})}
                                    />
                                </div>
                                <div className="space-y-3">
                                    <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Legal Last Name</Label>
                                    <Input 
                                        className="h-14 rounded-2xl bg-secondary/50 border-none font-bold text-base shadow-inner focus:ring-1 focus:ring-primary/30"
                                        value={formData.lastName}
                                        onChange={e => setFormData({...formData, lastName: e.target.value})}
                                    />
                                </div>
                            </div>

                            <div className="space-y-3">
                                <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Settlement Rate (₣/hr)</Label>
                                <Input 
                                    type="number"
                                    className="h-14 rounded-2xl bg-secondary/50 border-none font-black text-2xl shadow-inner focus:ring-1 focus:ring-primary/30"
                                    value={formData.ratePerHour}
                                    onChange={e => setFormData({...formData, ratePerHour: Number(e.target.value)})}
                                />
                            </div>

                            <div className="space-y-3">
                                <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Professional Bio</Label>
                                <Textarea 
                                    className="rounded-[2rem] bg-secondary/50 border-none font-medium text-sm leading-relaxed min-h-[150px] shadow-inner focus:ring-1 focus:ring-primary/30"
                                    placeholder="Briefly describe your technical expertise..."
                                    value={formData.bio}
                                    onChange={e => setFormData({...formData, bio: e.target.value})}
                                />
                            </div>

                            <Button 
                                type="submit" 
                                disabled={isSaving}
                                className="w-full h-16 bg-primary hover:bg-red-600 text-white font-black rounded-3xl shadow-2xl shadow-primary/30 uppercase tracking-[0.2em] transition-all active:scale-[0.98] group overflow-hidden relative"
                            >
                                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                                <span className="relative z-10 text-sm">{isSaving ? 'SYNCHRONIZING...' : 'COMMIT PROTOCOL UPDATE'}</span>
                                <Save size={20} className="relative z-10 ml-3 transition-transform group-hover:scale-110" />
                            </Button>
                        </form>
                    </div>
                </div>
            )}

            <HandymanNav />
        </div>
    );
}
