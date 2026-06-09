'use client';

/**
 * @fileOverview LyftCare Professional Terminal.
 * Synchronized with the Horizon Global Presence and Mission Clusters.
 * 
 * - Dual-Pane Responsive Architecture.
 * - RTDB Presence Monitoring.
 * - Real-time Mission Manifest with Firestore Sync.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useUser, useDoc, useFirestore, useMemoFirebase, useFirebaseApp, useCollection } from '@/firebase';
import { collection, query, where, orderBy, limit, doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { getDatabase } from 'firebase/database';
import { startRtdbPresence } from '@/lib/presence-rtdb';
import LoadingSpinner from '@/components/loading-spinner';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { 
    Bell, 
    Star, 
    MapPin, 
    Baby, 
    Clock, 
    Activity, 
    Wallet, 
    ChevronRight, 
    ArrowRight, 
    Navigation, 
    Sparkles,
    Calendar,
    LayoutGrid,
    Settings,
    Plus,
    ShieldCheck,
    MessageSquare,
    CheckCircle2,
    Zap,
    LayoutDashboard,
    QrCode,
    History,
    TrendingUp,
    Search
} from 'lucide-react';
import { 
  Card, 
  CardContent, 
  CardHeader, 
  CardTitle, 
  CardDescription 
} from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import Link from 'next/link';
import NannyNav from '@/components/nanny/nanny-nav';

type NannyProfile = {
    id: string;
    firstName: string;
    lastName: string;
    serviceType: string;
    isVerified: boolean;
    isOnline: boolean;
    availability: string;
    rating: number;
    jobsCompleted: number;
    ratePerHour: number;
    profileImageUrl?: string;
};

type WalletData = {
    balance: number;
    points: number;
};

type Job = {
    id: string;
    userId: string;
    serviceType: string;
    address: string;
    status: 'requested' | 'accepted' | 'in_progress' | 'completed' | 'cancelled';
    scheduledAt: any;
    totalCost: number;
    createdAt: any;
    chatId?: string;
};

const serviceIcons: Record<string, any> = {
    nanny: Baby,
    cleaning: Sparkles,
    both: ShieldCheck,
};

const JobCard = ({ job, onStatusUpdate, isNext = false }: { job: Job, onStatusUpdate: (id: string, s: Job['status']) => void, isNext?: boolean }) => {
    const Icon = serviceIcons[job.serviceType] || Baby;
    const dateVal = job.scheduledAt?.toDate ? job.scheduledAt.toDate() : new Date();
    const isActive = job.status === 'in_progress';

    return (
        <div className={cn(
            "group relative p-6 rounded-[2.5rem] border-2 transition-all duration-700 overflow-hidden",
            isNext || isActive
                ? "bg-primary/5 border-primary shadow-2xl shadow-primary/10" 
                : "bg-card border-border/50 hover:border-primary/30 shadow-sm"
        )}>
            {(isNext || isActive) && (
                <div className="absolute top-0 right-0 px-4 py-1.5 bg-primary text-white text-[9px] font-black italic rounded-bl-2xl shadow-lg uppercase tracking-widest animate-pulse">
                    {isActive ? 'ACTIVE NOW' : 'NEXT UP'}
                </div>
            )}
            
            <div className="flex gap-5 relative z-10">
                <div className={cn(
                    "size-14 rounded-2xl flex items-center justify-center shrink-0 shadow-sm transition-all duration-700 group-hover:scale-110",
                    isNext || isActive ? "bg-primary text-white shadow-primary/20" : "bg-secondary text-primary"
                )}>
                    <Icon size={28} />
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                    <h3 className="font-black text-lg uppercase tracking-tighter text-foreground truncate">
                        {job.serviceType} Mission
                    </h3>
                    <p className="text-[10px] font-bold text-primary flex items-center gap-1.5 uppercase tracking-widest truncate">
                        <MapPin size={12} />
                        {job.address}
                    </p>
                </div>
            </div>

            <div className="mt-6 pt-6 border-t border-border/10 flex items-center justify-between relative z-10">
                <div className="flex items-center gap-2">
                    <Clock size={14} className="text-muted-foreground" />
                    <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                        {format(dateVal, 'p')} • {format(dateVal, 'MMM d')}
                    </span>
                </div>
                
                {isActive ? (
                    <Button 
                        onClick={() => onStatusUpdate(job.id, 'completed')}
                        className="h-10 px-6 bg-primary hover:bg-red-600 text-white font-black rounded-xl text-[9px] uppercase tracking-[0.2em] shadow-lg shadow-primary/20"
                    >
                        Finish Task
                    </Button>
                ) : (
                    <div className="flex gap-2">
                        <Button asChild variant="ghost" size="icon" className="size-10 rounded-xl bg-secondary/50 hover:bg-primary hover:text-white transition-all">
                            <Link href={`/nanny/mission/${job.id}`}>
                                <Navigation size={16} />
                            </Link>
                        </Button>
                        {job.chatId && (
                            <Button asChild variant="ghost" size="icon" className="size-10 rounded-xl bg-secondary/50 hover:bg-primary hover:text-white transition-all">
                                <Link href={`/chat/${job.chatId}`}>
                                    <MessageSquare size={16} />
                                </Link>
                            </Button>
                        )}
                    </div>
                )}
            </div>
            
            <div className="absolute -right-4 -bottom-4 size-24 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
        </div>
    );
};

export default function NannyDashboard() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const firebaseApp = useFirebaseApp();
    const rtdb = firebaseApp ? getDatabase(firebaseApp) : null;
    const router = useRouter();
    const pathname = usePathname();
    const { toast } = useToast();
    const [presenceStopper, setPresenceStopper] = useState<(() => void) | null>(null);
    const [isDark, setIsDark] = useState(false);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'dark';
        setIsDark(theme === 'dark');
    }, []);

    const proRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'handymen', user.uid); // Keep using unified collection name if preferred or standard nannies
    }, [user, firestore]);

    const careRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'nannies', user.uid);
    }, [user, firestore]);

    const walletRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'wallets', user.uid);
    }, [user, firestore]);

    const jobsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(
            collection(firestore, 'nanny_jobs'), 
            where('nannyId', '==', user.uid), 
            where('status', 'in', ['requested', 'accepted', 'in_progress']),
            orderBy('scheduledAt', 'asc'), 
            limit(10)
        );
    }, [user, firestore]);

    const { data: pro, isLoading: isProLoading } = useDoc<NannyProfile>(careRef);
    const { data: wallet, isLoading: isWalletLoading } = useDoc<WalletData>(walletRef);
    const { data: jobs, isLoading: isJobsLoading } = useCollection<Job>(jobsQuery);

    useEffect(() => {
        if (!rtdb || !firestore || !user || !pro) return;
        if (pro.isOnline && !presenceStopper) {
            const { stop } = startRtdbPresence({ rtdb, firestore, userId: user.uid, role: 'nanny' });
            setPresenceStopper(() => stop);
        } else if (!pro.isOnline && presenceStopper) {
            presenceStopper();
            setPresenceStopper(null);
        }
        return () => { if (presenceStopper) presenceStopper(); };
    }, [pro?.isOnline, rtdb, firestore, user, pro]);

    const handleStatusChange = (checked: boolean) => {
        if (!careRef) return;
        updateDoc(careRef, { isOnline: checked, availability: checked ? 'available' : 'offline', updatedAt: serverTimestamp() })
            .then(() => toast({ title: `Care Node: ${checked ? 'ACTIVE' : 'OFFLINE'}` }))
            .catch(e => toast({ variant: 'destructive', title: 'Sync Error', description: e.message }));
    };

    const handleJobStatus = (jobId: string, status: Job['status']) => {
        if (!firestore) return;
        const jobRef = doc(firestore, 'nanny_jobs', jobId);
        updateDoc(jobRef, { status, updatedAt: serverTimestamp() })
            .then(() => {
                toast({ title: "Mission Synchronized", description: `Manifest updated to ${status.toUpperCase()}.` });
                if (status === 'completed') {
                    if (careRef) updateDoc(careRef, { availability: 'available', currentJobId: null });
                }
            });
    };

    if (isUserLoading || isProLoading || isJobsLoading || isWalletLoading) return <LoadingSpinner />;
    if (!pro) return <div className="p-20 text-center uppercase font-black opacity-20">Identity Node Expired</div>;

    const filteredJobs = jobs?.filter(j => j.id !== '_init') || [];
    const activeJobs = filteredJobs.filter(j => j.status === 'in_progress');
    const upcomingJobs = filteredJobs.filter(j => j.status === 'requested' || j.status === 'accepted');

    return (
        <div className={cn("flex min-h-screen font-display text-foreground selection:bg-primary selection:text-white", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>
            
            <aside className="hidden lg:flex w-72 flex-col bg-secondary/30 border-r border-border/50 sticky top-0 h-screen p-6">
                <div className="flex items-center gap-3 mb-12" onClick={() => router.push('/nanny/dashboard')}>
                    <div className="size-10 bg-primary rounded-xl flex items-center justify-center shadow-lg shadow-primary/20 cursor-pointer">
                        <span className="text-white font-black italic text-2xl">E</span>
                    </div>
                    <span className="text-xl font-black tracking-tighter uppercase cursor-pointer">LyftCare Pro</span>
                </div>

                <nav className="flex-1 space-y-2">
                    {[
                        { icon: LayoutDashboard, label: 'Overview', active: pathname === '/nanny/dashboard', href: '/nanny/dashboard' },
                        { icon: TrendingUp, label: 'Care Analytics', active: pathname === '/nanny/insights', href: '/nanny/insights' },
                        { icon: History, label: 'Mission Ledger', active: pathname === '/nanny/history', href: '/nanny/history' },
                        { icon: Wallet, label: 'Earnings', active: pathname === '/nanny/wallet', href: '/nanny/wallet' },
                        { icon: Settings, label: 'Identity', active: pathname === '/nanny/profile', href: '/nanny/profile' },
                    ].map(item => (
                        <Link key={item.label} href={item.href} className={cn(
                            "w-full flex items-center gap-4 px-4 h-12 rounded-xl font-bold uppercase tracking-[0.2em] text-[10px] transition-all",
                            item.active ? "bg-primary text-white shadow-lg shadow-primary/20" : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                        )}>
                            <item.icon size={16} />
                            {item.label}
                        </Link>
                    ))}
                </nav>
            </aside>

            <main className="flex-1 flex flex-col relative overflow-x-hidden pb-32">
                
                <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <Link href="/nanny/profile" className="relative group active:scale-95 transition-transform">
                            <div className="size-12 rounded-2xl p-0.5 border-2 border-primary/20 group-hover:border-primary transition-all overflow-hidden shadow-xl">
                                <Avatar className="size-full rounded-xl">
                                    <AvatarImage src={pro.profileImageUrl || ''} className="object-cover" />
                                    <AvatarFallback className="font-black bg-secondary text-primary">{pro.firstName[0]}</AvatarFallback>
                                </Avatar>
                            </div>
                            <div className={cn("absolute -bottom-1 -right-1 size-4 rounded-full border-2 border-background", pro.isOnline ? "bg-green-500" : "bg-slate-500")}></div>
                        </Link>
                        <div className="flex flex-col">
                            <span className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.3em] opacity-60">Verified {pro.serviceType || 'Care'} Partner</span>
                            <h1 className="text-lg font-black uppercase tracking-tighter leading-none">Hello, {pro.firstName}</h1>
                        </div>
                    </div>

                    <div className="flex items-center gap-4">
                        <div className="hidden sm:flex items-center gap-3 bg-secondary/50 px-4 py-2 rounded-2xl border border-border/50 shadow-inner">
                            <span className="text-[10px] font-black uppercase tracking-widest text-foreground">{pro.isOnline ? 'Active Now' : 'Offline'}</span>
                            <Switch checked={pro.isOnline} onCheckedChange={handleStatusChange} />
                        </div>
                        <Button variant="ghost" size="icon" className="relative size-11 rounded-2xl bg-secondary/50 hover:bg-secondary">
                            <Bell size={20} />
                            <span className="absolute top-2.5 right-2.5 size-2 bg-primary rounded-full animate-pulse border-2 border-background"></span>
                        </Button>
                    </div>
                </header>

                <div className="p-6 md:p-10 lg:p-12 space-y-12 max-w-5xl mx-auto w-full">
                    
                    <section className="animate-in fade-in slide-in-from-bottom-4 duration-1000">
                        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
                            <Card className="md:col-span-8 p-8 rounded-[2.5rem] bg-gradient-to-br from-primary to-red-900 text-white shadow-2xl shadow-primary/30 relative overflow-hidden group">
                                <div className="absolute -right-4 -bottom-4 opacity-10 transition-transform group-hover:scale-110 [transition-duration:2000ms]">
                                    <Zap size={240} className="stroke-[3px]" />
                                </div>
                                <div className="relative z-10 flex flex-col h-full justify-between gap-8">
                                    <div className="flex justify-between items-start">
                                        <div className="space-y-1">
                                            <p className="text-white/40 text-[10px] font-black uppercase tracking-[0.4em] opacity-60">Daily Settlement</p>
                                            <h2 className="text-5xl md:text-6xl font-black tracking-tighter leading-none">₣{wallet?.balance?.toLocaleString() || '0.00'}</h2>
                                        </div>
                                        <div className="size-14 rounded-2xl bg-white/20 backdrop-blur-xl flex items-center justify-center border border-white/10 shadow-xl">
                                            <Wallet size={28} />
                                        </div>
                                    </div>
                                    <Button variant="secondary" className="w-fit h-12 px-8 rounded-xl bg-white text-primary font-black uppercase tracking-widest text-[10px] shadow-xl active:scale-95 transition-all" asChild>
                                        <Link href="/nanny/wallet">Executive Cash-Out <ArrowRight size={14} className="ml-2" /></Link>
                                    </Button>
                                </div>
                            </Card>
                            
                            <div className="md:col-span-4 grid grid-cols-1 gap-6">
                                <Link href="/nanny/history" className="group p-6 rounded-[2.5rem] bg-card border border-border/50 shadow-sm flex items-center gap-5 hover:border-primary/30 transition-all active:scale-[0.98]">
                                    <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary transition-all group-hover:bg-primary group-hover:text-white">
                                        <LayoutGrid size={24} />
                                    </div>
                                    <div>
                                        <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest opacity-60">History</p>
                                        <p className="text-2xl font-black tracking-tighter">{pro.jobsCompleted || 0}</p>
                                    </div>
                                </Link>
                                <Link href="/nanny/insights" className="group p-6 rounded-[2.5rem] bg-card border border-border/50 shadow-sm flex items-center gap-5 hover:border-primary/30 transition-all active:scale-[0.98]">
                                    <div className="size-12 rounded-2xl bg-emerald-500/10 flex items-center justify-center text-emerald-600 transition-all group-hover:bg-emerald-500 group-hover:text-white">
                                        <Star size={24} className="fill-current" />
                                    </div>
                                    <div>
                                        <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest opacity-60">Insights</p>
                                        <p className="text-2xl font-black tracking-tighter">{pro.rating?.toFixed(1) || '5.0'}</p>
                                    </div>
                                </Link>
                            </div>
                        </div>
                    </section>

                    <section className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-1000 delay-200">
                        <div className="flex items-center justify-between px-1">
                            <div className="flex flex-col">
                                <h3 className="text-2xl font-black uppercase tracking-tighter text-foreground leading-none">Schedule Hub</h3>
                                <p className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.2em] opacity-60">Live Mission Queue</p>
                            </div>
                            <Button variant="link" className="text-[10px] font-black text-primary uppercase tracking-[0.2em] h-auto p-0 hover:no-underline" asChild>
                                <Link href="/nanny/history">Full Ledger <ChevronRight size={12} className="ml-1" /></Link>
                            </Button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
                            <div className="space-y-6">
                                {activeJobs.length > 0 && activeJobs.map(job => (
                                    <JobCard key={job.id} job={job} onStatusUpdate={handleJobStatus} />
                                ))}
                                {upcomingJobs.map(job => (
                                    <JobCard key={job.id} job={job} onStatusUpdate={handleJobStatus} isNext={upcomingJobs.indexOf(job) === 0} />
                                ))}
                                {filteredJobs.length === 0 && (
                                    <div className="py-32 text-center flex flex-col items-center gap-6 opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[3rem]">
                                        <Baby size={64} className="text-muted-foreground mb-2" />
                                        <div className="space-y-2">
                                            <h3 className="text-2xl font-black uppercase tracking-tighter">Terminal Passive</h3>
                                            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest max-w-[200px] mx-auto leading-relaxed">
                                                Scanning for nearby care missions...
                                            </p>
                                        </div>
                                    </div>
                                )}
                            </div>
                            
                            <div className="hidden md:block sticky top-32 space-y-8">
                                <div className="space-y-4">
                                    <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Geospatial Intelligence</h4>
                                    <div className="h-80 w-full rounded-[3rem] overflow-hidden border border-border/50 relative shadow-2xl group cursor-crosshair bg-secondary/30">
                                        <div className="absolute inset-0 grayscale dark:invert opacity-20 transition-all duration-1000 group-hover:opacity-40 group-hover:scale-110">
                                            <div className="w-full h-full bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-primary/20 via-transparent to-transparent"></div>
                                        </div>
                                        
                                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center">
                                            <div className="size-4 rounded-full bg-primary animate-ping opacity-75"></div>
                                            <div className="size-3 rounded-full bg-primary border-2 border-background shadow-lg"></div>
                                            <div className="mt-2 bg-background/90 backdrop-blur-md px-3 py-1 rounded-xl border border-border/50 shadow-xl">
                                                <span className="text-[10px] font-black uppercase tracking-widest">Active Site</span>
                                            </div>
                                        </div>

                                        <div className="absolute bottom-6 left-6 right-6 z-20">
                                            <div className="p-4 rounded-2xl bg-background/80 backdrop-blur-xl border border-border/50 flex items-center justify-between shadow-2xl">
                                                <div className="flex items-center gap-3">
                                                    <div className="size-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                                                        <Navigation size={16}/>
                                                    </div>
                                                    <span className="text-[10px] font-black uppercase tracking-widest">GPS Node Active</span>
                                                </div>
                                                <Badge className="bg-green-500/10 text-green-500 border-none font-black text-[8px] animate-pulse">Live Tracking</Badge>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 text-center space-y-4 shadow-inner">
                                    <div className={cn("size-12 rounded-xl mx-auto flex items-center justify-center border border-border/50 text-primary shadow-sm", isDark ? "bg-[#1a1a1a]" : "bg-white")}>
                                        <ShieldCheck size={24} />
                                    </div>
                                    <h4 className="text-sm font-black uppercase tracking-widest text-foreground">Protocol Synchronized</h4>
                                    <p className="text-[10px] text-muted-foreground font-medium px-4 leading-relaxed uppercase tracking-widest opacity-60">
                                        Identity and mission records are protected by the national security core. Node AM-04 verified.
                                    </p>
                                </div>
                            </div>
                        </div>
                    </section>
                </div>
            </main>

            <NannyNav />
        </div>
    );
}
