'use client';

/**
 * @fileOverview Redefined Lyft Pilot Professional Terminal.
 * Featuring the EataSync S3 media protocol for high-fidelity identity management.
 * Includes direct integration with the EataPay wallet ledger.
 */

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { useUser, useDoc, useCollection, useFirestore, useMemoFirebase, useAuth } from '@/firebase';
import { doc, serverTimestamp, updateDoc, collection, query, where, orderBy, limit, arrayUnion, arrayRemove } from 'firebase/firestore';
import { supabase } from '@/lib/supabase/client';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { 
    ArrowLeft, 
    Star, 
    ShieldCheck, 
    Car, 
    Award, 
    ChevronRight, 
    Activity as ActivityIcon,
    LogOut,
    Loader2,
    Camera,
    UploadCloud,
    FileText,
    Key,
    Phone,
    Mail,
    Shield,
    X,
    MapPin,
    Sun,
    Moon,
    Wallet
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { VerifiedBadge } from '@/components/ui/verified-badge';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useS3Upload } from '@/hooks/use-s3-upload';
import Image from 'next/image';
import { PWAInstallButton } from '@/components/pwa-install-button';
import PWAInstallCard from '@/components/PWAInstallCard';

type DriverProfile = {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    phoneNumber: string;
    vehicleDetails: {
        model: string;
        color: string;
        licensePlate: string;
        type: string;
    };
    rating: number;
    totalTrips: number;
    isVerified: boolean;
    isOnline: boolean;
    photoUrl?: string;
    documents?: string[];
    createdAt: { toDate: () => Date };
};

const StatNode = ({ label, value, color, icon: Icon }: { label: string, value: string, color?: string, icon?: any }) => (
    <div className="flex flex-col items-center justify-center p-4 rounded-[2rem] bg-secondary/30 border border-border/50 shadow-inner group hover:border-primary/30 transition-all duration-500 overflow-hidden relative">
        {Icon && <Icon size={16} className={cn("mb-3 opacity-40", color)} />}
        <p className={cn("text-2xl font-black tracking-tighter leading-none relative z-10", color || "text-foreground")}>{value}</p>
        <p className="text-[9px] font-black uppercase tracking-[0.3em] text-muted-foreground mt-2 opacity-60 relative z-10">{label}</p>
        <div className="absolute -right-4 -bottom-4 size-12 bg-primary/5 rounded-full blur-xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
    </div>
);

