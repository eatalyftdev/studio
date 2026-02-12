'use client';

/**
 * @fileOverview FixHub Professional Profile Terminal.
 * High-fidelity identity node for technicians.
 * 
 * - Real-time Firestore Sync for Profile & Reviews.
 * - Glassmorphic design with Inter typography.
 * - Dynamic Theme Toggling.
 * - Full Profile & Bio Editing.
 */

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useUser, useDoc, useFirestore, useMemoFirebase, useCollection } from '@/firebase';
import { doc, serverTimestamp, updateDoc, collection, query, where, limit, orderBy } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { 
    ArrowLeft, 
    Edit, 
    Star, 
    ShieldCheck, 
    Award, 
    Shield, 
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
    Hammer,
    Bolt,
    CheckCircle2,
    Settings,
    Briefcase,
    MessageSquare
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import HandymanNav from '@/components/handyman/handyman-nav';
import Image from 'next/image';
import { formatDistanceToNow } from 'date-fns';

type HandymanProfile = {
    id: string;
    firstName: string;
    lastName: string;
    specialty: string;
    rating: number;
    jobsCompleted: number;
    ratePerHour: number;
    profileImageUrl?: string;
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
    <div className="flex flex-col items-center justify-center p-4 rounded-3xl bg-secondary/30 border border-border/50 shadow-inner group hover:border-primary/30 transition-all">
        {Icon && <Icon size={14} className={cn("mb-2 opacity-40", color)} />}
        <p className={cn("text-lg font-black tracking-tighter leading-none", color || "text-foreground")}>{value}</p>
        <p className="text-[8px] font-black uppercase tracking-widest text-muted-foreground mt-1.5 opacity-60">{label}</p>
    </div>
);

export default function HandymanProfilePage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const router = useRouter();
    const { toast } = useToast();

    const [isEditing, setIsEditDialogOpen] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [isDark, setIsDark] = useState(true);

    const proRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'handymen', user.uid);
    }, [user, firestore]);

    const { data: pro, isLoading: isProLoading } = useDoc<HandymanProfile>(proRef);

    // Fetch Reviews for the Testimonials section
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

    // Form State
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
            toast({ title: "Intelligence Updated", description: "Your professional profile has been synchronized." });
            setIsEditDialogOpen(false);
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Update Failed", description: error.message });
        } finally {
            setIsSaving(false);
        }
    };

    if (isUserLoading || isProLoading || isReviewsLoading) return <LoadingSpinner />;
    if (!pro) return <div className="p-20 text-center uppercase font-black opacity-20">Node Missing</div>;

    const displayReviews = reviews?.filter(r => r.id !== '_init') || [];

    return (
        <div className={cn(
            "min-h-screen font-display selection:bg-primary selection:text-white pb-40 transition-colors duration-700",
            isDark ? "bg-background-dark text-slate-100" : "bg-slate-50 text-slate-900"
        )}>
            {/* iOS Status Bar Simulation */}
            <div className="h-11 w-full flex items-center justify-between px-6 bg-background/80 backdrop-blur-md sticky top-0 z-50 opacity-40">
                <span className="text-[10px] font-black uppercase">9:41</span>
                <div className="flex gap-1.5 items-center">
                    <Activity size={12} className="text-primary animate-pulse" />
                </div>
            </div>

            <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div>
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Partner Node</span>
                        <h1 className="text-lg font-black uppercase tracking-tighter leading-none">Administrative Profile</h1>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <Button variant="ghost" size="icon" className="rounded-full size-11 bg-secondary/50" onClick={toggleTheme}>
                        {isDark ? <Sun size={20} /> : <Moon size={20} />}
                    </Button>
                    <Button 
                        variant="ghost" 
                        size="icon" 
                        className="rounded-full size-11 bg-primary text-white shadow-xl shadow-primary/30"
                        onClick={() => setIsEditDialogOpen(true)}
                    >
                        <Edit size={20} />
                    </Button>
                </div>
            </header>

            <main className="max-w-md mx-auto px-6 space-y-10 pt-8">
                {/* Profile Hero Section */}
                <section className="flex flex-col items-center">
                    <div className="relative">
                        <div className="size-36 rounded-full p-1 bg-gradient-to-tr from-primary to-transparent animate-in fade-in zoom-in duration-1000">
                            <Avatar className="size-full border-4 border-background shadow-xl rounded-[2.2rem]">
                                <AvatarImage src={pro.profileImageUrl} className="object-cover" />
                                <AvatarFallback className="font-black text-3xl bg-secondary text-primary uppercase">{pro.firstName[0]}</AvatarFallback>
                            </Avatar>
                        </div>
                        {pro.isVerified && (
                            <div className="absolute bottom-1 right-1 bg-primary text-white rounded-full p-1.5 flex items-center justify-center border-4 border-background shadow-lg">
                                <ShieldCheck size={16} strokeWidth={3} />
                            </div>
                        )}
                    </div>
                    <div className="text-center mt-6 space-y-2">
                        <h2 className="text-3xl font-black uppercase tracking-tighter">{pro.firstName} {pro.lastName}</h2>
                        <div className="flex items-center justify-center gap-2">
                            <span className="text-primary font-black text-[10px] uppercase tracking-widest">{pro.specialty} Specialist</span>
                            <span className="text-slate-500">•</span>
                            <span className="text-slate-400 text-[10px] font-bold uppercase tracking-widest">{pro.address?.split(',')[0] || 'Cameroon'}</span>
                        </div>
                    </div>

                    <div className="grid grid-cols-3 w-full mt-10 gap-4">
                        <StatNode label="Rating" value={pro.rating?.toFixed(1) || '5.0'} color="text-primary" icon={Star} />
                        <StatNode label="Exp" value="12+" color="text-foreground" icon={Award} />
                        <StatNode label="Missions" value={pro.jobsCompleted?.toString() || '0'} color="text-foreground" icon={CheckCircle2} />
                    </div>
                </section>

                {/* About Section */}
                <section>
                    <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary mb-4 ml-1">Professional Narrative</h3>
                    <div className={cn(
                        "p-6 rounded-[2.5rem] shadow-inner relative overflow-hidden",
                        isDark ? "bg-white/5 border border-white/10" : "bg-slate-200/50 border border-slate-200"
                    )}>
                        <Quote className="absolute left-4 top-4 size-4 text-primary opacity-20" />
                        <p className={cn(
                            "leading-relaxed text-sm font-medium italic pl-4",
                            isDark ? "text-slate-400" : "text-slate-600"
                        )}>
                            "{pro.bio || `Master Technician specializing in ${pro.specialty}. Dedicated to providing high-efficiency solutions within the EataLyft ecosystem.`}"
                        </p>
                        <div className="flex flex-wrap gap-2 mt-6 pl-4">
                            {['Smart Infrastructure', 'Rapid Deployment', 'Safety Certified'].map(tag => (
                                <Badge key={tag} variant="outline" className="text-[8px] font-black uppercase h-5 px-2 border-primary/20 text-primary">
                                    {tag}
                                </Badge>
                            ))}
                        </div>
                    </div>
                </section>

                {/* Service Rates Ledger */}
                <section>
                    <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary mb-4 ml-1">Settlement Rates</h3>
                    <div className="space-y-3">
                        {[
                            { label: 'Standard Repair', icon: Wrench, rate: pro.ratePerHour },
                            { label: 'Specialized Install', icon: Bolt, rate: Math.floor(pro.ratePerHour * 1.5) },
                            { label: 'Emergency Callout', icon: Sparkles, rate: Math.floor(pro.ratePerHour * 2.5), per: 'FIX' }
                        ].map((item, i) => (
                            <div key={i} className={cn(
                                "flex justify-between items-center p-5 rounded-[1.5rem] border transition-all group hover:border-primary/30",
                                isDark ? "bg-white/5 border-white/10" : "bg-white border-slate-200 shadow-sm"
                            )}>
                                <div className="flex items-center gap-4">
                                    <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all">
                                        <item.icon size={20} />
                                    </div>
                                    <span className="font-black text-sm uppercase tracking-tighter">{item.label}</span>
                                </div>
                                <span className="text-primary font-black text-xl tracking-tighter">
                                    ₣{item.rate.toLocaleString()}
                                    <small className="text-[9px] text-slate-500 ml-1">/{item.per || 'HR'}</small>
                                </span>
                            </div>
                        ))}
                    </div>
                </section>

                {/* Work Gallery Archive */}
                <section>
                    <div className="flex justify-between items-end mb-4 px-1">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary leading-none">Mission Archive</h3>
                        <Link href="#" className="text-[10px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-1 group">
                            Full Gallery <ChevronRight size={12} className="group-hover:translate-x-1 transition-transform" />
                        </Link>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div 
                            onClick={() => toast({ title: "Node Pending", description: "Cloud storage for technician assets will be activated soon." })}
                            className={cn(
                                "aspect-square rounded-[2rem] border-2 border-dashed flex flex-col items-center justify-center gap-3 transition-all group cursor-pointer",
                                isDark ? "bg-white/5 border-white/10 hover:bg-primary/5 hover:border-primary/30" : "bg-slate-100 border-slate-300 hover:bg-primary/5 hover:border-primary/30"
                            )}
                        >
                            <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary group-hover:scale-110 transition-transform">
                                <UploadCloud size={24} />
                            </div>
                            <span className="text-[9px] font-black uppercase tracking-widest opacity-60">Sync Media</span>
                        </div>
                        <div className="aspect-square rounded-[2rem] overflow-hidden relative border border-border/50 group">
                            <Image 
                                src={`https://picsum.photos/seed/fixhub-1/400/400`} 
                                alt="Work" 
                                fill 
                                className="object-cover opacity-40 grayscale group-hover:opacity-100 group-hover:grayscale-0 transition-all duration-1000" 
                            />
                            <div className="absolute inset-0 bg-primary/10 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                        </div>
                    </div>
                </section>

                {/* Testimonials Hub */}
                <section className="pb-10">
                    <div className="flex items-center justify-between mb-6 px-1">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary">Community Verdict</h3>
                        <button className="text-[9px] font-black text-muted-foreground uppercase tracking-widest hover:text-primary transition-colors">See All</button>
                    </div>
                    <div className="flex gap-6 overflow-x-auto no-scrollbar pb-6 snap-x">
                        {displayReviews.length > 0 ? displayReviews.map(review => (
                            <div key={review.id} className={cn(
                                "min-w-[300px] p-8 rounded-[3rem] border shadow-xl snap-center relative overflow-hidden group hover:border-primary/20 transition-all",
                                isDark ? "bg-card border-white/5" : "bg-white border-slate-200"
                            )}>
                                <Quote className="absolute right-8 top-8 size-8 text-primary opacity-5 group-hover:opacity-10 transition-opacity" />
                                <div className="flex items-center gap-4 mb-6 relative z-10">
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
            </main>

            {/* Platform Control Dock */}
            <div className="fixed bottom-0 left-0 right-0 p-6 bg-gradient-to-t from-background via-background to-transparent z-50">
                <div className="max-w-md mx-auto flex gap-4">
                    <Button 
                        onClick={() => setIsEditDialogOpen(true)}
                        className="flex-1 h-16 rounded-[1.5rem] bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] text-[10px] shadow-2xl shadow-primary/30 gap-3 active:scale-[0.98] transition-all"
                    >
                        <Edit size={18} />
                        Edit Professional Node
                    </Button>
                    <Button variant="outline" size="icon" className="size-16 rounded-[1.5rem] border-border bg-secondary/50 hover:bg-secondary transition-all">
                        <Settings size={24} />
                    </Button>
                </div>
            </div>

            {/* Edit Profile Modal */}
            {isEditing && (
                <div className="fixed inset-0 z-[100] flex items-end md:items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-in fade-in duration-500">
                    <div className={cn(
                        "w-full max-w-md rounded-[2.5rem] p-8 space-y-8 shadow-2xl animate-in slide-in-from-bottom-10",
                        isDark ? "bg-background-dark text-white border border-white/10" : "bg-white text-slate-900"
                    )}>
                        <div className="flex justify-between items-center">
                            <h3 className="text-2xl font-black uppercase tracking-tighter">Refine Node</h3>
                            <Button variant="ghost" size="icon" className="rounded-full" onClick={() => setIsEditDialogOpen(false)}>
                                <X size={20} />
                            </Button>
                        </div>

                        <form onSubmit={handleSaveProfile} className="space-y-6">
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">First Name</Label>
                                    <Input 
                                        className="h-12 rounded-xl bg-secondary/50 border-none font-bold"
                                        value={formData.firstName}
                                        onChange={e => setFormData({...formData, firstName: e.target.value})}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Last Name</Label>
                                    <Input 
                                        className="h-12 rounded-xl bg-secondary/50 border-none font-bold"
                                        value={formData.lastName}
                                        onChange={e => setFormData({...formData, lastName: e.target.value})}
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Rate (₣/hr)</Label>
                                <Input 
                                    type="number"
                                    className="h-12 rounded-xl bg-secondary/50 border-none font-black"
                                    value={formData.ratePerHour}
                                    onChange={e => setFormData({...formData, ratePerHour: Number(e.target.value)})}
                                />
                            </div>

                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Professional Bio</Label>
                                <Textarea 
                                    className="rounded-2xl bg-secondary/50 border-none font-medium resize-none leading-relaxed min-h-[120px]"
                                    value={formData.bio}
                                    onChange={e => setFormData({...formData, bio: e.target.value})}
                                />
                            </div>

                            <Button 
                                type="submit" 
                                disabled={isSaving}
                                className="w-full h-16 bg-primary hover:bg-red-600 text-white font-black rounded-2xl shadow-xl shadow-primary/30 uppercase tracking-[0.2em] transition-all active:scale-[0.98] group"
                            >
                                {isSaving ? 'Synchronizing...' : 'Commit Protocol Update'}
                                <Save size={18} className="ml-2 transition-transform group-hover:scale-110" />
                            </Button>
                        </form>
                    </div>
                </div>
            )}

            <HandymanNav />
        </div>
    );
}
