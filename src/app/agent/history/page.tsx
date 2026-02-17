'use client';

/**
 * @fileOverview Redefined Agent History & Performance Terminal.
 * High-fidelity mission audit hub synchronized with the Horizon 2.0 design system.
 * Featuring responsive dual-pane layout and real-time analytics.
 */

import React, { useMemo, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, where } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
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
    Filter, 
    ChevronRight,
    MessageSquare,
    TallyAtSign,
    Award
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import LoadingSpinner from '@/components/loading-spinner';
import { Badge } from '@/components/ui/badge';

type Review = {
    id: string;
    userName: string;
    rating: number;
    comment: string;
    createdAt?: { toDate: () => Date };
    userAvatar?: string;
    tip?: number;
    tags?: string[];
};

const achievements = [
    { label: 'Speedy Pilot', icon: Rocket, tier: 'Top 10%', color: 'text-primary' },
    { label: 'Elite Rated', icon: Trophy, tier: '5 Star', color: 'text-amber-500' },
    { label: 'Early Bird', icon: Activity, tier: 'Morning', color: 'text-blue-500' },
];

const RatingBar = ({ rating, percentage }: { rating: number, percentage: number}) => (
    <div className="grid grid-cols-[16px_1fr_32px] items-center gap-x-4 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
      <span className="shrink-0">{rating}</span>
      <Progress value={percentage} className="h-1.5 bg-secondary" />
      <span className="text-right shrink-0 opacity-60">{percentage.toFixed(0)}%</span>
    </div>
);