export default function DriverProfilePage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const router = useRouter();
    const auth = useAuth();
    const { toast } = useToast();
    const { uploadFile, isUploading } = useS3Upload();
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

    const driverRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'drivers', user.uid);
    }, [user, firestore]);

    const reviewsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(collection(firestore, 'reviews'), where('targetId', '==', user.uid));
    }, [user, firestore]);

    const ridesQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(collection(firestore, 'rides'), where('driverId', '==', user.uid), where('status', '==', 'completed'));
    }, [user, firestore]);

    const { data: driver, isLoading: isDriverLoading } = useDoc<DriverProfile>(driverRef);
    const { data: reviews, isLoading: areReviewsLoading } = useCollection<any>(reviewsQuery);
    const { data: rides, isLoading: areRidesLoading } = useCollection<any>(ridesQuery);

    const { averageRating, totalTrips } = useMemo(() => {
        const validReviews = reviews?.filter(r => r.id !== '_init') || [];
        const validRides = rides?.filter(r => r.id !== '_init') || [];
        
        const avgRating = validReviews.length > 0 
            ? validReviews.reduce((sum, r) => sum + (r.rating || 0), 0) / validReviews.length 
            : (driver?.rating || 5.0);

        return {
            averageRating: avgRating,
            totalTrips: validRides.length
        };
    }, [reviews, rides, driver]);

    const handleAvatarSync = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !driverRef) return;

        const result = await uploadFile(file, 'drivers', { docType: 'profile_photo', role: 'driver' });
        if (result) {
            await updateDoc(driverRef, {
                photoUrl: result.publicUrl,
                updatedAt: serverTimestamp()
            });
            const userRef = doc(firestore!, 'users', user!.uid);
            await updateDoc(userRef, { photoURL: result.publicUrl });
            await (supabase as any).from('profiles').update({
                photo_url: result.publicUrl,
                avatar_url: result.publicUrl,
                ...(result.objectKey ? { avatar_object_key: result.objectKey } : {}),
            }).eq('id', user!.uid);
            
            toast({ title: "Pilot Identity Synced", description: "Your professional visual node has been updated." });
        }
    };

    const handleDocUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !driverRef) return;

        const result = await uploadFile(file, 'drivers', { docType: 'id_front', role: 'driver' });
        if (result) {
            await updateDoc(driverRef, {
                documents: arrayUnion(result.publicUrl),
                updatedAt: serverTimestamp()
            });
            toast({ title: "Credential Logged", description: "Verification manifest node updated." });
        }
    };

    const handleLogout = async () => {
        if (auth) {
            await supabase.auth.signOut();
            router.replace('/driver/login');
        }
    };

    if (isUserLoading || isDriverLoading || areReviewsLoading || areRidesLoading) return <LoadingSpinner />;
    if (!driver) return <div className="p-20 text-center font-black uppercase opacity-20">Pilot Node Inactive</div>;

    return (
        <div className={cn(
            "w-full max-w-7xl mx-auto flex flex-col min-h-screen font-display animate-in fade-in duration-1000 selection:bg-[#f20d0d] selection:text-white",
            isDark ? "bg-[#070707] text-white" : "bg-[#f2f2f2] text-slate-900"
        )}>
            <header className={cn(
                "sticky top-0 z-50 backdrop-blur-xl border-b px-6 py-4 flex items-center justify-between",
                isDark ? "bg-[#070707]/90 border-white/[0.07]" : "bg-[#f2f2f2]/90 border-slate-200"
            )}>
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 active:scale-90 transition-all md:hidden" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div className="flex flex-col">
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.3em]">Fleet Registry</span>
                        <h1 className="text-xl font-black uppercase tracking-tighter leading-none">Identity Manager</h1>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={toggleTheme}>
                        {isDark ? <Sun size={20} /> : <Moon size={20} />}
                    </Button>
                    <Badge variant="outline" className="h-9 px-4 rounded-xl border-primary/20 text-primary font-black text-[9px] uppercase tracking-widest bg-primary/5">
                        PILOT NODE
                    </Badge>
                </div>
            </header>

            <main className="p-6 md:p-10 lg:p-12">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
                    
                    {/* Left Pane: Identity Context */}
                    <aside className="lg:col-span-4 space-y-8 animate-in fade-in slide-in-from-left-4 duration-1000">
                        <Card className={cn("border-none shadow-2xl overflow-hidden rounded-[3rem] relative group", isDark ? "bg-[#0f0f0f] border border-white/[0.07]" : "bg-white border border-slate-200")}>
                            <div className="absolute top-0 left-0 w-full h-1.5 bg-primary"></div>
                            <CardContent className="p-10 flex flex-col items-center text-center">
                                <div className="relative group/avatar">
                                    <input type="file" className="sr-only" id="pilot-avatar" onChange={handleAvatarSync} accept="image/*" disabled={isUploading} />
                                    <Label htmlFor="pilot-avatar" className="cursor-pointer">
                                        <div className="absolute inset-0 bg-primary/20 rounded-full blur-3xl animate-pulse"></div>
                                        <Avatar className="size-40 border-4 border-background shadow-2xl relative z-10 rounded-[2.5rem]">
                                            <AvatarImage src={driver.photoUrl} className="object-cover" />
                                            <AvatarFallback className="font-black text-4xl bg-secondary text-primary uppercase">{driver.firstName[0]}</AvatarFallback>
                                        </Avatar>
                                        {driver.isVerified && <VerifiedBadge className="absolute -bottom-1 -right-1 z-20 border-4 border-background size-10" />}
                                        <div className="absolute bottom-2 right-2 bg-primary text-white rounded-xl size-10 shadow-xl border-4 border-background flex items-center justify-center z-30 hover:scale-110 transition-transform">
                                            {isUploading ? <Loader2 className="animate-spin size-4" /> : <Camera className="size-4" />}
                                        </div>
                                    </Label>
                                </div>
                                
                                <div className="mt-8 space-y-3">
                                    <h3 className="text-3xl font-black uppercase tracking-tighter text-foreground leading-none">{driver.firstName} {driver.lastName}</h3>
                                    <div className="flex flex-col items-center gap-2">
                                        <Badge className="bg-primary/10 text-primary border-primary/20 text-[10px] font-black uppercase tracking-widest px-4 py-1.5 rounded-xl">
                                            Verified Pilot
                                        </Badge>
                                        <p className="text-muted-foreground text-[10px] font-black uppercase tracking-widest opacity-60 flex items-center justify-center gap-2 mt-1">
                                            <Car size={12} className="text-primary" /> {driver.vehicleDetails.color} {driver.vehicleDetails.model}
                                        </p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-3 w-full mt-12 gap-4">
                                    <StatNode label="Rating" value={averageRating.toFixed(1)} color="text-primary" icon={Star} />
                                    <StatNode label="Missions" value={totalTrips.toString()} color="text-foreground" icon={ActivityIcon} />
                                    <StatNode label="Tier" value="ELITE" color="text-foreground" icon={Award} />
                                </div>

                                <div className="w-full h-px bg-border/50 my-12"></div>

                                <div className="w-full space-y-4">
                                    <Button asChild className="w-full h-16 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] text-[11px] shadow-xl shadow-primary/30 group/btn gap-3">
                                        <Link href="/driver/wallet">
                                            <Wallet size={18} />
                                            EataPay Earnings Ledger
                                            <ChevronRight size={16} className="ml-1 group-hover/btn:translate-x-1 transition-transform" />
                                        </Link>
                                    </Button>
                                    <div className="flex items-center gap-4 px-6 py-4 rounded-2xl bg-secondary/30 border border-border/50 text-left group hover:border-primary/30 transition-all cursor-pointer">
                                        <Mail className="size-4 text-primary" />
                                        <div className="flex flex-col min-w-0">
                                            <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">Digital Terminal</span>
                                            <span className="text-xs font-bold truncate">{driver.email}</span>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-4 px-6 py-4 rounded-2xl bg-secondary/30 border border-border/50 text-left group hover:border-primary/30 transition-all cursor-pointer">
                                        <Phone className="size-4 text-primary" />
                                        <div className="flex flex-col min-w-0">
                                            <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">Direct Proxy</span>
                                            <span className="text-xs font-bold">{driver.phoneNumber}</span>
                                        </div>
                                    </div>
                                </div>

                                <PWAInstallButton
                                    label="Install EataLyft"
                                    fullWidth
                                    variant="outline"
                                    size="default"
                                    className="w-full h-16 rounded-[1.5rem] border-primary/20 bg-primary/5 text-primary font-black uppercase tracking-[0.2em] text-[10px] hover:bg-primary hover:text-white transition-all shadow-sm mt-4"
                                />
                                <Button variant="outline" className="w-full h-16 rounded-[1.5rem] border-destructive/20 bg-destructive/5 text-destructive font-black uppercase tracking-[0.2em] text-[10px] hover:bg-destructive hover:text-white transition-all shadow-sm mt-4" onClick={handleLogout}>
                                    <LogOut size={18} className="mr-2" /> Disconnect Session
                                </Button>
                            </CardContent>
                        </Card>
                    </aside>

                    {/* Right Pane: Operational Manifest */}
                    <div className="lg:col-span-8 space-y-12 animate-in fade-in slide-in-from-right-4 duration-1000">
                        
                        <section className="space-y-6">
                            <div className="flex items-center justify-between px-1">
                                <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary">Verification Manifest</h3>
                                <Badge variant="outline" className="text-[8px] font-black uppercase tracking-widest h-5 px-2 border-primary/20 text-primary">High Fidelity Audit</Badge>
                            </div>
                            
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <Label className="aspect-[4/3] rounded-[2.5rem] border-2 border-dashed border-border hover:border-primary/30 bg-secondary/30 flex flex-col items-center justify-center gap-4 transition-all duration-700 group cursor-pointer overflow-hidden relative">
                                    <input type="file" className="sr-only" onChange={handleDocUpload} accept="image/*,application/pdf" disabled={isUploading} />
                                    <div className="size-16 rounded-2xl bg-primary/10 flex items-center justify-center text-primary group-hover:scale-110 group-hover:rotate-6 transition-all duration-700">
                                        {isUploading ? <Loader2 className="animate-spin" /> : <UploadCloud size={32} />}
                                    </div>
                                    <div className="text-center space-y-1 relative z-10">
                                        <span className="text-sm font-black uppercase tracking-tighter text-foreground block">Sync Document Node</span>
                                        <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest px-10 leading-relaxed">Identity Card, Pilot License, or Vehicle Insurance manifest.</p>
                                    </div>
                                    <div className="absolute inset-0 bg-primary/5 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                                </Label>

                                {driver.documents?.map((url, i) => (
                                    <div key={i} className="aspect-[4/3] rounded-[2.5rem] overflow-hidden relative border border-border/50 group shadow-lg">
                                        <Image src={url} alt="Credential Proof" fill className="object-cover opacity-80 transition-all [transition-duration:2000ms] group-hover:scale-110" />
                                        <div className="absolute inset-0 bg-primary/10 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                                        <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between translate-y-4 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 transition-all duration-700">
                                            <Badge className="bg-background/90 backdrop-blur-md text-foreground border-none font-black text-[8px] uppercase px-3 h-6 flex items-center gap-1.5 shadow-xl">
                                                <ShieldCheck size={12} className="text-primary" /> Verified Node
                                            </Badge>
                                        </div>
                                    </div>
                                ))}

                                {(!driver.documents || driver.documents.length === 0) && (
                                    <div className="aspect-[4/3] rounded-[2.5rem] bg-secondary/30 border border-dashed border-border/50 flex flex-col items-center justify-center gap-4 opacity-20 grayscale">
                                        <div className="size-16 rounded-2xl bg-secondary flex items-center justify-center"><FileText size={32}/></div>
                                        <span className="text-[10px] font-black uppercase tracking-[0.3em]">Awaiting Manifest</span>
                                    </div>
                                )}
                            </div>
                        </section>

                        <section className="space-y-6">
                            <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary ml-1">Asset Intelligence</h3>
                            <div className={cn("p-8 rounded-[3rem] shadow-sm relative overflow-hidden group", isDark ? "bg-[#0f0f0f] border border-white/[0.07]" : "bg-white border border-slate-200")}>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-10 relative z-10">
                                    <div className="space-y-6">
                                        <div className="flex items-center gap-4">
                                            <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary"><Car size={24}/></div>
                                            <div>
                                                <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-1">Fleet Category</p>
                                                <h4 className="text-lg font-black uppercase tracking-tighter">{driver.vehicleDetails.type || 'Lyft Mobility Standard'}</h4>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-4">
                                            <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary"><ActivityIcon size={24}/></div>
                                            <div>
                                                <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-1">Digital Plate ID</p>
                                                <h4 className="text-lg font-black uppercase tracking-tighter font-mono">{driver.vehicleDetails.licensePlate}</h4>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="space-y-6">
                                        <div className="flex items-center gap-4">
                                            <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary"><Shield size={24}/></div>
                                            <div>
                                                <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-1">Status Protocol</p>
                                                <Badge className={cn(
                                                    "uppercase font-black text-[9px] px-3 py-1",
                                                    driver.isVerified ? "bg-green-500/10 text-green-500 border-green-500/20" : "bg-amber-500/10 text-amber-500 border-amber-500/20"
                                                )}>
                                                    {driver.isVerified ? 'VERIFIED ACTIVE' : 'PENDING AUDIT'}
                                                </Badge>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-4">
                                            <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary"><Key size={24}/></div>
                                            <Button variant="ghost" className="h-10 rounded-xl font-black uppercase tracking-widest text-[9px] hover:bg-primary/5 hover:text-primary transition-all">Reset Access Core</Button>
                                        </div>
                                    </div>
                                </div>
                                <div className="absolute -right-6 -bottom-6 size-32 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-1000"></div>
                            </div>
                        </section>

                        <PWAInstallCard />

                        <div className="p-10 rounded-[3rem] bg-secondary/30 border border-border/50 text-center space-y-6 shadow-inner">
                            <div className={cn("size-16 rounded-[1.5rem] mx-auto flex items-center justify-center border border-border shadow-sm text-primary", isDark ? "bg-[#1a1a1a]" : "bg-white")}>
                                <ShieldCheck size={32} />
                            </div>
                            <div className="space-y-2">
                                <h4 className="text-lg font-black uppercase tracking-tighter">Identity Shield Active</h4>
                                <p className="text-[10px] text-muted-foreground font-medium px-4 leading-relaxed uppercase tracking-widest opacity-60">
                                    Every pilot mission is end-to-end synchronized with the Eatalyft national grid. Protocol version v2.0.4.
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}
