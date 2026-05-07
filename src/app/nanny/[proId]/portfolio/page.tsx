'use client';

/**
 * @fileOverview LyftCare Professional Portfolio Terminal.
 * High-fidelity identity node for nannies & caregivers to showcase expertise.
 * - Cinematic Hero Architecture
 * - Real-time stats, certifications & client reviews
 * - Chat-before-booking flow
 */

import React, { useMemo, useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useDoc, useFirestore, useMemoFirebase, useCollection, useUser } from '@/firebase';
import { doc, collection, query, where, orderBy, limit, addDoc, serverTimestamp, getDocs } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import {
  ArrowLeft,
  Share,
  Star,
  ShieldCheck,
  MessageSquare,
  ArrowRight,
  MapPin,
  Clock,
  Baby,
  Heart,
  Quote,
  Activity,
  Languages,
  BookOpen,
  Award,
  CheckCircle2,
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import Image from 'next/image';
import { cn } from '@/lib/utils';
import { formatDistanceToNow } from 'date-fns';
import { useToast } from '@/hooks/use-toast';

type Nanny = {
  id: string;
  firstName: string;
  lastName: string;
  specialty?: string;
  services?: string[];
  childAgeRanges?: string[];
  languages?: string[];
  certifications?: string[];
  yearsOfExperience?: number;
  rating: number;
  jobsCompleted: number;
  ratePerHour: number;
  profileImageUrl?: string;
  portfolioImages?: string[];
  isVerified: boolean;
  bio?: string;
  address?: string;
};

type Review = {
  id: string;
  userName: string;
  rating: number;
  comment: string;
  userAvatar?: string;
  createdAt?: any;
};

export default function NannyPortfolioPage() {
  const params = useParams();
  const router = useRouter();
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const proId = params.proId as string;

  const [isDark, setIsDark] = useState(true);

  useEffect(() => {
    const theme = localStorage.getItem('theme') || 'dark';
    setIsDark(theme === 'dark');
  }, []);

  const proRef = useMemoFirebase(() => {
    if (!firestore || !proId) return null;
    return doc(firestore, 'nannies', proId);
  }, [firestore, proId]);

  const { data: pro, isLoading: isProLoading } = useDoc<Nanny>(proRef);

  const reviewsQuery = useMemoFirebase(() => {
    if (!firestore || !proId) return null;
    return query(
      collection(firestore, 'reviews'),
      where('targetId', '==', proId),
      orderBy('createdAt', 'desc'),
      limit(6)
    );
  }, [firestore, proId]);

  const { data: reviews } = useCollection<Review>(reviewsQuery);
  const cleanReviews = reviews?.filter(r => r.id !== '_init') ?? [];

  const avgRating = useMemo(() => {
    if (!cleanReviews.length) return pro?.rating || 4.8;
    return parseFloat((cleanReviews.reduce((s, r) => s + r.rating, 0) / cleanReviews.length).toFixed(1));
  }, [cleanReviews, pro]);

  const handleShare = async () => {
    try {
      await navigator.share({ title: `${pro?.firstName} ${pro?.lastName} — LyftCare Pro`, url: window.location.href });
    } catch {
      await navigator.clipboard.writeText(window.location.href);
      toast({ title: 'Link Copied', description: 'Profile link copied to clipboard.' });
    }
  };

  const handleStartChat = async () => {
    if (isUserLoading) return;
    if (!user) { router.push('/login?redirect=' + encodeURIComponent(window.location.pathname)); return; }
    if (!pro || !firestore) return;
    try {
      const chatCol = collection(firestore, 'chats');
      const q = query(chatCol, where('participants', 'array-contains', user.uid));
      const snap = await getDocs(q);
      const existing = snap.docs.find(d => (d.data().participants as string[]).includes(pro.id));
      if (existing) { router.push(`/chat/${existing.id}`); return; }
      const newChat = await addDoc(chatCol, {
        participants: [user.uid, pro.id],
        participantsData: {
          [user.uid]: { name: user.displayName || 'User', avatarUrl: user.photoURL || '', role: 'user' },
          [pro.id]: { name: `${pro.firstName} ${pro.lastName}`, avatarUrl: pro.profileImageUrl || '', role: 'nanny' },
        },
        category: pro.specialty || 'childcare',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        lastMessage: null,
      });
      router.push(`/chat/${newChat.id}`);
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Chat Error', description: err.message });
    }
  };

  if (isProLoading) return <LoadingSpinner />;
  if (!pro) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen p-8 text-center">
        <Baby className="w-12 h-12 text-muted-foreground/30 mb-4" />
        <h2 className="text-xl font-black uppercase tracking-tighter">Profile Not Found</h2>
        <p className="text-sm text-muted-foreground mt-2">This caregiver profile could not be found.</p>
        <Button onClick={() => router.back()} className="mt-6 rounded-2xl font-black uppercase tracking-widest text-xs h-12 px-8">Go Back</Button>
      </div>
    );
  }

  return (
    <div className={cn("min-h-screen pb-40", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>
      {/* Hero */}
      <div className="relative h-64 bg-gradient-to-br from-primary/20 via-primary/5 to-background overflow-hidden">
        {pro.portfolioImages?.[0] ? (
          <Image src={pro.portfolioImages[0]} alt={pro.firstName} fill className="object-cover opacity-30" />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-b from-transparent to-background" />
        <div className="absolute top-0 left-0 right-0 flex items-center justify-between p-6">
          <Button variant="ghost" size="icon" onClick={() => router.back()} className="size-10 rounded-2xl bg-background/80 backdrop-blur-md border border-border/50">
            <ArrowLeft size={18} />
          </Button>
          <Button variant="ghost" size="icon" onClick={handleShare} className="size-10 rounded-2xl bg-background/80 backdrop-blur-md border border-border/50">
            <Share size={18} />
          </Button>
        </div>
      </div>

      <main className="px-6 -mt-20 relative z-10 space-y-8">
        {/* Profile Card */}
        <div className="bg-card border border-border/50 rounded-[2.5rem] p-8 shadow-xl space-y-6">
          <div className="flex items-start gap-6">
            <div className="relative shrink-0">
              <Avatar className="size-24 rounded-3xl border-4 border-background shadow-2xl">
                <AvatarImage src={pro.profileImageUrl} className="object-cover" />
                <AvatarFallback className="font-black text-2xl bg-primary/10 text-primary uppercase">
                  {pro.firstName[0]}{pro.lastName[0]}
                </AvatarFallback>
              </Avatar>
              {pro.isVerified && (
                <div className="absolute -bottom-2 -right-2 size-8 rounded-full bg-green-500 flex items-center justify-center border-2 border-background shadow-md">
                  <ShieldCheck size={14} className="text-white" />
                </div>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <h1 className="text-2xl font-black uppercase tracking-tighter leading-none text-foreground">
                {pro.firstName} {pro.lastName}
              </h1>
              <p className="text-xs font-bold text-primary uppercase tracking-widest mt-1">
                {pro.specialty || 'Professional Caregiver'}
              </p>
              {pro.address && (
                <p className="flex items-center gap-1 text-[11px] text-muted-foreground font-medium mt-2">
                  <MapPin size={10} /> {pro.address}
                </p>
              )}
              <div className="flex items-center gap-3 mt-3 flex-wrap">
                {pro.isVerified && (
                  <Badge className="bg-green-500/10 text-green-600 border-green-500/20 text-[9px] font-black uppercase tracking-widest h-5 px-2">
                    <ShieldCheck size={9} className="mr-1" /> Verified
                  </Badge>
                )}
                <Badge variant="outline" className="text-[9px] font-black uppercase tracking-widest h-5 px-2">
                  <Baby size={9} className="mr-1" /> Caregiver
                </Badge>
              </div>
            </div>
          </div>

          {/* Stats row */}
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: 'Rating', value: avgRating.toString(), icon: Star },
              { label: 'Missions', value: (pro.jobsCompleted || 0).toString(), icon: Heart },
              { label: 'Rate / Hr', value: `₣${(pro.ratePerHour || 0).toLocaleString()}`, icon: Clock },
            ].map(({ label, value, icon: Icon }) => (
              <div key={label} className="flex flex-col items-center justify-center p-4 rounded-2xl bg-secondary/50 border border-border/50">
                <Icon size={16} className="text-primary mb-1" />
                <p className="text-xl font-black tracking-tighter text-foreground leading-none">{value}</p>
                <p className="text-[8px] font-black uppercase tracking-widest text-muted-foreground mt-1">{label}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Bio */}
        {pro.bio && (
          <section className="space-y-3">
            <h2 className="text-lg font-black uppercase tracking-tighter text-foreground flex items-center gap-2">
              <BookOpen size={18} className="text-primary" /> About
            </h2>
            <div className="bg-card border border-border/50 rounded-[2rem] p-6 relative">
              <Quote size={32} className="absolute top-4 right-4 text-primary/10" />
              <p className="text-sm text-muted-foreground leading-relaxed font-medium">{pro.bio}</p>
            </div>
          </section>
        )}

        {/* Services & specialties */}
        {(pro.services?.length || pro.childAgeRanges?.length) && (
          <section className="space-y-4">
            <h2 className="text-lg font-black uppercase tracking-tighter text-foreground flex items-center gap-2">
              <Baby size={18} className="text-primary" /> Services
            </h2>
            <div className="grid grid-cols-2 gap-3">
              {pro.services?.map(s => (
                <div key={s} className="flex items-center gap-3 p-4 rounded-2xl bg-card border border-border/50">
                  <div className="size-8 rounded-xl bg-primary/10 flex items-center justify-center">
                    <CheckCircle2 size={14} className="text-primary" />
                  </div>
                  <span className="text-xs font-black uppercase tracking-tight text-foreground">{s}</span>
                </div>
              ))}
            </div>
            {pro.childAgeRanges && pro.childAgeRanges.length > 0 && (
              <div className="p-4 rounded-2xl bg-secondary/30 border border-border/50 space-y-2">
                <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Child Age Ranges</p>
                <div className="flex flex-wrap gap-2">
                  {pro.childAgeRanges.map(r => (
                    <Badge key={r} variant="outline" className="text-[10px] font-bold uppercase tracking-wider h-6 px-2">{r}</Badge>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Languages & Certifications */}
        {(pro.languages?.length || pro.certifications?.length) && (
          <section className="space-y-4">
            <h2 className="text-lg font-black uppercase tracking-tighter text-foreground flex items-center gap-2">
              <Award size={18} className="text-primary" /> Credentials
            </h2>
            <div className="space-y-3">
              {pro.languages && pro.languages.length > 0 && (
                <div className="flex items-start gap-4 p-4 rounded-2xl bg-card border border-border/50">
                  <Languages size={16} className="text-primary mt-0.5 shrink-0" />
                  <div>
                    <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground mb-1">Languages</p>
                    <p className="text-sm font-bold text-foreground">{pro.languages.join(' · ')}</p>
                  </div>
                </div>
              )}
              {pro.certifications?.map(cert => (
                <div key={cert} className="flex items-center gap-4 p-4 rounded-2xl bg-card border border-border/50">
                  <div className="size-8 rounded-xl bg-green-500/10 flex items-center justify-center shrink-0">
                    <ShieldCheck size={14} className="text-green-500" />
                  </div>
                  <p className="text-xs font-black uppercase tracking-tight text-foreground">{cert}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Portfolio images */}
        {pro.portfolioImages && pro.portfolioImages.length > 1 && (
          <section className="space-y-4">
            <h2 className="text-lg font-black uppercase tracking-tighter text-foreground flex items-center gap-2">
              <Activity size={18} className="text-primary" /> Portfolio
            </h2>
            <div className="grid grid-cols-2 gap-3">
              {pro.portfolioImages.slice(1, 5).map((img, i) => (
                <div key={i} className="aspect-square rounded-2xl overflow-hidden border border-border/50 relative">
                  <Image src={img} alt={`Portfolio ${i + 1}`} fill className="object-cover" />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Reviews */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-black uppercase tracking-tighter text-foreground flex items-center gap-2">
              <Star size={18} className="text-amber-500" /> Client Reviews
            </h2>
            <div className="flex items-center gap-1">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star key={i} size={12} className={cn('transition-all', i < Math.round(avgRating) ? 'text-amber-500 fill-amber-500' : 'text-border')} />
              ))}
              <span className="text-xs font-black text-muted-foreground ml-1">({cleanReviews.length})</span>
            </div>
          </div>
          <div className="space-y-4">
            {cleanReviews.length > 0 ? cleanReviews.map(review => (
              <div key={review.id} className="bg-card border border-border/50 rounded-[2rem] p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Avatar className="size-10 rounded-2xl border border-border/50">
                      <AvatarImage src={review.userAvatar} className="object-cover" />
                      <AvatarFallback className="font-black bg-secondary text-primary uppercase text-xs">{review.userName[0]}</AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="font-black text-sm uppercase tracking-tighter text-foreground">{review.userName}</p>
                      <div className="flex gap-0.5 mt-0.5">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star key={i} size={9} className={cn(i < review.rating ? 'text-amber-500 fill-amber-500' : 'text-border opacity-30')} />
                        ))}
                      </div>
                    </div>
                  </div>
                  <span className="text-[9px] font-bold text-muted-foreground opacity-40">
                    {review.createdAt ? formatDistanceToNow(review.createdAt.toDate?.() || new Date(), { addSuffix: true }) : 'Verified'}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground italic font-medium leading-relaxed pl-4 border-l-2 border-primary/20">
                  &ldquo;{review.comment}&rdquo;
                </p>
              </div>
            )) : (
              <div className="py-16 text-center border-2 border-dashed border-border/50 rounded-[2rem] flex flex-col items-center gap-3 opacity-40">
                <Star size={32} />
                <p className="text-xs font-black uppercase tracking-widest">No reviews yet</p>
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Sticky CTA */}
      <footer className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md z-50">
        <div className="bg-background/80 backdrop-blur-2xl border-t border-border/50 px-8 pt-6 pb-10 flex items-center gap-4 shadow-2xl">
          <Button
            variant="outline"
            onClick={handleStartChat}
            className="flex-1 h-16 rounded-[1.5rem] border-primary text-primary font-black uppercase tracking-widest text-[10px] hover:bg-primary/5 gap-2"
          >
            <MessageSquare size={18} /> Chat First
          </Button>
          <Button
            onClick={() => router.push(`/nanny?proId=${pro.id}`)}
            className="flex-[1.5] h-16 bg-primary hover:bg-red-600 text-white font-black rounded-[1.5rem] shadow-2xl shadow-primary/30 flex items-center justify-between px-8 group overflow-hidden relative"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000" />
            <span className="text-[11px] uppercase tracking-[0.2em] relative z-10">Book Now</span>
            <div className="p-2 rounded-xl bg-white/20 group-hover:translate-x-1 transition-transform border border-white/10 relative z-10">
              <ArrowRight size={18} />
            </div>
          </Button>
        </div>
      </footer>
    </div>
  );
}
