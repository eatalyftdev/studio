'use client';

import React from 'react';
import {
  Star,
  Reply,
  MoreVertical,
  Edit,
  Flag,
  ThumbsUp,
  ChevronDown,
  SlidersHorizontal,
  ArrowUpDown,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Progress } from '@/components/ui/progress';

const mockReviews = [
  {
    id: 1,
    name: 'Emily R.',
    avatarUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuAXpKVcZ15ut7B8vw3nVyQSws4co-jZct_Qe-se8Z1ycn8sxveCTXDgqF-8htb7JkhlOu1zsGdZO2VhflU8yBEBgWDWf7ZMtYaWGPrQ0yBBlTewa-pFR8YDH2l4hDtaT6JHM0hKL-9NvL8Dv7qq9Pn5SZo8LX9cmQSfk2LsVgc0Lp_ok2Z2HiF5SmfpOX7A2v-qI9JMqiVFvYBC-6ZHYM_Vx19i8urMyrn-r6w8VxTtIU_V1nguR-2HtJXR6DrcIsRUeS3WEAD8ZA',
    date: '2h ago',
    rating: 5,
    comment:
      'Absolutely obsessed with the Tiramisu! The delivery was faster than expected and the packaging kept everything perfect. Will definitely be a regular. 🍝🍷',
    replied: false,
  },
  {
    id: 2,
    name: 'John D.',
    avatarUrl: '', // Will use fallback
    date: '1d ago',
    rating: 4,
    comment:
      "The Margherita Pizza was good, but slightly cold when it arrived. The crust was perfect though! Maybe consider insulated bags for longer trips?",
    replied: true,
    replyText:
      "Hi John, thank you for the feedback! We apologize for the temperature issue. We're upgrading our delivery bags this week to ensure piping hot pizza every time. Hope you try us again!",
  },
  {
    id: 3,
    name: 'Marcus K.',
    avatarUrl: '',
    date: '2d ago',
    rating: 2,
    comment:
      'Portion size was very small for the price. I ordered the "Large" pasta but it looked like an appetizer. Disappointed given the hype.',
    replied: false,
    needsReply: true,
  },
   {
    id: 4,
    name: 'Sarah L.',
    avatarUrl: '',
    date: '3d ago',
    rating: 5,
    comment: 'Best risotto in town!',
    replied: false,
    tags: ['Risotto ai Funghi'],
  },
];

const RatingBar = ({ rating, percentage }: { rating: number, percentage: number}) => (
  <div className="flex items-center gap-2 text-xs text-white/60">
    <span className="w-2 font-bold">{rating}</span>
    <Progress value={percentage} className="h-1.5 flex-1 bg-white/10" indicatorClassName="bg-primary" />
  </div>
);


