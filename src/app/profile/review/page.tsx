'use client';

import { useState, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useUser, useFirestore } from '@/firebase';
import { collection, doc, serverTimestamp } from 'firebase/firestore';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useToast } from '@/hooks/use-toast';
import { ArrowLeft, Star } from 'lucide-react';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import LoadingSpinner from '@/components/loading-spinner';

const formSchema = z.object({
  comment: z.string().min(10, 'Review must be at least 10 characters.'),
  rating: z.number().min(1, 'Please select a rating').max(5),
});

type ReviewFormValue = z.infer<typeof formSchema>;

export default function ReviewPage() {
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [hoverRating, setHoverRating] = useState(0);

  const form = useForm<ReviewFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      comment: '',
      rating: 0,
    },
  });

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.replace('/login?next=' + encodeURIComponent(pathname));
    }
  }, [isUserLoading, user, router]);

  if (isUserLoading || !user) {
    return <LoadingSpinner />;
  }

  const onSubmit = async (data: ReviewFormValue) => {
    setLoading(true);
    try {
      if (!firestore) return;
      const reviewsCollection = collection(firestore, 'reviews');
      const newReviewRef = doc(reviewsCollection);
      
      const reviewData = {
        id: newReviewRef.id,
        userId: user.uid,
        userName: user.displayName || 'Anonymous User',
        userAvatar: user.photoURL || '',
        rating: data.rating,
        comment: data.comment,
        targetId: 'eatalyft-app', // General app review
        targetType: 'app',
        createdAt: serverTimestamp(),
      };

      setDocumentNonBlocking(newReviewRef, reviewData, {});

      toast({
        title: 'Review Submitted!',
        description: 'Thank you for your feedback.',
      });
      router.push('/profile');
    } catch (error) {
      console.error('Error submitting review:', error);
      toast({
        variant: 'destructive',
        title: 'Submission Failed',
        description: (error as Error).message || 'Could not submit your review.',
      });
    } finally {
      setLoading(false);
    }
  };

  const selectedRating = form.watch('rating');

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-sm border-b">
        <div className="container mx-auto flex h-16 items-center">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/profile">
              <ArrowLeft />
              <span className="sr-only">Back to Profile</span>
            </Link>
          </Button>
          <h1 className="text-lg font-bold ml-4">Leave a Review</h1>
        </div>
      </header>
      <main className="flex-1 p-4 md:p-6">
        <div className="container mx-auto max-w-2xl">
          <Card>
            <CardHeader>
                <CardTitle>Share Your Experience</CardTitle>
                <CardDescription>Let us know how we're doing. Your feedback helps us improve.</CardDescription>
            </CardHeader>
            <CardContent>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
                  <FormField
                    control={form.control}
                    name="rating"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Your Rating</FormLabel>
                        <FormControl>
                          <div 
                            className="flex items-center gap-2"
                            onMouseLeave={() => setHoverRating(0)}
                          >
                            {[1, 2, 3, 4, 5].map((star) => (
                              <Star
                                key={star}
                                className={cn(
                                  "h-8 w-8 cursor-pointer transition-colors",
                                  (hoverRating >= star || selectedRating >= star) 
                                    ? "text-yellow-400 fill-yellow-400"
                                    : "text-muted-foreground"
                                )}
                                onMouseEnter={() => setHoverRating(star)}
                                onClick={() => form.setValue('rating', star, { shouldValidate: true })}
                              />
                            ))}
                          </div>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="comment"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Your Review</FormLabel>
                        <FormControl>
                          <Textarea
                            placeholder="Tell us about your experience..."
                            className="resize-none"
                            rows={5}
                            {...field}
                            disabled={loading}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <Button type="submit" className="w-full" disabled={loading}>
                    {loading ? 'Submitting...' : 'Submit Review'}
                  </Button>
                </form>
              </Form>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
