'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useUser, useDoc, useFirestore, useMemoFirebase, useFirebaseApp, useCollection } from '@/firebase';
import { collection, query, where, orderBy, limit, doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { getDatabase, ref } from 'firebase/database';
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
    Wrench, 
    Clock, 
    Activity, 
    Wallet, 
    ChevronRight, 
    ArrowRight, 
    Navigation, 
    Bolt, 
    Hammer, 
    Paintbrush,
    CheckCircle2,
    Calendar,
    LayoutGrid,
    Settings,
    Plus,
    Scissors,
    Sparkles,
    User,
    TrendingUp,
    Maximize,
    ShieldCheck,
    MessageSquare
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format, formatDistanceToNow } from 'date-fns';
import Link from 'next/link';

type HandymanProfile = {
    id: string;
    firstName: string;
    lastName: string;
    specialty: string;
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
    category: string;
    description: string;
    address: string;
    status: 'requested' | 'accepted' | 'in_progress' | 'completed' | 'cancelled';
    scheduledAt: any;
    estimatedCost: number;
    chatId?: string;
};

const categoryIcons: Record<string, any> = {
    plumbing: Wrench,
    electrical: Bolt,
    carpentry: Hammer,
    repair: Wrench,
    painting: Paintbrush,
    barber: Scissors,
    nailtech: Sparkles,
    hairstylist: User,
    tailor: Scissors,
    mechanic: Wrench,
};

const JobCard = ({ job, isNext = false }: { job: Job, isNext?: boolean }) => {
    const Icon = categoryIcons[job.category] || Wrench;
    const dateVal = job.scheduledAt?.toDate ? job.scheduledAt.toDate() : new Date(job.scheduledAt);

    return (
        <div className={cn(
            "group relative p-6 rounded-[2.5rem] border-2 transition-all duration-700 overflow-hidden",
            isNext 
                ? "bg-primary/5 border-primary shadow-2xl shadow-primary/10" 
                : "bg-card border-border/50 hover:border-primary/30 shadow-sm"
        )}>
            {isNext && (
                <div className="absolute top-0 right-0 px-4 py-1.5 bg-primary text-white text-[9px] font-black italic rounded-bl-2xl shadow-lg uppercase tracking-widest animate-pulse">
                    Next Up
                </div>
            )}
            
            <div className="flex gap-5 relative z-10">
                <div className={cn(
                    "size-14 rounded-2xl flex items-center justify-center shrink-0 shadow-sm transition-all duration-700 group-hover:scale-110",
                    isNext ? "bg-primary text-white" : "bg-secondary text-primary"
                )}>
                    <Icon size={28} />
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                    <h3 className="font-black text-lg uppercase tracking-tighter text-foreground truncate">
                        {job.category} Mission
                    </h3>
                    <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest flex items-center gap-1.5">
                        <Clock size={12} className="text-primary" />
                        {format(dateVal, 'p')} • {format(dateVal, 'MMM d')}
                    </p>
                    <p className="text-[10px] font-bold text-primary flex items-center gap-1.5 pt-1 uppercase tracking-widest truncate">
                        <MapPin size={12} />
                        {job.address}
                    </p>
                </div>
                {!isNext && (
                    <div className="text-right flex flex-col justify-center">
                        <p className="text-lg font-black text-foreground">₣{job.estimatedCost.toLocaleString()}</p>
                        <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest opacity-60">Est. Earning</span>
                    </div>
                )}
            </div>

            {isNext && (
                <div className="mt-6 flex gap-3 relative z-10">
                    <Button className="flex-1 h-14 bg-primary hover:bg-red-600 text-white font-black rounded-2xl text-[10px] uppercase tracking-[0.2em] shadow-xl shadow-primary/30 group/btn">
                        Start Service
                        <ArrowRight size={14} className="ml-2 transition-transform group-hover/btn:translate-x-1" />
                    </Button>
                    {job.chatId && (
                        <Button asChild variant="outline" size="icon" className="size-14 rounded-2xl border-border bg-secondary/50 hover:bg-secondary transition-all">
                            <Link href={`/chat/${job.chatId}`}>
                                <MessageSquare size={20} className="text-primary" />
                            </Link>
                        </Button>
                    )}
                </div>
            )}
            
            <div className="absolute -right-4 -bottom-4 size-24 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
        </div>
    );
};