export default function VendorReviewsPage() {
  return (
    <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
      <section>
        <div className="bg-card rounded-xl p-5 border border-border shadow-lg shadow-black/10">
          <div className="flex items-start justify-between">
            <div className="flex flex-col">
              <h3 className="text-lg font-bold mb-1">Overall Rating</h3>
              <div className="flex items-end gap-2">
                <span className="text-5xl font-bold tracking-tighter">4.9</span>
                <div className="flex flex-col mb-1.5">
                  <div className="flex text-yellow-500 mb-0.5">
                    {[...Array(5)].map((_, i) => (
                      <Star key={i} className={`w-5 h-5 ${i < 4 ? 'fill-current' : ''} ${i === 4 ? 'fill-current text-yellow-500/50' : ''}`} />
                    ))}
                  </div>
                  <span className="text-muted-foreground text-xs font-medium">
                    142 Reviews
                  </span>
                </div>
              </div>
            </div>
            <div className="flex-1 max-w-[160px] flex flex-col gap-1.5 pt-1">
                <RatingBar rating={5} percentage={85} />
                <RatingBar rating={4} percentage={10} />
                <RatingBar rating={3} percentage={3} />
                <RatingBar rating={2} percentage={1} />
                <RatingBar rating={1} percentage={1} />
            </div>
          </div>
        </div>
      </section>
      
      <section className="sticky top-0 z-20 -mx-4 px-4 py-2 bg-background/95 backdrop-blur-sm md:top-auto md:relative md:mx-0 md:px-0 md:py-0">
        <div className="flex items-center gap-3 overflow-x-auto scrollbar-hide pb-2">
          <Button variant="outline" size="icon" className="shrink-0">
            <SlidersHorizontal />
          </Button>
          <Button className="shrink-0" variant="default">All Reviews</Button>
          <Button className="shrink-0 whitespace-nowrap" variant="secondary">Unreplied <span className="bg-red-500/20 text-primary text-xs font-bold px-1.5 py-0.5 rounded ml-1">3</span></Button>
          <Button className="shrink-0" variant="secondary">5 Stars</Button>
          <Button className="shrink-0" variant="secondary">Photos Only</Button>
        </div>
        <div className="flex items-center justify-between mt-2 px-1">
          <p className="text-muted-foreground text-xs font-medium uppercase tracking-wider">
            Sorted by: <span className="text-foreground">Newest First</span>
          </p>
          <ArrowUpDown className="text-muted-foreground h-4 w-4" />
        </div>
      </section>

      <section className="flex flex-col gap-4">
        {mockReviews.map((review) => (
          <article key={review.id} className={`bg-card rounded-xl p-5 border ${review.needsReply ? 'border-red-500/20' : 'border-border'} relative overflow-hidden`}>
            {review.needsReply && <div className="absolute top-0 right-0 w-16 h-16 bg-red-500/5 rounded-bl-full -mr-8 -mt-8"></div>}
             <div className="flex items-start justify-between mb-3 relative z-10">
                <div className="flex items-center gap-3">
                    <Avatar className="h-10 w-10">
                        <AvatarImage src={review.avatarUrl} />
                        <AvatarFallback>{review.name.split(' ').map(n => n[0]).join('')}</AvatarFallback>
                    </Avatar>
                     <div>
                        <h4 className="font-bold text-sm">{review.name}</h4>
                        <div className="flex items-center gap-2">
                            <span className="text-xs text-muted-foreground">Verified Order • {review.date}</span>
                        </div>
                    </div>
                </div>
                 <div className="bg-secondary px-2 py-1 rounded-md border border-border">
                    <div className="flex text-yellow-500">
                        {[...Array(5)].map((_, i) => (
                            <Star key={i} className={`w-3.5 h-3.5 ${i < review.rating ? 'fill-current' : 'text-muted-foreground'}`} />
                        ))}
                    </div>
                </div>
            </div>
            <p className="text-foreground/90 text-sm leading-relaxed mb-4 relative z-10">{review.comment}</p>
            {review.tags && (
                <div className="flex gap-2 mb-4">
                    {review.tags.map(tag => (
                        <span key={tag} className="text-xs px-2 py-1 rounded bg-secondary text-muted-foreground">{tag}</span>
                    ))}
                </div>
            )}
            {review.replied ? (
                <>
                    <div className="bg-secondary/50 rounded-lg p-3 mb-4 border-l-2 border-primary">
                        <div className="flex items-center justify-between mb-1">
                             <span className="text-primary text-xs font-bold uppercase tracking-wider flex items-center gap-1">
                                You replied
                            </span>
                            <span className="text-xs text-muted-foreground/50">Yesterday</span>
                        </div>
                        <p className="text-muted-foreground text-xs italic">{review.replyText}</p>
                    </div>
                     <div className="flex items-center gap-3 border-t border-border pt-3">
                        <Button variant="ghost" size="sm" className="flex items-center gap-1 text-muted-foreground hover:text-foreground">
                            <Edit className="h-4 w-4"/> Edit Reply
                        </Button>
                        <div className="ml-auto flex gap-2">
                            <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-foreground">
                                <Flag className="h-4 w-4"/>
                            </Button>
                        </div>
                    </div>
                </>
            ) : (
                <div className="flex items-center gap-3 border-t border-border pt-3 relative z-10">
                     <Button className="flex-1" variant={review.needsReply ? 'secondary' : 'default'} size="sm">
                        <Reply className="mr-2 h-4 w-4"/> {review.needsReply ? 'Reply Now' : 'Reply to Feedback'}
                    </Button>
                     <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-foreground">
                        <MoreVertical className="h-4 w-4"/>
                    </Button>
                </div>
            )}
          </article>
        ))}
      </section>
        <div className="flex justify-center mt-4">
            <Button variant="ghost" className="text-xs font-bold text-muted-foreground uppercase tracking-wider hover:text-foreground flex items-center gap-1">
                Load More Reviews <ChevronDown className="h-4 w-4" />
            </Button>
        </div>
    </div>
  );
}
