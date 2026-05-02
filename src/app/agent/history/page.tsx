'use client';

/**
 * @fileOverview Redefined Agent Mission & Performance Ledger.
 * High-fidelity audit hub featuring real-time mission logs and client reviews.
 * Synchronized with the EataSync logistics grid and Horizon 2.0 design system.
 */

import React, { useMemo, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, where, limit } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import { 
    ArrowLeft, 
    Star, 
    Rocket, 
    Trophy, 
    Sun, 
    Moon, 
    Activity, 
    ShieldCheck, 
    Search, 
    ChevronRight,
    MessageSquare,
    Package,
    Utensils,
    Receipt,
    Clock,
    MapPin,
    TrendingUp,
    Filter
} from 'lucide-react';
import { formatDistanceToNow, format } from 'date-fns';
import LoadingSpinner from '@/components/loading-spinner';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

type Review = {
    id: string;
    userName: string;
    rating: number;
    comment: string;
    createdAt?: any;
    userAvatar?: string;
};

type CompletedJob = {
    id: string;
    status: string;
    totalAmount?: number;
    price?: number;
    agentYield?: number;
    orderType: 'food' | 'parcel';
    pickupLocation?: string;
    dropoffLocation?: string;
    address?: string; // for food
    createdAt?: any;
    orderDate?: any;
    trackingId?: string;
};

const RatingBar = ({ rating, percentage }: { rating: number, percentage: number}) => (
    <div className="grid grid-cols-[16px_1fr_32px] items-center gap-x-4 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
      <span className="shrink-0">{rating}</span>
      <Progress value={percentage} className="h-1.5 bg-secondary" />
      <span className="text-right shrink-0 opacity-60">{percentage.toFixed(0)}%</span>
    </div>
);

const MissionHistoryCard = ({ job }: { job: CompletedJob }) => {
    const router = useRouter();
    const isFood = job.orderType === 'food';
    const dateVal = job.createdAt?.toDate ? job.createdAt.toDate() : (job.orderDate?.toDate ? job.orderDate.toDate() : new Date());
    const yieldAmount = job.agentYield || Math.floor((job.price || job.totalAmount || 0) * 0.8);

    const handleClick = () => {
        const detailType = isFood ? 'food' : 'parcel';
        router.push(`/history/${detailType}/${job.id}`);
    };

    return (
        <div onClick={handleClick} className="group relative flex flex-col gap-5 p-6 rounded-[2.5rem] bg-card border border-border/50 hover:border-primary/30 transition-all duration-700 shadow-sm hover:shadow-xl overflow-hidden active:scale-[0.99] cursor-pointer">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary to-transparent opacity-20"></div>
            
            <div className="flex justify-between items-start relative z-10">
                <div className="flex items-center gap-4">
                    <div className={cn(
                        "size-14 rounded-2xl flex items-center justify-center shadow-sm border border-border/50 transition-all duration-700 group-hover:scale-110",
                        isFood ? "bg-primary/10 text-primary" : "bg-orange-500/10 text-orange-500"
                    )}>
                        {isFood ? <Utensils size={28} /> : <Package size={28} />}
                    </div>
                    <div>
                        <div className="flex items-center gap-2">
                            <span className="text-[10px] font-mono font-black text-muted-foreground uppercase tracking-widest opacity-60">
                                Ref: #{job.trackingId || job.id.substring(0, 8).toUpperCase()}
                            </span>
                        </div>
                        <h3 className="text-sm font-black uppercase tracking-tight pt-1 leading-none text-foreground">
                            {isFood ? 'Culinary Mission' : 'Logistics Manifest'}
                        </h3>
                    </div>
                </div>
                <div className="text-right">
                    <p className="text-xl font-black text-foreground tracking-tighter leading-none">₣{yieldAmount.toLocaleString()}</p>
                    <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-[0.2em] mt-1.5 opacity-60">Net Yield</p>
                </div>
            </div>

            <div className="relative pl-4 space-y-3">
                <div className="absolute left-[5px] top-1.5 bottom-1.5 w-0.5 border-l border-dashed border-border/50"></div>
                <div className="flex items-center gap-3 relative">
                    <div className="size-2 rounded-full bg-border absolute -left-[14.5px]"></div>
                    <p className="text-xs font-bold truncate text-muted-foreground uppercase tracking-widest">
                        {isFood ? 'Verified Hub' : (job.pickupLocation?.split(',')[0] || 'Pickup Node')}
                    </p>
                </div>
                <div className="flex items-center gap-3 relative">
                    <div className="size-2 rounded-full bg-primary absolute -left-[14.5px] shadow-[0_0_8px_rgba(242,13,13,0.4)]"></div>
                    <p className="text-xs font-black truncate text-foreground uppercase tracking-tighter">
                        {job.dropoffLocation?.split(',')[0] || job.address?.split(',')[0] || 'Delivery Node'}
                    </p>
                </div>
            </div>

            <div className="flex items-center justify-between pt-2 mt-1 border-t border-border/10 relative z-10">
                <Badge variant="outline" className="h-5 px-2 bg-green-500/10 text-green-500 border-green-500/20 text-[8px] font-black uppercase tracking-widest">
                    <ShieldCheck size={10} className="mr-1" /> VERIFIED SETTLED
                </Badge>
                <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest opacity-40">
                    {format(dateVal, 'MMM d, p')}
                </span>
            </div>
            
            <div className="absolute -right-4 -bottom-4 size-16 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
        </div>
    );
};

