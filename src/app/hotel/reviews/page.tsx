'use client';

/**
 * @fileOverview Hospitality Reputation Intelligence Hub.
 * High-fidelity terminal for hotel managers to audit guest feedback.
 * Synchronized with the global mission manifest and trust grid.
 */

import React, { useMemo, useState, useEffect } from 'react';
import { useUser, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, where, orderBy, limit } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { 
    Star, 
    MessageSquare, 
    TrendingUp, 
    ArrowLeft, 
    ShieldCheck, 
    Activity, 
    Quote, 
    Award,
    Filter,
    Clock,
    Search
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatDistanceToNow } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Progress } from '@/components/ui/progress';
import { useRouter } from 'next/navigation';
import { Input } from '@/components/ui/input';

type Review = {
    id: string;
    userName: string;
    rating: number;
    comment: string;
    userAvatar?: string;
    createdAt?: any;
    targetId: string;
};

const RatingBar = ({ rating, percentage }: { rating: number, percentage: number}) => (
    <div className="grid grid-cols-[16px_1fr_32px] items-center gap-x-4 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
      <span className="shrink-0">{rating}</span>
      <Progress value={percentage} className="h-1.5 bg-secondary" />
      <span className="text-right shrink-0 opacity-60">{percentage.toFixed(0)}%</span>
    </div>
);

