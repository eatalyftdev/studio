'use client';

/**
 * @fileOverview FixHub Professional Profile Terminal.
 * High-fidelity identity node for technicians.
 * 
 * - Real-time Firestore Sync.
 * - Glassmorphic design with Space Grotesk typography.
 * - Dynamic Theme Toggling (Light/Dark).
 * - Full Profile & Bio Editing.
 */

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useUser, useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { 
    ArrowLeft, 
    Edit, 
    Star, 
    ShieldCheck, 
    Award, 
    Shield, 
    Leaf, 
    ChevronRight,
    MapPin,
    Activity,
    Image as ImageIcon,
    Save,
    X,
    Moon,
    Sun,
    Sparkles,
    UploadCloud,
    Quote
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
};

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

    // Form State
    const [formData, setFormData] = useState({
        firstName: '',
        lastName: '',
        specialty: '',
        ratePerHour: 0,
        bio: ''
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
                bio: pro.bio || ''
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

    const handleStatusToggle = async () => {
        if (!proRef || !pro) return;
        const newStatus = !pro.isOnline;
        try {
            await updateDoc(proRef, { 
                isOnline: newStatus, 
                availability: newStatus ? 'available' : 'offline',
                updatedAt: serverTimestamp() 
            });
            toast({ title: `Node Status: ${newStatus ? 'ACTIVE' : 'OFFLINE'}` });
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Sync Error', description: e.message });
        }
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

    const handleUploadRequest = () => {
        toast({
            title: "Storage Logic Pending",
            description: "Cloud storage node for professional visual assets will be enabled in the next protocol shift.",
        });
    };

    if (isUserLoading || isProLoading) return <LoadingSpinner />;
    if (!pro) return <div className="p-20 text-center uppercase font-black opacity-20">Identity Node Missing</div>;

    return (
        <div className={cn(
            "min-h-screen font-display selection:bg-primary selection:text-white pb-40 transition-colors duration-700",
            isDark ? "bg-background-dark text-slate-100" : "bg-slate-50 text-slate-900"
        )}>
            {/* Header Hub */}
            <div className="h-12 w-full"></div>

            <main className="max-w-md mx-auto px-6 space-y-10">
                {/* Global Actions */}
                <div className="flex justify-between items-center">
                    <Button variant="ghost" size="icon" className="rounded-full size-12 bg-primary/10 text-primary hover:bg-primary/20" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <h1 className="text-xl font-black uppercase tracking-[0.3em]">Identity</h1>
                    <div className="flex items-center gap-2">
                        <Button variant="ghost" size="icon" className="rounded-full size-12 bg-secondary/50 hover:bg-primary hover:text-white transition-all" onClick={toggleTheme}>
                            {isDark ? <Sun size={20} /> : <Moon size={20} />}
                        </Button>
                        <Button 
                            variant="ghost" 
                            size="icon" 
                            className="rounded-full size-12 bg-primary text-white shadow-xl shadow-primary/30 hover:bg-red-600 active:scale-95"
                            onClick={() => setIsEditDialogOpen(true)}
                        >
                            <Edit size={20} />
                        </Button>
                    </div>
                </div>

                {/* Profile Hero Section */}
                <section className="flex flex-col items-center">
                    <div className="relative">
                        <div className="size-36 rounded-full p-1 bg-gradient-to-tr from-primary to-transparent animate-in fade-in zoom-in duration-1000">
                            <Avatar className="size-full border-4 border-background shadow-xl">
                                <AvatarImage src={pro.profileImageUrl} className="object-cover" />
                                <AvatarFallback className="font-black text-3xl bg-secondary text-primary">{pro.firstName[0]}</AvatarFallback>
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
                            <div className="flex items-center gap-1 text-primary">
                                <Star size={14} className="fill-current" />
                                <span className="font-black text-sm">{pro.rating?.toFixed(1) || '5.0'}</span>
                            </div>
                            <span className="text-slate-500 text-[10px] font-bold uppercase tracking-widest">({pro.jobsCompleted || 0} Missions)</span>
                        </div>
                    </div>
                </section>

                {/* Expertise Manifest */}
                <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2">
                    <Badge className="px-6 py-2 rounded-full bg-primary text-white text-[10px] font-black uppercase tracking-widest whitespace-nowrap border-none">
                        {pro.specialty}
                    </Badge>
                    {['Technical', 'Horizon Pro', 'Certified'].map(tag => (
                        <Badge key={tag} variant="outline" className="px-6 py-2 rounded-full bg-primary/5 text-primary border-primary/20 text-[10px] font-black uppercase tracking-widest whitespace-nowrap">
                            {tag}
                        </Badge>
                    ))}
                </div>

                {/* Bio Section */}
                <section>
                    <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary mb-4 ml-1">Professional Narrative</h3>
                    <div className={cn(
                        "p-6 rounded-[2rem] shadow-inner relative overflow-hidden",
                        isDark ? "bg-white/5 border border-white/10" : "bg-slate-200/50 border border-slate-200"
                    )}>
                        <Quote className="absolute left-4 top-4 size-4 text-primary opacity-20" />
                        <p className={cn(
                            "leading-relaxed text-sm font-medium italic pl-4",
                            isDark ? "text-slate-400" : "text-slate-600"
                        )}>
                            "{pro.bio || `Expert technician specializing in ${pro.specialty}. Dedicated to operational excellence within the EataLyft ecosystem.`}"
                        </p>
                    </div>
                </section>

                {/* Certifications Grid */}
                <section>
                    <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary mb-4 ml-1">Verified Nodes</h3>
                    <div className="grid grid-cols-3 gap-4">
                        {[
                            { icon: Award, label: 'Master Class' },
                            { icon: Shield, label: 'Safety Core' },
                            { icon: Leaf, label: 'Efficiency' }
                        ].map((node, i) => (
                            <div key={i} className={cn(
                                "backdrop-blur-md border p-4 rounded-[1.5rem] flex flex-col items-center text-center gap-3 group hover:border-primary/30 transition-all shadow-sm",
                                isDark ? "bg-white/5 border-white/10" : "bg-white border-slate-200"
                            )}>
                                <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary group-hover:scale-110 transition-transform">
                                    <node.icon size={20} />
                                </div>
                                <span className="text-[8px] font-black uppercase tracking-widest leading-tight">{node.label}</span>
                            </div>
                        ))}
                    </div>
                </section>

                {/* Mission Archive Gallery */}
                <section>
                    <div className="flex justify-between items-center mb-4 px-1">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary leading-none">Mission Archive</h3>
                        <Link href="#" className="text-[10px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-1 group">
                            Full Gallery <ChevronRight size={12} className="group-hover:translate-x-1 transition-transform" />
                        </Link>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div 
                            onClick={handleUploadRequest}
                            className={cn(
                                "aspect-square rounded-[2rem] border-2 border-dashed flex flex-col items-center justify-center gap-3 transition-all group cursor-pointer",
                                isDark ? "bg-white/5 border-white/10 hover:bg-primary/5 hover:border-primary/30" : "bg-slate-100 border-slate-300 hover:bg-primary/5 hover:border-primary/30"
                            )}
                        >
                            <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary group-hover:scale-110 transition-transform">
                                <UploadCloud size={24} />
                            </div>
                            <div className="text-center">
                                <p className="text-[9px] font-black uppercase tracking-widest">Sync Media</p>
                                <p className="text-[7px] font-bold text-muted-foreground uppercase opacity-60">Node Pending</p>
                            </div>
                        </div>
                        <div className="aspect-square rounded-[2.5rem] overflow-hidden border-2 border-white/5 relative group">
                            <Image 
                                src={`https://picsum.photos/seed/fixhub/400/400`} 
                                alt="Gallery" 
                                fill 
                                className="object-cover opacity-40 grayscale group-hover:opacity-100 group-hover:grayscale-0 transition-all duration-1000" 
                            />
                            <div className="absolute inset-0 bg-primary/10 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                        </div>
                    </div>
                </section>

                {/* Availability Protocol */}
                <section className={cn(
                    "backdrop-blur-xl border p-8 rounded-[2.5rem] flex items-center gap-6 shadow-2xl relative overflow-hidden group",
                    isDark ? "bg-white/5 border-white/10" : "bg-white border-slate-200"
                )}>
                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-green-500 to-transparent opacity-20"></div>
                    <div className="relative shrink-0">
                        <div className={cn("size-3 rounded-full animate-pulse", pro.isOnline ? "bg-green-500 shadow-[0_0_12px_rgba(34,197,94,0.8)]" : "bg-slate-500")}></div>
                    </div>
                    <div className="flex-1">
                        <p className="text-[9px] font-black text-slate-500 uppercase tracking-[0.3em] mb-1">Grid Connectivity</p>
                        <p className={cn("text-lg font-black uppercase tracking-tighter", pro.isOnline ? "text-green-500" : "text-slate-400")}>
                            {pro.isOnline ? 'Broadcasting Now' : 'Passive Mode'}
                        </p>
                    </div>
                    <Button 
                        onClick={handleStatusToggle}
                        variant="secondary" 
                        className={cn(
                            "h-12 px-6 rounded-xl font-black uppercase tracking-widest text-[9px] border transition-all",
                            pro.isOnline ? "bg-white/5 border-white/10 text-white" : "bg-primary text-white border-none shadow-lg shadow-primary/20"
                        )}
                    >
                        {pro.isOnline ? 'Go Offline' : 'Activate Hub'}
                    </Button>
                </section>
            </main>

            {/* Edit Profile Modal Hub */}
            {isEditing && (
                <div className="fixed inset-0 z-[100] flex items-end md:items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-in fade-in duration-500">
                    <div className={cn(
                        "w-full max-w-md rounded-[2.5rem] p-8 space-y-8 shadow-2xl animate-in slide-in-from-bottom-10",
                        isDark ? "bg-card-dark text-white border border-white/10" : "bg-white text-slate-900"
                    )}>
                        <div className="flex justify-between items-center">
                            <h3 className="text-2xl font-black uppercase tracking-tighter">Edit Identity</h3>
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

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Specialty</Label>
                                    <Input 
                                        className="h-12 rounded-xl bg-secondary/50 border-none font-bold uppercase"
                                        value={formData.specialty}
                                        onChange={e => setFormData({...formData, specialty: e.target.value})}
                                    />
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
                                {isSaving ? 'Synchronizing...' : 'Commit Changes'}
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
