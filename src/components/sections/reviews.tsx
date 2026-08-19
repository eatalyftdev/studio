'use client';

import React, { useMemo } from 'react';
import { AlertCircle, ArrowUpRight, Quote, Star } from 'lucide-react';
import { collection, orderBy, query, where } from 'firebase/firestore';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { AvatarStack } from '@/components/ui/avatar-stack';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/lib/i18n';

interface Testimonial {
  id: string;
  userName: string;
  userRole?: string;
  avatarUrl?: string | null;
  rating?: number;
  content: string;
  isActive: boolean;
  createdAt?: unknown;
}

function initials(name: string) {
  return name.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase() || 'U';
}

function formatCount(value: number) {
  if (value >= 1000) return `${(value / 1000).toFixed(value >= 10000 ? 0 : 1).replace('.0', '')}K+`;
  return `${value}+`;
}

function RatingStars({ rating = 5 }: { rating?: number }) {
  return (
    <div className="flex items-center gap-1" aria-label={`${rating} out of 5 stars`}>
      {Array.from({ length: 5 }).map((_, index) => (
        <Star key={index} className={cn('size-3.5', index < rating ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/25')} />
      ))}
    </div>
  );
}

function TestimonialCard({ testimonial }: { testimonial: Testimonial }) {
  return (
    <article className="group relative flex h-full flex-col justify-between overflow-hidden rounded-[26px] border border-border/60 bg-card p-6 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-primary/20 hover:shadow-xl hover:shadow-primary/5">
      <Quote className="absolute right-5 top-5 size-8 text-primary/10 transition-colors group-hover:text-primary/20" aria-hidden="true" />
      <div>
        <RatingStars rating={testimonial.rating} />
        <p className="mt-5 text-base leading-7 text-foreground/80">“{testimonial.content}”</p>
      </div>
      <div className="mt-8 flex items-center gap-3">
        <Avatar className="size-10 border-2 border-background shadow-sm">
          {testimonial.avatarUrl && <AvatarImage src={testimonial.avatarUrl} alt={testimonial.userName} className="object-cover" />}
          <AvatarFallback className="bg-primary/10 text-xs font-bold text-primary">{initials(testimonial.userName)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-foreground">{testimonial.userName}</p>
          <p className="truncate text-xs text-muted-foreground">{testimonial.userRole || 'EataLyft customer'}</p>
        </div>
        <span className="ml-auto size-2 rounded-full bg-emerald-500" aria-label="Verified feedback" />
      </div>
    </article>
  );
}

export default function ReviewsSection() {
  const firestore = useFirestore();
  const { language } = useTranslation();
  const testimonialsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'testimonials'), where('isActive', '==', true), orderBy('createdAt', 'desc'));
  }, [firestore]);
  const { data, isLoading, error } = useCollection<Testimonial>(testimonialsQuery);

  const testimonials = useMemo(() => (data ?? []).filter((item) => item.id !== '_init' && item.userName && item.content), [data]);
  const displayed = testimonials.slice(0, 3);
  const avatars = testimonials.slice(0, 8).map((item) => ({ name: item.userName, src: item.avatarUrl }));
  const reviewCount = testimonials.length;
  const averageRating = reviewCount ? testimonials.reduce((sum, item) => sum + Math.min(5, Math.max(0, Number(item.rating) || 0)), 0) / reviewCount : 0;
  const isFrench = language === 'fr';

  return (
    <section id="reviews" className="overflow-hidden bg-muted/30 py-20 sm:py-24">
      <div className="container mx-auto px-4 md:px-6">
        <div className="grid items-center gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
          <div className="max-w-xl">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-border/60 bg-background px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
              <Star className="size-3.5 fill-amber-400 text-amber-400" />
              {isFrench ? 'Avis de la communauté' : 'Community reviews'}
            </div>
            <h2 className="max-w-lg text-4xl font-black tracking-tight text-foreground sm:text-5xl">
              {isFrench ? 'Des expériences qui parlent.' : 'Real experiences.\nReal confidence.'}
            </h2>
            <p className="mt-5 max-w-md text-base leading-7 text-muted-foreground">
              {isFrench ? 'Découvrez les retours publiés par les clients et partenaires EataLyft.' : 'See what customers and partners are saying about the focused EataLyft experience.'}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4 rounded-2xl border border-border/60 bg-background p-3 shadow-sm sm:w-fit">
              <AvatarStack avatars={avatars} max={4} />
              <div className="pr-2">
                <p className="text-sm font-bold text-foreground">{reviewCount ? formatCount(reviewCount) : '—'} {isFrench ? 'avis publiés' : 'published reviews'}</p>
                <div className="mt-1 flex items-center gap-2">
                  <RatingStars rating={Math.round(averageRating)} />
                  <span className="text-xs font-semibold text-muted-foreground">{averageRating ? averageRating.toFixed(1) : '—'} / 5</span>
                </div>
              </div>
            </div>

            <p className="mt-4 text-xs text-muted-foreground">
              {isFrench ? 'Les chiffres sont synchronisés avec les témoignages actifs du panneau administrateur.' : 'Metrics are synchronized with active testimonials managed in the admin panel.'}
            </p>
          </div>

          <div>
            {isLoading ? (
              <div className="grid gap-4 sm:grid-cols-3">
                {Array.from({ length: 3 }).map((_, index) => <div key={index} className="h-72 animate-pulse rounded-[26px] bg-background" />)}
              </div>
            ) : error ? (
              <div className="rounded-[26px] border border-border/60 bg-background p-8 text-center text-muted-foreground">
                <AlertCircle className="mx-auto mb-3 size-6" />
                <p className="text-sm">{isFrench ? 'Les avis sont temporairement indisponibles.' : 'Reviews are temporarily unavailable.'}</p>
              </div>
            ) : displayed.length === 0 ? (
              <div className="rounded-[26px] border border-dashed border-border/70 bg-background p-8 text-center text-muted-foreground">
                <p className="text-sm">{isFrench ? 'Les premiers témoignages apparaîtront ici.' : 'Published testimonials will appear here.'}</p>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-3">
                {displayed.map((testimonial) => <TestimonialCard key={testimonial.id} testimonial={testimonial} />)}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
