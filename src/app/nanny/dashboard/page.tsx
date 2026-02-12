
'use client';

/**
 * @fileOverview LyftCare Professional Terminal.
 * Synchronized with the Horizon Global Presence and Mission Clusters.
 * 
 * - Dual-Pane Responsive Architecture.
 * - RTDB Presence Monitoring.
 * - Real-time Mission Manifest.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useUser, useDoc, useFirestore, useMemoFirebase, useFirebaseApp, useCollection } from '@/firebase';
import { collection, query, where, orderBy, limit, doc, updateDoc, serverTimestamp, getDoc } from 'firebase/firestore';
import { getDatabase, ref, onValue, off } from 'firebase/database';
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
    QrCode
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format, formatDistanceToNow } from 'date-fns';
import Link from 'next/link';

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

type Job = {
    id: string;
    userId: string;
    serviceType: string;
    address: string;
    status: 'requested' | 'accepted' | 'in_progress' | 'completed' | 'cancelled';
    scheduledAt: any;
    totalCost: number;
    createdAt: any;
};

const serviceIcons: Record<string, any> = {
    nanny: Baby,
    cleaning: Sparkles,
    both: ShieldCheck,
};

const JobCard = ({ job, onStatusUpdate }: { job: Job, onStatusUpdate: (id: string, s: Job['status']) => void }) => {
    const Icon = serviceIcons[job.serviceType] || Baby;
    const dateVal = job.scheduledAt?.toDate ? job.scheduledAt.toDate() : new Date();
    const isActive = job.status === 'in_progress';

    return (
        <div className={cn(
            "group relative p-6 rounded-[2.5rem] border-2 transition-all duration-700 overflow-hidden",
            isActive 
                ? "bg-primary/5 border-primary shadow-2xl shadow-primary/10" 
                : "bg-card border-border/50 hover:border-primary/30 shadow-sm"
        )}>
            <div className="flex justify-between items-start mb-6">
                <div className="flex items-center gap-2">
                    <Badge variant={isActive ? "default" : "secondary"} className={cn(
                        "text-[9px] font-black uppercase tracking-widest px-3 h-6",
                        isActive ? "bg-primary animate-pulse" : "bg-secondary text-muted-foreground"
                    )}>
                        {job.status.replace('_', ' ')}
                    </Badge>
                    {isActive && <span className="text-[10px] font-bold text-primary italic opacity-60">Started 22m ago</span>}
                </div>
                {!isActive && <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest opacity-40">2.4 km away</p>}
            </div>
            
            <div className="flex gap-5 relative z-10">
                <div className={cn(
                    "size-14 rounded-2xl flex items-center justify-center shrink-0 shadow-sm transition-all duration-700 group-hover:scale-110",
                    isActive ? "bg-primary text-white shadow-primary/20" : "bg-secondary text-primary"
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
                        {format(dateVal, 'p')} — {format(addHours(dateVal, 3), 'p')}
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
                        <Button variant="ghost" size="icon" className="size-10 rounded-xl bg-secondary/50 hover:bg-primary hover:text-white transition-all">
                            <Navigation size={16} />
                        </Button>
                        <Button variant="ghost" size="icon" className="size-10 rounded-xl bg-secondary/50 hover:bg-primary hover:text-white transition-all">
                            <MessageSquare size={16} />
                        </Button>
                    </div>
                )}
            </div>
            
            <div className="absolute -right-4 -bottom-4 size-24 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
        </div>
    );
};

function addHours(date: Date, h: number) {
    const d = new Date(date);
    d.setHours(d.getHours() + h);
    return d;
}

export default function NannyDashboard() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const firebaseApp = useFirebaseApp();
    const rtdb = firebaseApp ? getDatabase(firebaseApp) : null;
    const router = useRouter();
    const pathname = usePathname();
    const { toast } = useToast();
    const [presenceStopper, setPresenceStopper] = useState<(() => void) | null>(null);

    const proRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'nannies', user.uid);
    }, [user, firestore]);

    const jobsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(
            collection(firestore, 'nanny_jobs'), 
            where('nannyId', '==', user.uid), 
            orderBy('scheduledAt', 'asc'), 
            limit(10)
        );
    }, [user, firestore]);

    const { data: pro, isLoading: isProLoading } = useDoc<NannyProfile>(proRef);
    const { data: jobs, isLoading: isJobsLoading } = useCollection<Job>(jobsQuery);

    // Presence & Node Sync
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
    }, [pro?.isOnline, rtdb, firestore, user]);

    const handleStatusChange = (checked: boolean) => {
        if (!proRef) return;
        updateDoc(proRef, { isOnline: checked, availability: checked ? 'available' : 'offline', updatedAt: serverTimestamp() })
            .then(() => toast({ title: `Care Node: ${checked ? 'ACTIVE' : 'OFFLINE'}` }))
            .catch(e => toast({ variant: 'destructive', title: 'Sync Error', description: e.message }));
    };

    const handleJobStatus = (jobId: string, status: Job['status']) => {
        if (!firestore) return;
        const jobRef = doc(firestore, 'nanny_jobs', jobId);
        updateDoc(jobRef, { status, updatedAt: serverTimestamp() })
            .then(() => toast({ title: "Mission Synchronized", description: `Manifest updated to ${status.toUpperCase()}.` }));
    };

    if (isUserLoading || isProLoading || isJobsLoading) return <LoadingSpinner />;
    if (!pro) return <div className="p-20 text-center uppercase font-black opacity-20">Identity Node Expired</div>;

    const filteredJobs = jobs?.filter(j => j.id !== '_init') || [];
    const activeJobs = filteredJobs.filter(j => j.status === 'in_progress');
    const upcomingJobs = filteredJobs.filter(j => j.status === 'requested' || j.status === 'accepted');

    return (
        <div className="flex min-h-screen bg-background font-display text-foreground selection:bg-primary selection:text-white">
            
            {/* Desktop Navigation Node */}
            <aside className="hidden lg:flex w-72 flex-col bg-secondary/30 border-r border-border/50 sticky top-0 h-screen p-6">
                <div className="flex items-center gap-3 mb-12" onClick={() => router.push('/dashboard')}>
                    <div className="size-10 bg-primary rounded-xl flex items-center justify-center shadow-lg shadow-primary/20 cursor-pointer">
                        <span className="text-white font-black italic text-2xl">E</span>
                    </div>
                    <span className="text-xl font-black tracking-tighter uppercase cursor-pointer">CareHub Pro</span>
                </div>

                <nav className="flex-1 space-y-2">
                    {[
                        { icon: LayoutDashboard, label: 'Dashboard', active: pathname === '/nanny/dashboard', href: '/nanny/dashboard' },
                        { icon: Calendar, label: 'Manifest', active: false, href: '#' },
                        { icon: Wallet, label: 'Ledger', active: false, href: '#' },
                        { icon: Activity, label: 'Analytics', active: false, href: '#' },
                        { icon: Settings, label: 'Node Config', active: false, href: '/profile' },
                    ].map(item => (
                        <Link key={item.label} href={item.href} className={cn(
                            "w-full flex items-center gap-4 px-4 h-12 rounded-xl font-black uppercase tracking-[0.2em] text-[10px] transition-all",
                            item.active ? "bg-primary text-white shadow-lg shadow-primary/20" : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                        )}>
                            <item.icon size={16} />
                            {item.label}
                        </Link>
                    ))}
                </nav>
            </aside>

            <main className="flex-1 flex flex-col relative overflow-x-hidden pb-32">
                
                {/* Global Header Protocol */}
                <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <div className="relative group active:scale-95 transition-transform">
                            <div className="size-12 rounded-2xl p-0.5 border-2 border-primary/20 group-hover:border-primary transition-all overflow-hidden shadow-xl">
                                <Avatar className="size-full rounded-xl">
                                    <AvatarImage src={pro.profileImageUrl || ''} className="object-cover" />
                                    <AvatarFallback className="font-black bg-secondary text-primary">{pro.firstName[0]}</AvatarFallback>
                                </Avatar>
                            </div>
                            <div className={cn("absolute -bottom-1 -right-1 size-4 rounded-full border-2 border-background", pro.isOnline ? "bg-green-500" : "bg-slate-500")}></div>
                        </div>
                        <div className="flex flex-col">
                            <span className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.3em] opacity-60">Verified Partner</span>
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
                    
                    {/* Integrated Financial Node */}
                    <section className="animate-in fade-in slide-in-from-bottom-4 duration-1000">
                        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
                            <div className="md:col-span-8 p-8 rounded-[2.5rem] bg-gradient-to-br from-primary to-red-900 text-white shadow-2xl shadow-primary/30 relative overflow-hidden group">
                                <div className="absolute -right-4 -bottom-4 opacity-10 transition-transform group-hover:scale-110 duration-[2000ms]">
                                    <Zap size={240} className="stroke-[3px]" />
                                </div>
                                <div className="relative z-10 flex flex-col h-full justify-between gap-8">
                                    <div className="flex justify-between items-start">
                                        <div className="space-y-1">
                                            <p className="text-[10px] font-black uppercase tracking-[0.4em] opacity-60">Daily Settlement</p>
                                            <h2 className="text-5xl md:text-6xl font-black tracking-tighter leading-none">₣450.00</h2>
                                        </div>
                                        <div className="size-14 rounded-2xl bg-white/20 backdrop-blur-xl flex items-center justify-center border border-white/10 shadow-xl">
                                            <Wallet size={28} />
                                        </div>
                                    </div>
                                    <Button variant="secondary" className="w-fit h-12 px-8 rounded-xl bg-white text-primary font-black uppercase tracking-widest text-[10px] shadow-2xl active:scale-95 transition-all">
                                        Executive Cash-Out <ArrowRight size={14} className="ml-2" />
                                    </Button>
                                </div>
                            </div>
                            
                            <div className="md:col-span-4 grid grid-cols-1 gap-6">
                                <div className="p-6 rounded-[2.5rem] bg-card border border-border/50 shadow-sm flex items-center gap-5 group hover:border-primary/30 transition-all active:scale-[0.98]">
                                    <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary transition-all group-hover:bg-primary group-hover:text-white">
                                        <LayoutGrid size={24} />
                                    </div>
                                    <div>
                                        <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest opacity-60">Total Tasks</p>
                                        <p className="text-2xl font-black tracking-tighter">08</p>
                                    </div>
                                </div>
                                <div className="p-6 rounded-[2.5rem] bg-card border border-border/50 shadow-sm flex items-center gap-5 group hover:border-primary/30 transition-all active:scale-[0.98]">
                                    <div className="size-12 rounded-2xl bg-emerald-500/10 flex items-center justify-center text-emerald-600 transition-all group-hover:bg-emerald-500 group-hover:text-white">
                                        <Star size={24} className="fill-current" />
                                    </div>
                                    <div>
                                        <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest opacity-60">Hub Score</p>
                                        <p className="text-2xl font-black tracking-tighter">4.98</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </section>

                    {/* Mission Terminal */}
                    <section className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-1000 delay-200">
                        <div className="flex items-center justify-between px-1">
                            <div className="flex flex-col">
                                <h3 className="text-2xl font-black uppercase tracking-tighter text-foreground leading-none">Schedule Hub</h3>
                                <p className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.2em] opacity-60">Live Mission Queue</p>
                            </div>
                            <Button variant="link" className="text-[10px] font-black text-primary uppercase tracking-[0.2em] h-auto p-0 hover:no-underline">
                                Full History <ChevronRight size={12} className="ml-1" />
                            </Button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
                            <div className="space-y-6">
                                {activeJobs.length > 0 && activeJobs.map(job => (
                                    <JobCard key={job.id} job={job} onStatusUpdate={handleJobStatus} />
                                ))}
                                {upcomingJobs.map(job => (
                                    <JobCard key={job.id} job={job} onStatusUpdate={handleJobStatus} />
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

                                <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 text-center space-y-4">
                                    <div className="size-12 rounded-xl bg-background mx-auto flex items-center justify-center border border-border/50 text-primary shadow-sm">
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

            {/* Mobile Ergonomic Navigation */}
            <nav className="lg:hidden fixed bottom-6 left-6 right-6 z-50 bg-background/80 backdrop-blur-2xl border border-white/10 rounded-[2.5rem] shadow-2xl shadow-black/50 p-2 flex items-center justify-around h-20">
                <Link href="/nanny/dashboard" className="flex-1 flex flex-col items-center justify-center gap-1.5 text-primary scale-110">
                    <LayoutDashboard size={20} className="stroke-[2.5px] bg-primary/10 p-1.5 rounded-lg size-8" />
                    <span className="text-[8px] font-black uppercase tracking-[0.2em]">Hub</span>
                </Link>
                <button className="flex-1 flex flex-col items-center justify-center gap-1 opacity-40 hover:opacity-100 transition-opacity">
                    <Calendar size={20} />
                    <span className="text-[8px] font-black uppercase tracking-[0.2em]">Agenda</span>
                </button>
                
                <div className="relative -top-10 group">
                    <div className="absolute inset-0 bg-primary/40 rounded-full blur-2xl group-hover:bg-primary/60 transition-all duration-500"></div>
                    <button className="relative bg-primary text-white rounded-[1.5rem] size-16 flex items-center justify-center shadow-2xl shadow-primary/40 border-4 border-background active:scale-90 transition-transform">
                        <Plus size={28} />
                    </button>
                </div>

                <button className="flex-1 flex flex-col items-center justify-center gap-1 opacity-40 hover:opacity-100 transition-opacity">
                    <Wallet size={20} />
                    <span className="text-[8px] font-black uppercase tracking-[0.2em]">Ledger</span>
                </button>
                <Link href="/profile" className="flex-1 flex flex-col items-center justify-center gap-1 opacity-40 hover:opacity-100 transition-opacity">
                    <Settings size={20} />
                    <span className="text-[8px] font-black uppercase tracking-[0.2em]">Config</span>
                </Link>
            </nav>

            <div className="lg:hidden fixed bottom-1.5 left-1/2 -translate-x-1/2 w-32 h-1 bg-black/20 dark:bg-white/20 rounded-full z-[60]"></div>
        </div>
    );
}
