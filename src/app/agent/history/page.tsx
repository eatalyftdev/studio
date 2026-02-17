'use client';

import React, { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, where } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import { ArrowLeft, Star, Rocket, Trophy, Sun as WbTwilight } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import LoadingSpinner from '@/components/loading-spinner';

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
    { label: 'Speedy', icon: Rocket, tier: 'Top 10%' },
    { label: 'Top Rated', icon: Trophy, tier: 'Elite' },
    { label: 'Early Bird', icon: WbTwilight, tier: 'Morning' },
];

const RatingBar = ({ rating, percentage }: { rating: number, percentage: number}) => (
    <div className="grid grid-cols-[16px_1fr_32px] items-center gap-x-3 text-xs font-medium text-gray-400">
      <span>{rating}</span>
      <Progress value={percentage} className="h-1.5 bg-white/10" />
      <span className="text-right">{percentage.toFixed(0)}%</span>
    </div>
);


export default function AgentHistoryPage() {
    const router = useRouter();
    const { user } = useUser();
    const firestore = useFirestore();

    const reviewsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        // Corrected: Querying top-level reviews collection by targetId
        return query(
            collection(firestore, 'reviews'), 
            where('targetId', '==', user.uid),
            orderBy('createdAt', 'desc')
        );
    }, [user, firestore]);

    const { data: reviews, isLoading: areReviewsLoading } = useCollection<Review>(reviewsQuery);
    
    const filteredReviews = reviews?.filter(r => r.id !== '_init') || [];
    const totalReviews = filteredReviews.length;

    const { averageRating, ratingDistribution } = useMemo(() => {
        if (totalReviews === 0) {
            return { averageRating: 0, ratingDistribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 } };
        }
        const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
        const sum = filteredReviews.reduce((acc, review) => {
            const rating = Math.round(review.rating);
            if (rating >= 1 && rating <= 5) {
                counts[rating]++;
            }
            return acc + review.rating;
        }, 0);

        return {
            averageRating: sum / totalReviews,
            ratingDistribution: {
                5: (counts[5] / totalReviews) * 100,
                4: (counts[4] / totalReviews) * 100,
                3: (counts[3] / totalReviews) * 100,
                2: (counts[2] / totalReviews) * 100,
                1: (counts[1] / totalReviews) * 100,
            }
        };
    }, [filteredReviews, totalReviews]);
    
    if (areReviewsLoading) {
        return <LoadingSpinner />;
    }

    return (
        <div className="relative flex h-full min-h-screen w-full flex-col overflow-x-hidden max-w-md mx-auto shadow-2xl pb-20 bg-background-dark text-white">
            <header className="sticky top-0 z-50 flex items-center bg-background-dark/95 backdrop-blur-md p-4 pb-2 justify-between border-b border-white/5">
                <Button variant="ghost" size="icon" className="text-white shrink-0 rounded-full" onClick={() => router.back()}>
                    <ArrowLeft />
                </Button>
                <h2 className="text-lg font-bold leading-tight flex-1 text-center pr-12">Reviews</h2>
            </header>

            <main className="flex-1">
                <div className="flex flex-col p-4 pt-6">
                    <div className="flex flex-wrap items-center justify-center gap-6">
                        <div className="flex flex-col items-center justify-center gap-1 bg-surface-dark/50 dark:bg-surface-dark rounded-2xl p-6 min-w-[140px] border border-primary/10 shadow-[0_0_30px_-10px_rgba(242,13,13,0.3)]">
                            <p className="text-primary text-5xl font-bold leading-tight tracking-[-0.033em]">{averageRating.toFixed(1)}</p>
                            <div className="flex gap-0.5 my-1">
                                {Array.from({ length: 5 }).map((_, i) => (
                                    <Star key={i} className={cn("text-primary h-5 w-5", i < Math.round(averageRating) ? "fill-current" : "")} />
                                ))}
                            </div>
                            <p className="text-gray-400 text-xs font-medium">{totalReviews} Reviews</p>
                        </div>
                        <div className="flex-1 grid grid-cols-[16px_1fr_32px] items-center gap-y-2 gap-x-3 w-full">
                            <RatingBar rating={5} percentage={ratingDistribution[5]} />
                            <RatingBar rating={4} percentage={ratingDistribution[4]} />
                            <RatingBar rating={3} percentage={ratingDistribution[3]} />
                            <RatingBar rating={2} percentage={ratingDistribution[2]} />
                            <RatingBar rating={1} percentage={ratingDistribution[1]} />
                        </div>
                    </div>
                </div>

                <div className="h-px bg-white/10 mx-4 my-2"></div>
                
                <div>
                    <div className="flex justify-between items-center px-4 pt-4 pb-2">
                        <h3 className="tracking-tight text-xl font-bold leading-tight">Achievements</h3>
                        <a className="text-primary text-sm font-medium" href="#">View All</a>
                    </div>
                    <div className="grid grid-cols-3 gap-3 p-4">
                        {achievements.map(ach => (
                             <div key={ach.label} className="flex flex-col items-center gap-2 p-3 rounded-xl bg-surface-dark border border-white/5 shadow-sm">
                                <div className={cn("w-12 h-12 flex items-center justify-center rounded-full bg-primary/10 text-primary")}>
                                   <ach.icon />
                                </div>
                                <div className="text-center">
                                    <p className="text-sm font-bold leading-tight">{ach.label}</p>
                                    <p className="text-primary/70 text-[10px] font-medium uppercase tracking-wide mt-0.5">{ach.tier}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                 <div className="h-2 bg-black/20 my-2"></div>

                 <div className="sticky top-[65px] z-40 bg-background-dark py-3 pl-4 border-b border-white/5">
                    <div className="flex gap-3 overflow-x-auto no-scrollbar pr-4">
                        <button className="shrink-0 rounded-full bg-primary px-5 py-2 text-sm font-bold text-white shadow-lg shadow-primary/20">All</button>
                        <button className="shrink-0 rounded-full border border-white/20 bg-transparent px-5 py-2 text-sm font-medium text-gray-300 hover:bg-white/5 transition-colors">Positive</button>
                        <button className="shrink-0 rounded-full border border-white/20 bg-transparent px-5 py-2 text-sm font-medium text-gray-300 hover:bg-white/5 transition-colors">Negative</button>
                        <button className="shrink-0 rounded-full border border-white/20 bg-transparent px-5 py-2 text-sm font-medium text-gray-300 hover:bg-white/5 transition-colors">Tips</button>
                    </div>
                </div>

                <div className="flex flex-col gap-4 p-4">
                    <h3 className="tracking-tight text-xl font-bold leading-tight mb-1">Recent Feedback</h3>
                     {filteredReviews.length > 0 ? filteredReviews.map(review => (
                        <div key={review.id} className="flex flex-col gap-3 rounded-xl bg-surface-dark p-4 border border-white/5 shadow-sm">
                            <div className="flex items-start justify-between">
                                <div className="flex items-center gap-3">
                                     <Avatar className="h-10 w-10">
                                        <AvatarImage src={review.userAvatar} />
                                        <AvatarFallback>{review.userName?.[0]}</AvatarFallback>
                                    </Avatar>
                                    <div>
                                        <p className="text-sm font-bold leading-none">{review.userName}</p>
                                        <p className="text-xs text-gray-400 mt-1">{review.createdAt ? formatDistanceToNow(review.createdAt.toDate(), { addSuffix: true }) : 'just now'}</p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-1 bg-primary/10 px-2 py-1 rounded-md">
                                    <p className="text-xs font-bold text-primary">{review.rating.toFixed(1)}</p>
                                    <Star className="text-primary h-3 w-3 fill-current" />
                                </div>
                            </div>
                            <p className="text-sm font-normal leading-relaxed text-gray-200">
                                {review.comment}
                            </p>
                             {(review.tip || (review.tags && review.tags.length > 0)) && (
                                <div className="flex items-center gap-2 mt-1">
                                    {review.tip && review.tip > 0 && <span className="inline-flex items-center rounded-md bg-green-500/10 px-2 py-1 text-xs font-medium text-green-400 ring-1 ring-inset ring-green-500/20">+₣{review.tip.toFixed(2)} Tip</span>}
                                    {review.tags?.map(tag => (
                                        <span key={tag} className="inline-flex items-center rounded-md bg-white/5 px-2 py-1 text-xs font-medium text-gray-400 ring-1 ring-inset ring-white/10">{tag}</span>
                                    ))}
                                </div>
                            )}
                        </div>
                    )) : (
                        <p className="text-center py-10 text-gray-400">No reviews yet.</p>
                    )}
                </div>
            </main>
        </div>
    );
}