export default function HotelReviewsPage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const router = useRouter();
    const [searchQuery, setSearchQuery] = useState('');

    const reviewsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(
            collection(firestore, 'reviews'), 
            where('targetId', '==', user.uid),
            orderBy('createdAt', 'desc')
        );
    }, [user, firestore]);

    const { data: rawReviews, isLoading } = useCollection<Review>(reviewsQuery);

    const { averageRating, ratingDistribution, reviews } = useMemo(() => {
        const valid = rawReviews?.filter(r => r.id !== '_init') || [];
        if (valid.length === 0) {
            return { averageRating: 0, ratingDistribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 }, reviews: [] };
        }

        const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
        const sum = valid.reduce((acc, review) => {
            const r = Math.round(review.rating);
            if (r >= 1 && r <= 5) counts[r]++;
            return acc + review.rating;
        }, 0);

        return {
            averageRating: sum / valid.length,
            ratingDistribution: {
                5: (counts[5] / valid.length) * 100,
                4: (counts[4] / valid.length) * 100,
                3: (counts[3] / valid.length) * 100,
                2: (counts[2] / valid.length) * 100,
                1: (counts[1] / valid.length) * 100,
            },
            reviews: valid
        };
    }, [rawReviews]);

    const filteredReviews = useMemo(() => {
        if (!searchQuery.trim()) return reviews;
        const q = searchQuery.toLowerCase();
        return reviews.filter(r => 
            (r.userName || '').toLowerCase().includes(q) || 
            (r.comment || '').toLowerCase().includes(q)
        );
    }, [reviews, searchQuery]);

    if (isUserLoading || isLoading) return <LoadingSpinner />;

    return (
        <div className="flex-1 flex flex-col space-y-10 animate-in fade-in duration-1000 p-6 md:p-10">
            <header className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                <div className="flex items-center gap-4">
                    <div className="size-14 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-xl border border-primary/10">
                        <Star size={28} />
                    </div>
                    <div>
                        <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground">Trust Reports</h2>
                        <p className="text-xs font-bold uppercase tracking-widest mt-1 opacity-60">Verified property reputation manifest</p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <div className="relative group sm:w-64">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <Input 
                            className="h-12 pl-11 rounded-2xl bg-card border-border/50 shadow-inner font-bold text-sm focus-visible:ring-primary/20" 
                            placeholder="Search verdicts..." 
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                        />
                    </div>
                    <Badge variant="outline" className="hidden md:flex h-12 px-5 rounded-2xl font-black text-[9px] uppercase tracking-[0.3em] bg-background border-primary/20 text-primary">
                        <ShieldCheck size={14} className="mr-2" /> AUDIT SYNC ACTIVE
                    </Badge>
                </div>
            </header>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
                {/* Stats Ledger */}
                <aside className="lg:col-span-4 space-y-8">
                    <Card className="border-none shadow-2xl bg-card rounded-[3rem] overflow-hidden relative group">
                        <div className="absolute top-0 left-0 w-full h-1.5 bg-primary"></div>
                        <CardContent className="p-10 flex flex-col items-center text-center gap-6 relative z-10">
                            <div className="relative">
                                <div className="absolute inset-0 bg-primary/10 rounded-full blur-3xl animate-pulse"></div>
                                <div className="relative text-7xl font-black tracking-tighter text-foreground">
                                    {averageRating.toFixed(1)}
                                </div>
                            </div>
                            <div className="flex gap-1.5">
                                {Array.from({ length: 5 }).map((_, i) => (
                                    <Star key={i} className={cn("size-6 transition-all duration-500", i < Math.round(averageRating) ? "text-primary fill-primary" : "text-border")} />
                                ))}
                            </div>
                            <div className="space-y-1">
                                <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.4em] opacity-60">Verified Trust Score</p>
                                <p className="text-xs font-bold uppercase tracking-widest text-primary">Based on {reviews.length} missions</p>
                            </div>
                        </CardContent>
                        <div className="absolute -right-6 -bottom-6 size-32 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                    </Card>

                    <Card className="border-none shadow-sm bg-secondary/30 rounded-[2.5rem] overflow-hidden">
                        <CardHeader className="pb-4">
                            <CardTitle className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Distribution Matrix</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <RatingBar rating={5} percentage={ratingDistribution[5]} />
                            <RatingBar rating={4} percentage={ratingDistribution[4]} />
                            <RatingBar rating={3} percentage={ratingDistribution[3]} />
                            <RatingBar rating={2} percentage={ratingDistribution[2]} />
                            <RatingBar rating={1} percentage={ratingDistribution[1]} />
                        </CardContent>
                    </Card>

                    <div className="p-8 rounded-[2.5rem] bg-primary/5 border border-primary/10 text-center space-y-4 shadow-inner">
                        <div className="size-12 rounded-xl bg-background mx-auto flex items-center justify-center border border-border/50 text-primary shadow-sm">
                            <ShieldCheck size={24} />
                        </div>
                        <h4 className="text-sm font-black uppercase tracking-widest text-foreground">Reputation Guard</h4>
                        <p className="text-[9px] text-muted-foreground font-medium px-4 leading-relaxed uppercase tracking-widest opacity-60">
                            Verdicts are immutable once synchronized with the grid. Professional excellence is the platform baseline.
                        </p>
                    </div>
                </aside>

                {/* Feedback Feed */}
                <div className="lg:col-span-8 space-y-6">
                    <div className="flex items-center justify-between px-1">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground">Recent Verdict Manifest</h3>
                        <Activity size={14} className="text-primary animate-pulse" />
                    </div>

                    <div className="space-y-4">
                        {filteredReviews.length > 0 ? filteredReviews.map((review) => (
                            <div key={review.id} className="group relative bg-card border border-border/50 hover:border-primary/30 transition-all duration-700 rounded-[2.5rem] p-8 shadow-sm hover:shadow-xl overflow-hidden active:scale-[0.99]">
                                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary to-transparent opacity-20"></div>
                                
                                <div className="flex justify-between items-start relative z-10">
                                    <div className="flex items-center gap-5">
                                        <Avatar className="size-14 border-2 border-primary/10 p-0.5 rounded-2xl shadow-lg transition-transform group-hover:scale-110 duration-500">
                                            <AvatarImage src={review.userAvatar} className="object-cover" />
                                            <AvatarFallback className="font-black bg-secondary text-primary text-xs uppercase">{review.userName[0]}</AvatarFallback>
                                        </Avatar>
                                        <div className="space-y-1">
                                            <h4 className="font-black text-lg uppercase tracking-tighter text-foreground group-hover:text-primary transition-colors">{review.userName}</h4>
                                            <div className="flex items-center gap-3">
                                                <div className="flex gap-0.5">
                                                    {Array.from({length: 5}).map((_, i) => (
                                                        <Star key={i} size={10} className={cn("transition-all", i < review.rating ? "text-primary fill-primary" : "text-border")} />
                                                    ))}
                                                </div>
                                                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-40">
                                                    {review.createdAt ? formatDistanceToNow(review.createdAt.toDate(), { addSuffix: true }).replace('about ', '') : 'just now'}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                    <Badge variant="outline" className="text-[8px] font-black uppercase h-5 border-border/50 opacity-40 group-hover:opacity-100 transition-opacity">
                                        Ref: #{review.id.substring(0,6).toUpperCase()}
                                    </Badge>
                                </div>

                                <div className="mt-6 relative">
                                    <Quote className="absolute -left-2 -top-2 size-10 text-primary opacity-5" />
                                    <p className="text-sm font-medium leading-relaxed text-muted-foreground group-hover:text-foreground transition-colors relative z-10 pl-6 border-l-2 border-primary/20 italic">
                                        "{review.comment}"
                                    </p>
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
                                    <h3 className="text-2xl font-black uppercase tracking-tighter">Ledger Quiescent</h3>
                                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest max-w-[250px] mx-auto leading-relaxed">
                                        No mission verdicts have been recorded in your audit ledger yet.
                                    </p>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
