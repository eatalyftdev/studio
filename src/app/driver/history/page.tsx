'use client';

/**
 * @fileOverview Redefined Pilot Mission & Reputation Ledger.
 * High-fidelity audit hub powered by the Rides API and Reviews Registry.
 * Synchronized with the Horizon 2.0 design system.
 */

import React, { useMemo, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, where, limit } from 'firebase/firestore';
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
    Star,
    MessageSquare,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format, formatDistanceToNow } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

type Ride = {
    id: string;
    pickupAddress: string;
    dropoffAddress: string;
    fare: number;
    status: 'completed' | 'cancelled' | 'searching' | 'matched' | 'in_progress' | 'driver_arriving';
    createdAt: any;
};

type Review = {
    id: string;
    userName: string;
    rating: number;
    comment: string;
    userAvatar?: string;
    createdAt?: any;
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
        if (!ride.createdAt) return new Date();
        if (typeof ride.createdAt.toDate === 'function') return ride.createdAt.toDate();
        if (typeof ride.createdAt.seconds === 'number') return new Date(ride.createdAt.seconds * 1000);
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
                <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest opacity-40">{format(dateVal, 'MMM d, p')}</span>
            </div>
            <div className="absolute -right-4 -bottom-4 size-16 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
        </div>
    );
};

