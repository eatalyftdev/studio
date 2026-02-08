
'use client';

import React from "react";
import { Star, Quote as QuoteIcon, AlertCircle } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useCollection, useFirestore, useMemoFirebase } from "@/firebase";
import { collection, query, orderBy, limit, where } from "firebase/firestore";
import { cn } from "@/lib/utils";

type Testimonial = {
  id: string;
  userName: string;
  userRole: string;
  avatarUrl?: string;
  rating: number;
  content: string;
  isActive: boolean;
  createdAt: any;
};

function TestimonialCard({ testimonial }: { testimonial: Testimonial }) {
  return (
    <Card className="flex flex-col h-full bg-card border-border/50 hover:border-primary/30 transition-all duration-[length:700ms] group rounded-[2rem] shadow-sm relative overflow-hidden">
      <div className="absolute top-6 right-6 opacity-5 group-hover:opacity-10 transition-opacity">
        <QuoteIcon size={40} className="text-primary rotate-180" />
      </div>
      <CardHeader className="relative z-10 pb-4">
        <div className="flex items-center gap-4">
          <div className="relative">
            <Avatar className="size-12 border-2 border-primary/20 p-0.5 shadow-md">
                <AvatarImage src={testimonial.avatarUrl} alt={testimonial.userName} className="object-cover" />
                <AvatarFallback className="font-black bg-secondary text-primary uppercase">{testimonial.userName?.[0] || 'U'}</AvatarFallback>
            </Avatar>
            <div className="absolute -bottom-1 -right-1 size-4 bg-green-500 rounded-full border-2 border-background"></div>
          </div>
          <div>
            <p className="font-black text-sm uppercase tracking-tighter text-foreground truncate max-w-[150px]">{testimonial.userName}</p>
            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">
              {testimonial.userRole || 'Platform User'}
            </p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex-1 flex flex-col justify-between relative z-10">
        <div className="space-y-4">
            <div className="flex items-center gap-1">
                {Array.from({ length: 5 }).map((_, i) => (
                    <Star
                    key={i}
                    className={cn(
                        "size-3 transition-transform duration-[length:700ms] group-hover:scale-110",
                        i < testimonial.rating ? "text-amber-500 fill-amber-500" : "text-border fill-border"
                    )}
                    />
                ))}
            </div>
            <p className="text-muted-foreground text-sm font-medium leading-relaxed italic line-clamp-4">
                "{testimonial.content}"
            </p>
        </div>
        <div className="mt-6 flex items-center justify-between">
            <span className="text-[8px] font-black uppercase tracking-[0.3em] text-primary">Verified Feedback</span>
            <div className="size-1.5 rounded-full bg-primary/20"></div>
        </div>
      </CardContent>
      <div className="absolute -right-4 -bottom-4 size-16 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-[length:700ms]"></div>
    </Card>
  );
}

export default function ReviewsSection() {
  const firestore = useFirestore();

  const testimonialsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(
        collection(firestore, 'testimonials'), 
        where('isActive', '==', true),
        orderBy('createdAt', 'desc'), 
        limit(3)
    );
  }, [firestore]);

  const { data: testimonials, isLoading, error } = useCollection<Testimonial>(testimonialsQuery);

  const filteredTestimonials = React.useMemo(() => {
      return testimonials?.filter(t => t.id !== '_init' && t.userName) || [];
  }, [testimonials]);

  if (error) {
      console.error("Reviews Section Sync Failure:", error);
      return (
          <div className="py-10 text-center opacity-40">
              <AlertCircle className="mx-auto size-8 mb-2" />
              <p className="text-[10px] font-black uppercase tracking-widest">Reviews Node Offline</p>
          </div>
      );
  }

  if (!isLoading && filteredTestimonials.length === 0) return null;

  return (
    <section id="reviews" className="py-24 bg-background">
      <div className="container mx-auto px-4 md:px-6">
        <div className="text-center mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-secondary text-muted-foreground text-[10px] font-black uppercase tracking-widest mb-4 border border-border/50">
            <Star size={12} className="text-amber-500" /> Community Verdict
          </div>
          <h2 className="text-4xl md:text-5xl font-black font-headline text-foreground uppercase tracking-tight leading-none">
            Ecosystem <br/> <span className="text-primary">Intelligence</span>
          </h2>
          <p className="text-lg text-muted-foreground mt-4 font-medium max-w-2xl mx-auto">
            Insights from users driving the future of urban connectivity in the sub-region.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {isLoading ? (
            Array.from({length: 3}).map((_, i) => (
                <div key={i} className="h-64 rounded-[2rem] bg-secondary/50 animate-pulse border border-border/50 shadow-sm" />
            ))
          ) : (
            filteredTestimonials.map((testimonial) => (
              <TestimonialCard key={testimonial.id} testimonial={testimonial} />
            ))
          )}
        </div>
      </div>
    </section>
  );
}