export default function AgentHistoryPage() {
    const router = useRouter();
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const [isDark, setIsDark] = useState(false);
    const [activeFilter, setActiveFilter] = useState('All');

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

    const reviewsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(
            collection(firestore, 'reviews'), 
            where('targetId', '==', user.uid),
            orderBy('createdAt', 'desc')
        );
    }, [user, firestore]);

    const { data: reviews, isLoading: areReviewsLoading } = useCollection<Review>(reviewsQuery);
    
    const filteredReviews = useMemo(() => {
        const valid = reviews?.filter(r => r.id !== '_init') || [];
        if (activeFilter === 'All') return valid;
        if (activeFilter === 'Positive') return valid.filter(r => r.rating >= 4);
        if (activeFilter === 'Negative') return valid.filter(r => r.rating < 3);
        if (activeFilter === 'Tips') return valid.filter(r => (r.tip || 0) > 0);
        return valid;
    }, [reviews, activeFilter]);

    const { averageRating, ratingDistribution } = useMemo(() => {
        const all = reviews?.filter(r => r.id !== '_init') || [];
        if (all.length === 0) {
            return { averageRating: 0, ratingDistribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 } };
        }
        const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
        const sum = all.reduce((acc, review) => {
            const rating = Math.round(review.rating);
            if (rating >= 1 && rating <= 5) counts[rating]++;
            return acc + review.rating;
        }, 0);

        return {
            averageRating: sum / all.length,
            ratingDistribution: {
                5: (counts[5] / all.length) * 100,
                4: (counts[4] / all.length) * 100,
                3: (counts[3] / all.length) * 100,
                2: (counts[2] / all.length) * 100,
                1: (counts[1] / all.length) * 100,
            }
        };
    }, [reviews]);
    
    if (isUserLoading || areReviewsLoading) return <LoadingSpinner />;

    return (
        <div className="flex min-h-screen flex-col bg-background text-foreground font-display transition-colors duration-700 antialiased">
            {/* Command Header */}
            <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between shadow-sm">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div className="flex flex-col">
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Pilot Audit</span>
                        <h1 className="text-xl font-black uppercase tracking-tighter leading-none">Mission Reviews</h1>
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={toggleTheme}>
                        {isDark ? <Sun size={20} /> : <Moon size={20} />}
                    </Button>
                    <Badge variant="outline" className="hidden sm:flex h-10 px-4 rounded-xl border-primary/20 text-primary font-black uppercase text-[10px] bg-primary/5">
                        <Award size={14} className="mr-2" /> Global Rank: Elite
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
                                        <div className="relative text-6xl md:text-7xl font-black tracking-tighter text-foreground drop-shadow-[0_0_15px_rgba(242,13,13,0.2)]">
                                            {averageRating.toFixed(1)}
                                        </div>
                                    </div>
                                    <div className="flex gap-1">
                                        {Array.from({ length: 5 }).map((_, i) => (
                                            <Star key={i} className={cn("size-6 transition-all duration-500", i < Math.round(averageRating) ? "text-primary fill-primary drop-shadow-[0_0_8px_rgba(242,13,13,0.4)]" : "text-border")} />
                                        ))}
                                    </div>
                                    <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em] opacity-60">
                                        Verified Verdicts: {reviews?.filter(r => r.id !== '_init').length || 0} Nodes
                                    </p>
                                </div>
                                <div className="absolute -right-6 -bottom-6 size-32 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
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

                        <section className="space-y-6">
                            <h3 className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.4em] ml-1">Fleet Achievements</h3>
                            <div className="grid grid-cols-1 gap-4">
                                {achievements.map(ach => (
                                    <div key={ach.label} className="flex items-center gap-5 p-5 rounded-[1.5rem] bg-card border border-border/50 hover:border-primary/30 transition-all group cursor-pointer active:scale-[0.98]">
                                        <div className={cn("size-12 rounded-xl bg-secondary flex items-center justify-center transition-all group-hover:bg-primary group-hover:text-white shadow-sm", ach.color)}>
                                            <ach.icon size={24} />
                                        </div>
                                        <div className="flex-1">
                                            <p className="text-sm font-black uppercase tracking-tighter">{ach.label}</p>
                                            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-60 mt-0.5">{ach.tier} Achievement</p>
                                        </div>
                                        <ChevronRight size={16} className="text-muted-foreground opacity-20 group-hover:opacity-100 group-hover:translate-x-1 transition-all" />
                                    </div>
                                ))}
                            </div>
                        </section>
                    </aside>

                    {/* Feedback Manifest Main Feed */}
                    <div className="lg:col-span-8 space-y-10 animate-in fade-in slide-in-from-right-4 duration-1000">
                        <section className="space-y-8">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 px-1">
                                <div className="space-y-1">
                                    <h3 className="text-3xl font-black uppercase tracking-tighter">Feedback manifest</h3>
                                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">Verified Community Verdicts</p>
                                </div>
                                <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                                    {['All', 'Positive', 'Negative', 'Tips'].map(filter => (
                                        <Button 
                                            key={filter}
                                            variant={activeFilter === filter ? 'default' : 'secondary'}
                                            onClick={() => setActiveFilter(filter)}
                                            className={cn(
                                                "h-10 shrink-0 px-6 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all",
                                                activeFilter === filter ? "shadow-lg shadow-primary/20" : "bg-secondary/50 border border-border/50 text-muted-foreground hover:bg-secondary"
                                            )}
                                        >
                                            {filter}
                                        </Button>
                                    ))}
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-6">
                                {filteredReviews.length > 0 ? filteredReviews.map(review => (
                                    <div key={review.id} className="group relative flex flex-col gap-6 bg-card border border-border/50 hover:border-primary/30 transition-all duration-700 rounded-[2.5rem] p-8 shadow-sm hover:shadow-2xl overflow-hidden active:scale-[0.99]">
                                        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary to-transparent opacity-20"></div>
                                        
                                        <div className="flex justify-between items-start relative z-10">
                                            <div className="flex items-center gap-5">
                                                <Avatar className="size-14 border-2 border-primary/20 p-0.5 shadow-xl rounded-2xl transition-transform group-hover:scale-110">
                                                    <AvatarImage src={review.userAvatar} className="object-cover" />
                                                    <AvatarFallback className="font-black bg-secondary text-primary uppercase">{review.userName?.[0] || 'U'}</AvatarFallback>
                                                </Avatar>
                                                <div className="space-y-1">
                                                    <h4 className="font-black text-lg uppercase tracking-tighter text-foreground group-hover:text-primary transition-colors">{review.userName}</h4>
                                                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">
                                                        {review.createdAt ? formatDistanceToNow(review.createdAt.toDate(), { addSuffix: true }) : 'Just now'}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-1.5 bg-primary/10 px-3 py-1.5 rounded-xl border border-primary/20 shadow-sm">
                                                <span className="text-sm font-black text-primary leading-none">{review.rating.toFixed(1)}</span>
                                                <Star className="size-3 text-primary fill-primary" />
                                            </div>
                                        </div>

                                        <div className="relative group/text">
                                            <MessageSquare className="absolute -left-2 -top-2 size-10 text-primary opacity-5" />
                                            <p className="text-sm font-medium leading-relaxed text-muted-foreground group-hover:text-foreground transition-colors relative z-10 pl-4 border-l-2 border-primary/20 italic">
                                                "{review.comment}"
                                            </p>
                                        </div>

                                        <div className="flex flex-wrap gap-2 relative z-10">
                                            {review.tip && review.tip > 0 && (
                                                <Badge className="bg-emerald-500/10 text-emerald-500 border-emerald-500/20 font-black text-[9px] uppercase px-3 h-6">
                                                    + ₣{review.tip.toLocaleString()} Tip Logged
                                                </Badge>
                                            )}
                                            {review.tags?.map(tag => (
                                                <Badge key={tag} variant="secondary" className="bg-secondary/50 text-muted-foreground font-bold text-[8px] uppercase h-6 px-3 tracking-widest">
                                                    {tag}
                                                </Badge>
                                            ))}
                                        </div>
                                        
                                        <div className="absolute -right-6 -bottom-6 size-32 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-700"></div>
                                    </div>
                                )) : (
                                    <div className="py-40 text-center flex flex-col items-center justify-center p-10 border-2 border-dashed border-border/50 rounded-[3.5rem] bg-secondary/10 opacity-30 grayscale group hover:opacity-50 transition-all duration-700">
                                        <div className="relative mb-8">
                                            <MessageSquare size={64} className="text-muted-foreground relative z-10" />
                                            <div className="absolute inset-0 bg-primary/10 blur-3xl rounded-full"></div>
                                        </div>
                                        <div className="space-y-2">
                                            <h3 className="text-2xl font-black uppercase tracking-tighter">Manifest Empty</h3>
                                            <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest max-w-[250px] mx-auto leading-relaxed px-6">
                                                {activeFilter === 'All' ? 'No mission verdicts have been recorded in your audit ledger yet.' : `No mission verdicts matching the "${activeFilter}" criteria found.`}
                                            </p>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </section>
                    </div>
                </div>
            </main>

            {/* Platform Integrity Guard */}
            <div className="fixed bottom-24 left-0 right-0 flex justify-center pointer-events-none px-6 z-40">
                <div className="bg-background/80 backdrop-blur-xl border border-border/50 rounded-full px-6 py-2.5 pointer-events-auto flex items-center gap-4 shadow-2xl shadow-black/10 transition-all duration-700">
                    <div className="flex items-center gap-2">
                        <ShieldCheck size={14} className="text-primary" />
                        <span className="text-[9px] font-black uppercase tracking-[0.3em] text-muted-foreground">Audit Node: AM-04</span>
                    </div>
                    <div className="w-px h-3 bg-border"></div>
                    <div className="flex items-center gap-2">
                        <Activity size={14} className="text-primary animate-pulse" />
                        <span className="text-[9px] font-black uppercase tracking-[0.3em] text-muted-foreground">Manifest Ledger Active</span>
                    </div>
                </div>
            </div>
        </div>
    );
}