export default function DriverHistoryPage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const router = useRouter();
    
    const [searchQuery, setSearchQuery] = useState('');
    const [isDark, setIsDark] = useState(false);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'light';
        setIsDark(theme === 'dark');
    }, []);

    // Use Firestore real-time listener (no API route needed, works for new accounts with zero rides)
    const ridesQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(collection(firestore, 'rides'), where('driverId', '==', user.uid), limit(100));
    }, [user, firestore]);

    const reviewsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(collection(firestore, 'reviews'), where('targetId', '==', user.uid));
    }, [user, firestore]);

    const { data: rawRides, isLoading: isRidesLoading } = useCollection<Ride>(ridesQuery);
    const { data: reviews, isLoading: areReviewsLoading } = useCollection<Review>(reviewsQuery);

    const toggleTheme = () => {
        const newTheme = !isDark ? 'light' : 'dark';
        setIsDark(!isDark);
        localStorage.setItem('theme', newTheme);
        if (newTheme === 'dark') document.documentElement.classList.add('dark');
        else document.documentElement.classList.remove('dark');
    };

    const filteredRides = useMemo(() => {
        // Sort by createdAt descending client-side (avoids composite index requirement)
        const valid = (rawRides || [])
            .filter(r => r.id !== '_init')
            .sort((a, b) => {
                const tA = a.createdAt?.seconds || (a.createdAt?.toDate ? a.createdAt.toDate().getTime() / 1000 : 0);
                const tB = b.createdAt?.seconds || (b.createdAt?.toDate ? b.createdAt.toDate().getTime() / 1000 : 0);
                return tB - tA;
            });
        const q = searchQuery.toLowerCase().trim();
        if (!q) return valid;
        return valid.filter(r => 
            (r.pickupAddress || '').toLowerCase().includes(q) || 
            (r.dropoffAddress || '').toLowerCase().includes(q) ||
            r.id.toLowerCase().includes(q)
        );
    }, [rawRides, searchQuery]);

    const { completedCount, cancelledCount } = useMemo(() => ({
        completedCount: filteredRides.filter(r => r.status === 'completed').length,
        cancelledCount: filteredRides.filter(r => r.status === 'cancelled').length,
    }), [filteredRides]);

    if (isUserLoading || isRidesLoading || areReviewsLoading) return <LoadingSpinner />;

    return (
        <div className={cn("flex min-h-screen flex-col text-foreground font-display transition-colors duration-700 pb-40", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>
            <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between shadow-sm">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div className="flex flex-col">
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Pilot Hub</span>
                        <h1 className="text-xl font-black uppercase tracking-tighter leading-none">Activity Ledger</h1>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={toggleTheme}>
                        {isDark ? <Sun size={20} /> : <Moon size={20} />}
                    </Button>
                </div>
            </header>

            <main className="max-w-4xl mx-auto w-full p-6 space-y-10">
                <div className="relative group">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary" size={20} />
                    <Input className="h-14 pl-12 pr-6 rounded-[1.5rem] bg-secondary/50 border-none shadow-inner font-bold text-sm uppercase tracking-widest focus-visible:ring-primary/20" placeholder="Filter manifest..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} />
                </div>

                <Tabs defaultValue="completed" className="w-full">
                    <div className="flex items-center justify-between mb-8 overflow-x-auto no-scrollbar pb-2">
                        <TabsList className="bg-secondary/30 h-12 p-1.5 rounded-2xl border border-border/50 inline-flex gap-1 shrink-0">
                            <TabsTrigger value="completed" className="rounded-xl font-black text-[9px] uppercase tracking-widest px-6 data-[state=active]:bg-background data-[state=active]:shadow-lg h-full transition-all">Completed ({completedCount})</TabsTrigger>
                            <TabsTrigger value="cancelled" className="rounded-xl font-black text-[9px] uppercase tracking-widest px-6 data-[state=active]:bg-background data-[state=active]:shadow-lg h-full transition-all">Cancelled ({cancelledCount})</TabsTrigger>
                            <TabsTrigger value="reviews" className="rounded-xl font-black text-[9px] uppercase tracking-widest px-6 data-[state=active]:bg-background data-[state=active]:shadow-lg h-full transition-all">Reviews</TabsTrigger>
                        </TabsList>
                    </div>

                    <TabsContent value="completed" className="m-0 space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-700">
                        {filteredRides.filter(r => r.status === 'completed').length > 0 ? (
                            filteredRides.filter(r => r.status === 'completed').map(ride => <RideHistoryCard key={ride.id} ride={ride} />)
                        ) : (
                            <div className="py-24 text-center opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[2.5rem] flex flex-col items-center justify-center gap-4 bg-secondary/10">
                                <Receipt size={48} className="text-muted-foreground" />
                                <p className="text-[10px] font-black uppercase tracking-[0.3em]">No finished missions</p>
                            </div>
                        )}
                    </TabsContent>

                    <TabsContent value="cancelled" className="m-0 space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-700">
                        {filteredRides.filter(r => r.status === 'cancelled').length > 0 ? (
                            filteredRides.filter(r => r.status === 'cancelled').map(ride => <RideHistoryCard key={ride.id} ride={ride} />)
                        ) : (
                            <div className="py-24 text-center opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[2.5rem] flex flex-col items-center justify-center gap-4 bg-secondary/10">
                                <XCircle size={48} className="text-muted-foreground" />
                                <p className="text-[10px] font-black uppercase tracking-[0.3em]">No cancelled missions</p>
                            </div>
                        )}
                    </TabsContent>

                    <TabsContent value="reviews" className="m-0 space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-700">
                        {reviews?.filter(r => r.id !== '_init').map((review) => (
                            <div key={review.id} className="group relative flex flex-col gap-6 bg-card border border-border/50 hover:border-primary/30 transition-all duration-700 rounded-[2.5rem] p-8 shadow-sm">
                                <div className="flex justify-between items-start">
                                    <div className="flex items-center gap-4">
                                        <Avatar className="size-12 border-2 border-primary/10 rounded-2xl shadow-md">
                                            <AvatarImage src={review.userAvatar} className="object-cover" />
                                            <AvatarFallback className="font-black bg-secondary text-primary uppercase text-xs">{review.userName[0]}</AvatarFallback>
                                        </Avatar>
                                        <div>
                                            <p className="font-black text-sm uppercase tracking-tighter text-foreground truncate max-w-[150px]">{review.userName}</p>
                                            <div className="flex gap-0.5 mt-1">
                                                {Array.from({length: 5}).map((_, i) => (
                                                    <Star key={i} size={10} className={cn(i < review.rating ? "text-amber-500 fill-amber-500" : "text-border")} />
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                    <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest opacity-40">
                                        {review.createdAt
                                            ? formatDistanceToNow(
                                                typeof review.createdAt.toDate === 'function'
                                                    ? review.createdAt.toDate()
                                                    : new Date(review.createdAt.seconds ? review.createdAt.seconds * 1000 : review.createdAt),
                                                { addSuffix: true }
                                            )
                                            : 'Verified Verdict'}
                                    </span>
                                </div>
                                <p className="text-sm text-muted-foreground italic font-medium leading-relaxed pl-4 border-l-2 border-primary/20">"{review.comment}"</p>
                            </div>
                        ))}
                        {(!reviews || reviews.filter(r => r.id !== '_init').length === 0) && (
                            <div className="py-24 text-center opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[2.5rem] flex flex-col items-center justify-center gap-4 bg-secondary/10">
                                <MessageSquare size={48} className="text-muted-foreground" />
                                <p className="text-[10px] font-black uppercase tracking-[0.3em]">No feedback nodes in cluster</p>
                            </div>
                        )}
                    </TabsContent>
                </Tabs>

                <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 text-center space-y-4 shadow-inner">
                    <div className={cn("size-12 rounded-xl mx-auto flex items-center justify-center border border-border shadow-sm text-primary", isDark ? "bg-[#1a1a1a]" : "bg-white")}>
                        <ShieldCheck size={24} />
                    </div>
                    <div className="space-y-1">
                        <h4 className="text-sm font-black uppercase tracking-widest text-foreground">Operational Audit Active</h4>
                        <p className="text-[9px] text-muted-foreground font-bold px-4 leading-relaxed uppercase tracking-widest opacity-60">
                            Every mission is synchronized with the EataPay financial grid. Node verification AM-04 active.
                        </p>
                    </div>
                </div>
            </main>
        </div>
    );
}
