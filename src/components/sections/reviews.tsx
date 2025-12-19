
'use client';

import { Star } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useCollection, useFirestore, useMemoFirebase } from "@/firebase";
import { collection, query, orderBy, limit } from "firebase/firestore";

type Review = {
  id: string;
  userName: string;
  userAvatar?: string;
  rating: number;
  comment: string;
  createdAt: any;
};

function ReviewCard({ review }: { review: Review }) {
  const getInitials = (name: string) => {
    if (!name) return 'U';
    const names = name.split(' ');
    const first = names[0] ? names[0].charAt(0) : '';
    const last = names.length > 1 && names[names.length - 1] ? names[names.length - 1].charAt(0) : '';
    return `${first}${last}`.toUpperCase();
  };

  return (
    <Card className="flex flex-col">
      <CardHeader>
        <div className="flex items-center gap-4">
          <Avatar>
            <AvatarImage src={review.userAvatar} alt={review.userName} />
            <AvatarFallback>{getInitials(review.userName)}</AvatarFallback>
          </Avatar>
          <div>
            <p className="font-semibold">{review.userName}</p>
            <p className="text-sm text-muted-foreground">
              {review.createdAt ? new Date(review.createdAt.seconds * 1000).toLocaleDateString() : 'Just now'}
            </p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex-1 flex flex-col justify-between">
        <p className="text-muted-foreground mb-4">"{review.comment}"</p>
        <div className="flex items-center gap-1">
          {Array.from({ length: 5 }).map((_, i) => (
            <Star
              key={i}
              className={`h-5 w-5 ${
                i < review.rating ? "text-yellow-400 fill-yellow-400" : "text-muted-foreground"
              }`}
            />
          ))}
        </div>
      </CardContent>
    </Card>
  );
}


export default function ReviewsSection() {
  const firestore = useFirestore();
  // Fetching reviews from a specific vendor's subcollection to ensure a valid path.
  // In a real app, this might be dynamic based on the context.
  const reviewsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'vendors/vendor-1/reviews'), orderBy('createdAt', 'desc'), limit(3));
  }, [firestore]);

  const { data: reviews, isLoading } = useCollection<Review>(reviewsQuery);


  return (
    <section id="reviews" className="py-16 lg:py-24 bg-background">
      <div className="container mx-auto px-4 md:px-6">
        <div className="text-center mb-12">
          <h2 className="text-4xl font-bold font-headline text-foreground">
            What Our Users Are Saying
          </h2>
          <p className="text-lg text-muted-foreground mt-2 font-body max-w-2xl mx-auto">
            We're building more than an app; we're building a community.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {isLoading && Array.from({length: 3}).map((_, i) => <Card key={i} className="h-64 animate-pulse bg-muted"/>)}
          {reviews && reviews.filter(r => r.id !== '_init').map((review) => (
            <ReviewCard key={review.id} review={review} />
          ))}
           {!isLoading && reviews?.filter(r => r.id !== '_init').length === 0 && (
            <p className="col-span-3 text-center text-muted-foreground">No reviews yet. Be the first to leave one!</p>
           )}
        </div>
      </div>
    </section>
  );
}
