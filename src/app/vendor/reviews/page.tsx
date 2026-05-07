'use client';

import React, { useMemo, useState, useEffect } from 'react';
import { Star } from 'lucide-react';
import { useUser, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';

type Review = {
    id: string;
    userName: string;
    rating: number;
    comment: string;
    createdAt?: { toDate: () => Date };
    userAvatar?: string;
};

const RatingBar = ({ rating, percentage }: { rating: number, percentage: number}) => (
    <div className="flex items-center gap-2 text-xs text-muted-foreground">
      <span className="w-2 font-bold">{rating}</span>
      <Progress value={percentage} className="h-2 flex-1 bg-secondary" />
      <span className="w-8 text-right">{percentage.toFixed(0)}%</span>
    </div>
);

export default function VendorReviewsPage() {
    const { user } = useUser();
    const firestore = useFirestore();
    const [isDark, setIsDark] = useState(true);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'dark';
        setIsDark(theme === 'dark');
    }, []);

    const reviewsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(collection(firestore, 'vendors', user.uid, 'reviews'), orderBy('createdAt', 'desc'));
    }, [user, firestore]);
    
    const { data: reviews, isLoading: areReviewsLoading } = useCollection<Review>(reviewsQuery);

    const filteredReviews = reviews?.filter(r => r.id !== '_init') || [];
    const totalReviews = filteredReviews.length;
    
    const averageRating = useMemo(() => {
        if (totalReviews === 0) return 0;
        return filteredReviews.reduce((sum, review) => sum + review.rating, 0) / totalReviews;
    }, [filteredReviews, totalReviews]);

    const ratingDistribution = useMemo(() => {
        if (totalReviews === 0) {
            return { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
        }
        const counts = filteredReviews.reduce((acc, review) => {
            const rating = Math.round(review.rating);
            if (rating >= 1 && rating <= 5) {
                acc[rating] = (acc[rating] || 0) + 1;
            }
            return acc;
        }, {} as Record<number, number>);

        return {
            5: ((counts[5] || 0) / totalReviews) * 100,
            4: ((counts[4] || 0) / totalReviews) * 100,
            3: ((counts[3] || 0) / totalReviews) * 100,
            2: ((counts[2] || 0) / totalReviews) * 100,
            1: ((counts[1] || 0) / totalReviews) * 100,
        };
    }, [filteredReviews, totalReviews]);

    if (areReviewsLoading) {
        return <LoadingSpinner />;
    }

    return (
        <div className={cn("flex-1 space-y-6 p-4 pt-6 md:p-8 min-h-screen", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>
            <h2 className="text-3xl font-bold tracking-tight">Customer Reviews</h2>
            <Card>
                <CardHeader>
                    <CardTitle>Overall Rating</CardTitle>
                </CardHeader>
                <CardContent>
                     {totalReviews > 0 ? (
                        <div className="grid md:grid-cols-2 gap-8">
                            <div className="flex flex-col items-center justify-center">
                                <span className="text-6xl font-bold tracking-tighter">{averageRating.toFixed(1)}</span>
                                <div className="flex text-yellow-400 text-2xl mt-1">
                                    {Array.from({ length: 5 }).map((_, i) => (
                                        <Star key={i} className={cn("fill-current", i < Math.round(averageRating) ? "text-yellow-400" : "text-muted-foreground/30")} />
                                    ))}
                                </div>
                                <span className="text-muted-foreground text-sm mt-2">{totalReviews} Review{totalReviews !== 1 && 's'}</span>
                            </div>
                            <div className="flex flex-col gap-2">
                                <RatingBar rating={5} percentage={ratingDistribution[5]} />
                                <RatingBar rating={4} percentage={ratingDistribution[4]} />
                                <RatingBar rating={3} percentage={ratingDistribution[3]} />
                                <RatingBar rating={2} percentage={ratingDistribution[2]} />
                                <RatingBar rating={1} percentage={ratingDistribution[1]} />
                            </div>
                        </div>
                    ) : (
                        <p className="text-center text-muted-foreground p-8">No reviews have been submitted yet.</p>
                    )}
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>All Reviews</CardTitle>
                </CardHeader>
                <CardContent className="space-y-6">
                    {filteredReviews.length > 0 ? (
                        filteredReviews.map(review => (
                            <div key={review.id} className="border-b pb-6 last:border-b-0">
                                <div className="flex items-start justify-between mb-2">
                                    <div className="flex items-center gap-3">
                                        <Avatar className="w-10 h-10">
                                            <AvatarImage src={review.userAvatar} />
                                            <AvatarFallback>{(review.userName?.charAt(0) ?? "U").toUpperCase()}</AvatarFallback>
                                        </Avatar>
                                        <div>
                                            <h4 className="font-bold text-sm">{review.userName || 'Anonymous'}</h4>
                                            <span className="text-xs text-muted-foreground">{review.createdAt?.toDate().toLocaleDateString()}</span>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-1 text-yellow-400">
                                        {Array.from({length: 5}).map((_, i) => <Star key={i} className={cn("h-4 w-4", i < review.rating ? 'fill-current' : 'text-muted-foreground/30')} />)}
                                    </div>
                                </div>
                                <p className="text-sm text-muted-foreground pl-13">{review.comment}</p>
                            </div>
                        ))
                    ) : (
                         <p className="text-center text-muted-foreground p-8">No reviews to display.</p>
                    )}
                </CardContent>
            </Card>
        </div>
    )
}