export default function HandymanDashboard() {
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
        return doc(firestore, 'handymen', user.uid);
    }, [user, firestore]);

    const walletRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'wallets', user.uid);
    }, [user, firestore]);

    const jobsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(
            collection(firestore, 'handyman_jobs'), 
            where('handymanId', '==', user.uid), 
            where('status', 'in', ['requested', 'accepted', 'in_progress']),
            orderBy('scheduledAt', 'asc'), 
            limit(10)
        );
    }, [user, firestore]);

    const { data: pro, isLoading: isProLoading } = useDoc<HandymanProfile>(proRef);
    const { data: wallet, isLoading: isWalletLoading } = useDoc<WalletData>(walletRef);
    const { data: jobs, isLoading: isJobsLoading } = useCollection<Job>(jobsQuery);

    // Presence Logic Sync
    useEffect(() => {
        if (!rtdb || !firestore || !user || !pro) return;
        if (pro.isOnline && !presenceStopper) {
            const { stop } = startRtdbPresence({ rtdb, firestore, userId: user.uid, role: 'handyman' });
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
            .then(() => toast({ title: `Hub Status: ${checked ? 'ONLINE' : 'OFFLINE'}` }))
            .catch(e => toast({ variant: 'destructive', title: 'Sync Error', description: e.message }));
    };

    if (isUserLoading || isProLoading || isJobsLoading || isWalletLoading) return <LoadingSpinner />;
    if (!pro) return <div className="p-20 text-center uppercase font-black opacity-20">Identity Severed</div>;

    const filteredJobs = jobs?.filter(j => j.id !== '_init') || [];
    const nextJob = filteredJobs[0];
    const otherJobs = filteredJobs.slice(1);

    return (
        <div className="flex min-h-screen bg-background font-display text-foreground selection:bg-primary selection:text-white">
            
            {/* Desktop Sidebar Navigation */}
            <aside className="hidden lg:flex w-72 flex-col bg-secondary/30 border-r border-border/50 sticky top-0 h-screen p-6">
                <div className="flex items-center gap-3 mb-12" onClick={() => router.push('/dashboard')}>
                    <div className="size-10 bg-primary rounded-xl flex items-center justify-center shadow-lg shadow-primary/20 cursor-pointer">
                        <span className="text-white font-black italic text-2xl">E</span>
                    </div>
                    <span className="text-xl font-black tracking-tighter uppercase cursor-pointer">FixHub Pro</span>
                </div>

                <nav className="flex-1 space-y-2">
                    {[
                        { icon: LayoutGrid, label: 'Overview', active: true, href: '/handyman/dashboard' },
                        { icon: Calendar, label: 'Schedule', active: false, href: '#' },
                        { icon: Wallet, label: 'Earnings', active: false, href: '#' },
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
                
                {/* Header Interface */}
                <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <div className="relative group active:scale-95 transition-transform">
                            <div className="size-12 rounded-2xl p-0.5 border-2 border-primary/20 group-hover:border-primary transition-all overflow-hidden">
                                <Avatar className="size-full rounded-xl">
                                    <AvatarImage src={pro.profileImageUrl || ''} className="object-cover" />
                                    <AvatarFallback className="font-black bg-secondary text-primary">{pro.firstName[0]}</AvatarFallback>
                                </Avatar>
                            </div>
                            <div className={cn("absolute -bottom-1 -right-1 size-4 rounded-full border-2 border-background", pro.isOnline ? "bg-green-500" : "bg-slate-500")}></div>
                        </div>
                        <div className="flex flex-col">
                            <span className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.3em] opacity-60">Verified Technician</span>
                            <h1 className="text-lg font-black uppercase tracking-tighter leading-none">{pro.firstName} {pro.lastName[0]}.</h1>
                        </div>
                    </div>

                    <div className="flex items-center gap-4">
                        <div className="hidden sm:flex items-center gap-3 bg-secondary/50 px-4 py-2 rounded-2xl border border-border/50 shadow-inner">
                            <span className="text-[10px] font-black uppercase tracking-widest text-foreground">{pro.isOnline ? 'Active' : 'Offline'}</span>
                            <Switch checked={pro.isOnline} onCheckedChange={handleStatusChange} className="data-[state=checked]:bg-green-500" />
                        </div>
                        <Button variant="ghost" size="icon" className="relative size-11 rounded-2xl bg-secondary/50 hover:bg-secondary">
                            <Bell size={20} />
                            <span className="absolute top-2.5 right-2.5 size-2 bg-primary rounded-full animate-pulse border-2 border-background"></span>
                        </Button>
                    </div>
                </header>

                <div className="p-6 md:p-10 lg:p-12 space-y-12 max-w-5xl mx-auto w-full">
                    
                    {/* Performance Metrics */}
                    <section className="animate-in fade-in slide-in-from-bottom-4 duration-700">
                        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
                            <div className="md:col-span-8 p-8 rounded-[2.5rem] bg-primary text-white shadow-2xl shadow-primary/20 relative overflow-hidden group">
                                <div className="absolute top-0 right-0 p-10 opacity-10 rotate-12 transition-transform group-hover:rotate-0 duration-1000">
                                    <TrendingUp size={200} />
                                </div>
                                <div className="relative z-10 space-y-8">
                                    <div>
                                        <p className="text-[10px] font-black uppercase tracking-[0.4em] opacity-60 mb-2">Current Liquid Assets</p>
                                        <h2 className="text-5xl md:text-6xl font-black tracking-tighter">₣{wallet?.balance?.toLocaleString() || '0.00'}</h2>
                                    </div>
                                    <div className="flex flex-wrap gap-8">
                                        <div>
                                            <p className="text-[9px] font-black uppercase tracking-widest opacity-60 mb-1">Missions</p>
                                            <p className="text-2xl font-black leading-none">{pro.jobsCompleted || 0}</p>
                                        </div>
                                        <div className="w-px h-8 bg-white/20"></div>
                                        <div>
                                            <p className="text-[9px] font-black uppercase tracking-widest opacity-60 mb-1">Star Points</p>
                                            <p className="text-2xl font-black leading-none">{wallet?.points || 0}</p>
                                        </div>
                                        <Button variant="secondary" className="ml-auto h-12 px-6 rounded-xl bg-white text-primary font-black uppercase tracking-widest text-[10px] shadow-xl active:scale-[0.98] transition-all">
                                            Execute Cashout
                                        </Button>
                                    </div>
                                </div>
                            </div>
                            <div className="md:col-span-4 grid grid-cols-1 gap-6">
                                <div className="p-6 rounded-[2.5rem] bg-card border border-border/50 shadow-sm flex flex-col justify-between group hover:border-primary/30 transition-all">
                                    <div className="flex justify-between items-start">
                                        <div className="size-10 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-500 group-hover:bg-amber-500 group-hover:text-white transition-all">
                                            <Star size={20} className="fill-current" />
                                        </div>
                                        <Badge className="bg-green-500/10 text-green-400 border-none font-black text-[8px]">+2.1%</Badge>
                                    </div>
                                    <div>
                                        <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Global Score</p>
                                        <p className="text-3xl font-black tracking-tighter">{pro.rating?.toFixed(1) || '5.0'}</p>
                                    </div>
                                </div>
                                <div className="p-6 rounded-[2.5rem] bg-card border border-border/50 shadow-sm flex flex-col justify-between group hover:border-primary/30 transition-all">
                                    <div className="flex justify-between items-start">
                                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all">
                                            <Activity size={20} />
                                        </div>
                                        <div className="size-2 rounded-full bg-green-500 animate-pulse"></div>
                                    </div>
                                    <div>
                                        <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Node Latency</p>
                                        <p className="text-3xl font-black tracking-tighter">Live</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </section>

                    {/* Mission Terminal */}
                    <section className="space-y-8">
                        <div className="flex items-center justify-between px-1">
                            <div className="flex flex-col">
                                <h3 className="text-2xl font-black uppercase tracking-tighter text-foreground">Mission Manifest</h3>
                                <p className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.2em] opacity-60">Priority Deployment Queue</p>
                            </div>
                            <Badge variant="outline" className="h-8 px-4 rounded-xl border-primary/20 text-primary font-black uppercase tracking-widest text-[9px] bg-primary/5">
                                {filteredJobs.length} Active Nodes
                            </Badge>
                        </div>

                        {nextJob ? (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
                                <div className="space-y-6">
                                    <JobCard job={nextJob} isNext={true} />
                                    {otherJobs.map(job => (
                                        <JobCard key={job.id} job={job} />
                                    ))}
                                </div>
                                
                                <div className="hidden md:block sticky top-32 space-y-8">
                                    <div className="h-80 w-full rounded-[3rem] overflow-hidden border border-border/50 relative shadow-2xl group cursor-crosshair bg-secondary/30">
                                        <div className="absolute inset-0 bg-gradient-to-br from-background/40 via-transparent to-background/20 z-10 pointer-events-none"></div>
                                        {/* Mock Map Visual */}
                                        <div className="absolute inset-0 grayscale dark:invert opacity-20 transition-all duration-1000 group-hover:opacity-40 group-hover:scale-110">
                                            <div className="w-full h-full bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-primary/20 via-transparent to-transparent"></div>
                                        </div>
                                        
                                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center">
                                            <div className="size-4 rounded-full bg-primary animate-ping opacity-75"></div>
                                            <div className="size-3 rounded-full bg-primary border-2 border-background shadow-lg"></div>
                                            <div className="mt-2 bg-background/90 backdrop-blur-md px-3 py-1 rounded-xl border border-border/50 shadow-xl">
                                                <span className="text-[10px] font-black uppercase tracking-widest">Target Site</span>
                                            </div>
                                        </div>

                                        <div className="absolute bottom-6 left-6 right-6 z-20">
                                            <div className="p-4 rounded-2xl bg-background/80 backdrop-blur-xl border border-border/50 flex items-center justify-between shadow-2xl">
                                                <div className="flex items-center gap-3">
                                                    <div className="size-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary"><Navigation size={16}/></div>
                                                    <span className="text-[10px] font-black uppercase tracking-widest">GPS Node Active</span>
                                                </div>
                                                <Button size="sm" variant="ghost" className="h-8 rounded-lg hover:bg-primary hover:text-white transition-all"><Maximize size={14}/></Button>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 text-center space-y-4">
                                        <div className="size-12 rounded-xl bg-background mx-auto flex items-center justify-center border border-border/50 text-primary shadow-sm">
                                            <ShieldCheck size={24} />
                                        </div>
                                        <h4 className="text-sm font-black uppercase tracking-widest">Technical Shield Active</h4>
                                        <p className="text-[10px] text-muted-foreground font-medium px-4 leading-relaxed uppercase tracking-widest opacity-60">
                                            Every shift is synchronized with the platform ledger. Mission insurance included for node AM-04.
                                        </p>
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <div className="py-32 text-center flex flex-col items-center gap-6 opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[3rem]">
                                <Wrench size={64} className="text-muted-foreground mb-4" />
                                <div className="space-y-2">
                                    <h3 className="text-2xl font-black uppercase tracking-tighter">Manifest Inactive</h3>
                                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest max-w-[200px] mx-auto leading-relaxed">
                                        Scanning the ecosystem grid for technical requirements...
                                    </p>
                                </div>
                            </div>
                        )}
                    </section>
                </div>
            </main>

            {/* Mobile Adaptive Bottom Navigation */}
            <nav className="lg:hidden fixed bottom-6 left-6 right-6 z-50 bg-background/80 backdrop-blur-2xl border border-white/10 rounded-[2.5rem] shadow-2xl shadow-black/50 p-2.5 flex items-center justify-around h-20 transition-all">
                <button className="flex-1 flex flex-col items-center justify-center gap-1 text-primary scale-110">
                    <LayoutGrid size={20} className="stroke-[2.5px] bg-primary/10 p-1.5 rounded-lg size-8" />
                    <span className="text-[8px] font-black uppercase tracking-[0.2em]">Hub</span>
                </button>
                <button className="flex-1 flex flex-col items-center justify-center gap-1 opacity-40 hover:opacity-100 transition-opacity">
                    <Calendar size={20} />
                    <span className="text-[8px] font-black uppercase tracking-[0.2em]">Missions</span>
                </button>
                
                <div className="relative -top-10 group">
                    <div className="absolute inset-0 bg-primary/40 rounded-full blur-2xl group-hover:bg-primary/60 transition-all duration-500"></div>
                    <button className="relative bg-primary text-white rounded-[1.5rem] size-16 flex items-center justify-center shadow-2xl shadow-primary/40 border-4 border-background active:scale-90 transition-transform">
                        <Plus size={28} />
                    </button>
                </div>

                <button className="flex-1 flex flex-col items-center justify-center gap-1 opacity-40 hover:opacity-100 transition-opacity">
                    <Wallet size={20} />
                    <span className="text-[8px] font-black uppercase tracking-[0.2em]">Wallet</span>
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
