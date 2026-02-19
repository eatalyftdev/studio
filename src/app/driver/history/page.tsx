'use client';

/**
 * @fileOverview Redefined Pilot Mission Ledger.
 * High-fidelity audit hub powered by the Rides API Authority.
 * Synchronized with the Horizon 2.0 design system.
 */

import React, { useMemo, useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useUser } from '@/firebase';
import LoadingSpinner from '@/components/loading-spinner';
import { 
    ArrowLeft, 
    Car, 
    Clock, 
    ChevronRight, 
    Activity,
    CheckCircle2,
    XCircle,
    Receipt,
    ShieldCheck,
    Search,
    Sun,
    Moon,
    ShieldAlert,
    RefreshCw
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';

type Ride = {
    id: string;
    pickupAddress: string;
    dropoffAddress: string;
    fare: number;
    status: 'completed' | 'cancelled' | 'searching' | 'matched' | 'in_progress' | 'driver_arriving';
    createdAt: any;
    driverId: string;
};

const RideHistoryCard = ({ ride }: { ride: Ride }) => {
    const router = useRouter();
    const isCompleted = ride.status === 'completed';
    const isCancelled = ride.status === 'cancelled';
    
    const statusConfig: Record<string, { color: string, icon: any }> = {
        completed: { color: "text-green-500 bg-green-500/10 border-green-500/20", icon: CheckCircle2 },
        cancelled: { color: "text-destructive bg-destructive/10 border-destructive/20", icon: XCircle },
        in_progress: { color: "text-blue-500 bg-blue-500/10 border-blue-500/20", icon: Activity },
        matched: { color: "text-orange-500 bg-orange-500/10 border-orange-500/20", icon: Clock },
        driver_arriving: { color: "text-orange-500 bg-orange-500/10 border-orange-500/20", icon: Clock },
    };

    const config = statusConfig[ride.status] || { color: "text-muted-foreground bg-secondary", icon: Clock };
    const StatusIcon = config.icon;

    const dateVal = useMemo(() => {
        return new Date(ride.createdAt);
    }, [ride.createdAt]);

    return (
        <div 
            onClick={() => router.push(`/history/ride/${ride.id}`)}
            className="group relative flex flex-col gap-5 p-6 rounded-[2.5rem] bg-card border border-border/50 hover:border-primary/30 transition-all duration-700 active:scale-[0.98] shadow-sm hover:shadow-xl overflow-hidden cursor-pointer"
        >
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary to-transparent opacity-20"></div>
            
            <div className="flex justify-between items-start relative z-10">
                <div className="flex items-center gap-4">
                    <div className={cn(
                        "size-14 rounded-2xl flex items-center justify-center shadow-sm border border-border/50 transition-all duration-700 group-hover:scale-110",
                        isCompleted ? "bg-green-500/10 text-green-500" : (isCancelled ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary")
                    )}>
                        <Car size={28} />
                    </div>
                    <div>
                        <div className="flex items-center gap-2">
                            <span className="text-[10px] font-mono font-black text-muted-foreground uppercase tracking-widest opacity-60">Ref: #{ride.id.substring(0, 8).toUpperCase()}</span>
                        </div>
                        <h3 className="text-sm font-black uppercase tracking-tight pt-1 leading-none text-foreground">
                            {ride.dropoffAddress?.split(',')[0] || 'Horizon'} Mission
                        </h3>
                    </div>
                </div>
                <div className="text-right">
                    <p className="text-xl font-black text-foreground tracking-tighter leading-none">₣{(ride.fare || 0).toLocaleString()}</p>
                    <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-[0.2em] mt-1.5 opacity-60">Pilot Yield</p>
                </div>
            </div>

            <div className="relative pl-4 space-y-3">
                <div className="absolute left-[5px] top-1.5 bottom-1.5 w-0.5 border-l border-dashed border-border/50"></div>
                <div className="flex items-center gap-3 relative">
                    <div className="size-2 rounded-full bg-border absolute -left-[14.5px]"></div>
                    <p className="text-xs font-bold truncate text-muted-foreground uppercase tracking-widest">{ride.pickupAddress?.split(',')[0] || 'Origin Hub'}</p>
                </div>
                <div className="flex items-center gap-3 relative">
                    <div className="size-2 rounded-full bg-primary absolute -left-[14.5px] shadow-[0_0_8px_rgba(242,13,13,0.4)]"></div>
                    <p className="text-xs font-black truncate text-foreground uppercase tracking-tighter">{ride.dropoffAddress?.split(',')[0] || 'Destination Hub'}</p>
                </div>
            </div>

            <div className="flex items-center justify-between pt-2 mt-1 border-t border-border/10 relative z-10">
                <div className={cn(
                    "flex items-center gap-1.5 px-3 py-1 rounded-full border text-[9px] font-black uppercase tracking-widest",
                    config.color
                )}>
                    <StatusIcon size={10} />
                    {ride.status.replace('_', ' ')}
                </div>
                <div className="flex items-center gap-2">
                    <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest opacity-40">{format(dateVal, 'MMM d, p')}</span>
                    <ChevronRight className="size-4 text-muted-foreground opacity-30 group-hover:opacity-100 group-hover:text-primary transition-all" />
                </div>
            </div>
            
            <div className="absolute -right-4 -bottom-4 size-16 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
        </div>
    );
};

export default function DriverHistoryPage() {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const { toast } = useToast();
    
    const [rides, setRides] = useState<Ride[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [isDark, setIsDark] = useState(false);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'light';
        setIsDark(theme === 'dark');
    }, []);

    const fetchHistory = useCallback(async (manual = false) => {
        if (!user) return;
        if (manual) setIsRefreshing(true);
        else setIsLoading(true);
        setError(null);

        try {
            const response = await fetch(`/api/rides/fetch?driverId=${user.uid}`);
            const result = await response.json();

            if (response.ok) {
                setRides(result.rides || []);
                if (manual) toast({ title: "Audit Synchronized", description: "Mission ledger updated from Rides API." });
            } else {
                throw new Error(result.error || "Authority Handshake failed.");
            }
        } catch (err: any) {
            console.error("Fetch Error:", err);
            setError(err.message);
            toast({ variant: 'destructive', title: "Audit Node Offline", description: err.message });
        } finally {
            setIsLoading(false);
            setIsRefreshing(false);
        }
    }, [user, toast]);

    useEffect(() => {
        if (user) fetchHistory();
    }, [user, fetchHistory]);

    const toggleTheme = () => {
        const newTheme = !isDark ? 'light' : 'dark';
        setIsDark(!isDark);
        localStorage.setItem('theme', newTheme);
        if (newTheme === 'dark') document.documentElement.classList.add('dark');
        else document.documentElement.classList.remove('dark');
    };

    const filteredRides = useMemo(() => {
        const valid = rides.filter(r => r.id !== '_init');
        const q = searchQuery.toLowerCase().trim();
        if (!q) return valid;
        return valid.filter(r => 
            (r.pickupAddress || '').toLowerCase().includes(q) || 
            (r.dropoffAddress || '').toLowerCase().includes(q) ||
            r.id.toLowerCase().includes(q)
        );
    }, [rides, searchQuery]);

    const { completedRides, cancelledRides } = useMemo(() => {
        return {
            completedRides: filteredRides.filter(r => r.status === 'completed'),
            cancelledRides: filteredRides.filter(r => r.status === 'cancelled')
        };
    }, [filteredRides]);

    if (isUserLoading || isLoading) return <LoadingSpinner />;

    return (
        <div className="flex min-h-screen flex-col bg-background text-foreground font-display transition-colors duration-700 pb-32">
            <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between shadow-sm">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div className="flex flex-col">
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Pilot Audit</span>
                        <h1 className="text-xl font-black uppercase tracking-tighter leading-none">Mission Ledger</h1>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <Button 
                        variant="outline" 
                        size="icon" 
                        onClick={() => fetchHistory(true)}
                        disabled={isRefreshing}
                        className="rounded-2xl border-border/50 h-11 w-11 bg-secondary/50 hover:bg-secondary transition-all"
                    >
                        <RefreshCw size={18} className={cn(isRefreshing && "animate-spin")} />
                    </Button>
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={toggleTheme}>
                        {isDark ? <Sun size={20} /> : <Moon size={20} />}
                    </Button>
                </div>
            </header>

            <main className="max-w-4xl mx-auto w-full p-6 space-y-8">
                <section className="space-y-6">
                    <div className="relative group">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" size={20} />
                        <Input 
                            className="h-14 pl-12 pr-6 rounded-[1.5rem] bg-secondary/50 border-none shadow-inner font-black uppercase tracking-[0.3em] text-[10px] focus-visible:ring-1 focus-visible:ring-primary/20" 
                            placeholder="Search manifest ID or route..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                    </div>
                </section>

                <Tabs defaultValue="completed" className="w-full">
                    <div className="flex items-center justify-between mb-8 px-1">
                        <TabsList className="bg-secondary/30 h-12 p-1.5 rounded-2xl border border-border/50 inline-flex gap-1">
                            <TabsTrigger value="completed" className="rounded-xl font-black text-[9px] uppercase tracking-widest px-6 data-[state=active]:bg-background data-[state=active]:shadow-lg h-full transition-all">
                                Completed ({completedRides.length})
                            </TabsTrigger>
                            <TabsTrigger value="cancelled" className="rounded-xl font-black text-[9px] uppercase tracking-widest px-6 data-[state=active]:bg-background data-[state=active]:shadow-lg h-full transition-all">
                                Cancelled ({cancelledRides.length})
                            </TabsTrigger>
                        </TabsList>
                        <div className="flex items-center gap-2">
                            <span className="size-2 rounded-full bg-green-500 animate-pulse"></span>
                            <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground opacity-60">Rides API Verified</span>
                        </div>
                    </div>

                    <TabsContent value="completed" className="m-0 space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-700">
                        {completedRides.length > 0 ? (
                            completedRides.map(ride => <RideHistoryCard key={ride.id} ride={ride} />)
                        ) : (
                            <div className="py-32 text-center flex flex-col items-center gap-6 opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[3rem] bg-secondary/10">
                                <Receipt size={64} className="text-muted-foreground mb-2" />
                                <h3 className="text-xl font-black uppercase tracking-tighter">No finished missions</h3>
                            </div>
                        )}
                    </TabsContent>

                    <TabsContent value="cancelled" className="m-0 space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-700">
                        {cancelledRides.length > 0 ? (
                            cancelledRides.map(ride => <RideHistoryCard key={ride.id} ride={ride} />)
                        ) : (
                            <div className="py-32 text-center flex flex-col items-center gap-6 opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[3rem] bg-secondary/10">
                                <Activity size={64} className="text-muted-foreground mb-2" />
                                <h3 className="text-xl font-black uppercase tracking-tighter">No aborted missions</h3>
                            </div>
                        )}
                    </TabsContent>
                </Tabs>

                <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 text-center space-y-4 shadow-inner">
                    <div className="size-12 rounded-xl bg-background mx-auto flex items-center justify-center border border-border shadow-sm text-primary">
                        <ShieldCheck size={24} />
                    </div>
                    <div className="space-y-1">
                        <h4 className="text-sm font-black uppercase tracking-widest text-foreground">Operational Audit Active</h4>
                        <p className="text-[9px] text-muted-foreground font-bold px-4 leading-relaxed uppercase tracking-widest opacity-60">
                            Every mission is synchronized with the EataPay financial grid via the Rides API. Node verification AM-04 active.
                        </p>
                    </div>
                </div>
            </main>
        </div>
    );
}