export default function AgentHistoryPage() {
    const router = useRouter();
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const [isDark, setIsDark] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'light';
        setIsDark(theme === 'dark');
    }, []);

    const toggleTheme = () => {
        const newTheme = isDark ? 'light' : 'dark';
        setIsDark(!isDark);
        localStorage.setItem('theme', newTheme);
        if (newTheme === 'dark') document.documentElement.classList.add('dark');
        else document.documentElement.classList.remove('dark');
    };

    // --- DATA FETCHING ---
    const reviewsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(
            collection(firestore, 'reviews'), 
            where('targetId', '==', user.uid),
            orderBy('createdAt', 'desc')
        );
    }, [user, firestore]);

    const foodHistoryQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(
            collection(firestore, 'food_orders'),
            where('agentId', '==', user.uid),
            where('status', '==', 'delivered'),
            orderBy('orderDate', 'desc'),
            limit(20)
        );
    }, [user, firestore]);

    const parcelHistoryQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(
            collection(firestore, 'parcels'),
            where('agentId', '==', user.uid),
            where('status', '==', 'delivered'),
            orderBy('createdAt', 'desc'),
            limit(20)
        );
    }, [user, firestore]);

    const { data: reviews, isLoading: areReviewsLoading } = useCollection<Review>(reviewsQuery);
    const { data: foodHistory, isLoading: isFoodLoading } = useCollection<any>(foodHistoryQuery);
    const { data: parcelHistory, isLoading: isParcelLoading } = useCollection<any>(parcelHistoryQuery);

    const { completedMissions, averageRating, ratingDistribution } = useMemo(() => {
        const food = (foodHistory || []).map(f => ({ ...f, orderType: 'food' as const }));
        const parcels = (parcelHistory || []).map(p => ({ ...p, orderType: 'parcel' as const }));
        const allMissions = [...food, ...parcels].sort((a, b) => {
            const dateA = a.orderDate?.toDate ? a.orderDate.toDate().getTime() : (a.createdAt?.toDate ? a.createdAt.toDate().getTime() : 0);
            const dateB = b.orderDate?.toDate ? b.orderDate.toDate().getTime() : (b.createdAt?.toDate ? b.createdAt.toDate().getTime() : 0);
            return dateB - dateA;
        });

        const allReviews = reviews?.filter(r => r.id !== '_init') || [];
        const sum = allReviews.reduce((acc, r) => acc + r.rating, 0);
        const avg = allReviews.length > 0 ? sum / allReviews.length : 5.0;

        const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
        allReviews.forEach(r => {
            const rounded = Math.round(r.rating);
            if (counts[rounded] !== undefined) counts[rounded]++;
        });

        return {
            completedMissions: allMissions,
            averageRating: avg,
            ratingDistribution: {
                5: allReviews.length > 0 ? (counts[5] / allReviews.length) * 100 : 0,
                4: allReviews.length > 0 ? (counts[4] / allReviews.length) * 100 : 0,
                3: allReviews.length > 0 ? (counts[3] / allReviews.length) * 100 : 0,
                2: allReviews.length > 0 ? (counts[2] / allReviews.length) * 100 : 0,
                1: allReviews.length > 0 ? (counts[1] / allReviews.length) * 100 : 0,
            }
        };
    }, [reviews, foodHistory, parcelHistory]);

    const filteredMissions = useMemo(() => {
        const q = searchQuery.toLowerCase().trim();
        if (!q) return completedMissions;
        return completedMissions.filter(m => 
            m.id.toLowerCase().includes(q) || 
            m.trackingId?.toLowerCase().includes(q) ||
            m.dropoffLocation?.toLowerCase().includes(q) ||
            m.address?.toLowerCase().includes(q)
        );
    }, [completedMissions, searchQuery]);

    if (isUserLoading || areReviewsLoading || isFoodLoading || isParcelLoading) return <LoadingSpinner />;

    return (
        <div className={cn("flex min-h-screen flex-col text-foreground font-display transition-colors duration-700 antialiased", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>
            <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between shadow-sm">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div className="flex flex-col">
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Logistics Pilot Hub</span>
                        <h1 className="text-xl font-black uppercase tracking-tighter leading-none">Activity Ledger</h1>
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 hover:bg-secondary transition-all" onClick={toggleTheme}>
                        {isDark ? <Sun size={20} /> : <Moon size={20} />}
                    </Button>
                    <Badge variant="outline" className="hidden sm:flex h-10 px-4 rounded-xl border-primary/20 text-primary font-black uppercase text-[10px] bg-primary/5">
                        <ShieldCheck size={14} className="mr-2" /> Node Verified
                    </Badge>
                </div>
            </header>

            <main className="max-w-7xl mx-auto w-full p-6 md:p-10 lg:p-12 pb-40">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
                    
                    {/* Performance Analytics Sidebar */}
                    <aside className="lg:col-span-4 space-y-10 animate-in fade-in slide-in-from-left-4 duration-1000">
                        <section className="space-y-6">
                            <h3 className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.4em] ml-1">Overall Intelligence</h3>
                            <div className="bg-card rounded-[3rem] p-10 border border-border/50 shadow-sm relative overflow-hidden group">
                                <div className="absolute top-0 left-0 w-full h-1.5 bg-primary"></div>
                                <div className="flex flex-col items-center text-center gap-6 relative z-10">
                                    <div className="relative">
                                        <div className="absolute inset-0 bg-primary/10 rounded-full blur-2xl animate-pulse"></div>
                                        <div className="relative text-6xl md:text-7xl font-black tracking-tighter text-foreground">
                                            {averageRating.toFixed(1)}
                                        </div>
                                    </div>
                                    <div className="flex gap-1">
                                        {Array.from({ length: 5 }).map((_, i) => (
                                            <Star key={i} className={cn("size-6 transition-all duration-500", i < Math.round(averageRating) ? "text-primary fill-primary" : "text-border")} />
                                        ))}
                                    </div>
                                    <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em] opacity-60">
                                        Verified Verdicts: {reviews?.filter(r => r.id !== '_init').length || 0} Nodes
                                    </p>
                                </div>
                            </div>
                        </section>

                        <section className="bg-secondary/30 rounded-[2.5rem] p-8 space-y-6 shadow-inner border border-border/50">
                            <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Distribution Matrix</h4>
                            <div className="space-y-4">
                                <RatingBar rating={5} percentage={ratingDistribution[5]} />
                                <RatingBar rating={4} percentage={ratingDistribution[4]} />
                                <RatingBar rating={3} percentage={ratingDistribution[3]} />
                                <RatingBar rating={2} percentage={ratingDistribution[2]} />
                                <RatingBar rating={1} percentage={ratingDistribution[1]} />
                            </div>
                        </section>

                        <section className="p-8 rounded-[2.5rem] bg-primary/5 border border-primary/10 text-center space-y-4 shadow-inner">
                            <div className={cn("size-12 rounded-xl mx-auto flex items-center justify-center border border-border shadow-sm text-primary", isDark ? "bg-[#1a1a1a]" : "bg-white")}>
                                <ShieldCheck size={24} />
                            </div>
                            <h4 className="text-sm font-black uppercase tracking-widest text-foreground">Audit Protection</h4>
                            <p className="text-[9px] text-muted-foreground font-bold px-4 leading-relaxed uppercase tracking-widest opacity-60">
                                Every mission manifest is end-to-end synchronized. Your performance data is secured by the EataSync protocol.
                            </p>
                        </section>
                    </aside>

                    {/* Ledger Content Area */}
                    <div className="lg:col-span-8 space-y-10 animate-in fade-in slide-in-from-right-4 duration-1000">
                        <Tabs defaultValue="missions" className="w-full">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 px-1 mb-8">
                                <TabsList className="bg-secondary/30 h-12 p-1.5 rounded-2xl border border-border/50 inline-flex gap-1 w-full sm:w-auto">
                                    <TabsTrigger value="missions" className="rounded-xl font-black text-[9px] uppercase tracking-widest px-6 data-[state=active]:bg-background data-[state=active]:shadow-lg h-full transition-all">
                                        Mission Log ({filteredMissions.length})
                                    </TabsTrigger>
                                    <TabsTrigger value="reviews" className="rounded-xl font-black text-[9px] uppercase tracking-widest px-6 data-[state=active]:bg-background data-[state=active]:shadow-lg h-full transition-all">
                                        Client Reviews
                                    </TabsTrigger>
                                </TabsList>
                                
                                <div className="relative group flex-1 max-w-xs">
                                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                    <Input 
                                        className="h-11 pl-11 rounded-2xl bg-secondary/50 border-none shadow-inner font-bold text-sm uppercase tracking-widest focus-visible:ring-primary/20 transition-all" 
                                        placeholder="Filter Log..." 
                                        value={searchQuery}
                                        onChange={e => setSearchQuery(e.target.value)}
                                    />
                                </div>
                            </div>

                            <TabsContent value="missions" className="m-0 space-y-4">
                                {filteredMissions.length > 0 ? (
                                    filteredMissions.map(job => <MissionHistoryCard key={job.id} job={job} />)
                                ) : (
                                    <div className="py-40 text-center flex flex-col items-center gap-6 opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[3.5rem] bg-secondary/10">
                                        <Receipt size={64} className="text-muted-foreground mb-2" />
                                        <h3 className="text-2xl font-black uppercase tracking-tighter">Log Quiescent</h3>
                                        <p className="text-[10px] font-bold uppercase tracking-widest">No matching mission records found in node.</p>
                                    </div>
                                )}
                            </TabsContent>

                            <TabsContent value="reviews" className="m-0 space-y-6">
                                {reviews?.filter(r => r.id !== '_init').map(review => (
                                    <div key={review.id} className="group relative flex flex-col gap-6 bg-card border border-border/50 hover:border-primary/30 transition-all duration-700 rounded-[2.5rem] p-8 shadow-sm hover:shadow-xl overflow-hidden active:scale-[0.99]">
                                        <div className="flex justify-between items-start relative z-10">
                                            <div className="flex items-center gap-5">
                                                <Avatar className="size-14 border-2 border-primary/20 p-0.5 shadow-xl rounded-2xl">
                                                    <AvatarImage src={review.userAvatar} className="object-cover" />
                                                    <AvatarFallback className="font-black bg-secondary text-primary uppercase">{review.userName?.[0] || 'U'}</AvatarFallback>
                                                </Avatar>
                                                <div className="space-y-1">
                                                    <h4 className="font-black text-lg uppercase tracking-tighter text-foreground group-hover:text-primary transition-colors">{review.userName}</h4>
                                                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">
                                                        {review.createdAt ? formatDistanceToNow(review.createdAt.toDate(), { addSuffix: true }) : 'Verified Verdict'}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-1.5 bg-primary/10 px-3 py-1.5 rounded-xl border border-primary/20">
                                                <span className="text-sm font-black text-primary leading-none">{review.rating.toFixed(1)}</span>
                                                <Star className="size-3 text-primary fill-primary" />
                                            </div>
                                        </div>
                                        <p className="text-sm font-medium leading-relaxed text-muted-foreground italic pl-4 border-l-2 border-primary/20">
                                            "{review.comment}"
                                        </p>
                                    </div>
                                ))}
                                {reviews?.filter(r => r.id !== '_init').length === 0 && (
                                    <div className="py-40 text-center flex flex-col items-center gap-6 opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[3.5rem] bg-secondary/10">
                                        <MessageSquare size={64} className="text-muted-foreground mb-2" />
                                        <h3 className="text-2xl font-black uppercase tracking-tighter">No Feedback Nodes</h3>
                                    </div>
                                )}
                            </TabsContent>
                        </Tabs>
                    </div>
                </div>
            </main>
        </div>
    );
}
