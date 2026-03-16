'use client';

/**
 * @fileOverview LyftCare Professional Portfolio Terminal.
<<<<<<< HEAD
 * High-fidelity identity node for Nannies & Cleaners to showcase expertise to users.
 * 
 * - Cinematic Hero Architecture.
 * - Real-time Stats & Reviews Sync.
 * - Professional Narrative & Skill Manifest.
 * - iOS-inspired Sticky Command Bar with Chat & Booking.
=======
 * High-fidelity identity node for nannies & caregivers to showcase expertise.
 * - Cinematic Hero Architecture
 * - Real-time stats, certifications & client reviews
 * - Chat-before-booking flow
>>>>>>> cbdd28e (Add nanny portfolio and enhance ledger exports and transaction details)
 */

import React, { useMemo, useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useDoc, useFirestore, useMemoFirebase, useCollection, useUser } from '@/firebase';
import { doc, collection, query, where, orderBy, limit, addDoc, serverTimestamp, getDocs } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
<<<<<<< HEAD
import { 
    ArrowLeft, 
    Share, 
    Star, 
    ShieldCheck, 
    MessageSquare, 
    ArrowRight,
    MapPin,
    Clock,
    Heart,
    Sparkles,
    Quote,
    Activity,
    Baby,
    Brush,
    CheckCircle2
=======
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
>>>>>>> cbdd28e (Add nanny portfolio and enhance ledger exports and transaction details)
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import Image from 'next/image';
import { cn } from '@/lib/utils';
import { formatDistanceToNow } from 'date-fns';
import { useToast } from '@/hooks/use-toast';

<<<<<<< HEAD
type CareProvider = {
    id: string;
    firstName: string;
    lastName: string;
    serviceType: 'nanny' | 'cleaning' | 'both';
    rating: number;
    jobsCompleted: number;
    ratePerHour: number;
    profileImageUrl?: string;
    portfolioImages?: string[];
    isVerified: boolean;
    bio?: string;
    address?: string;
    experience?: number;
    languages?: string[];
    certifications?: string[];
    availability?: string;
};

type Review = {
    id: string;
    userName: string;
    rating: number;
    comment: string;
    userAvatar?: string;
    createdAt?: any;
};

const serviceLabels: Record<string, { label: string; icon: any; color: string; description: string }> = {
    nanny: { 
        label: 'Certified Nanny', 
        icon: Baby, 
        color: 'bg-pink-500',
        description: 'Professional childcare & early development specialist'
    },
    cleaning: { 
        label: 'Cleaning Expert', 
        icon: Brush, 
        color: 'bg-blue-500',
        description: 'Premium home & office cleaning professional'
    },
    both: { 
        label: 'Nanny & Cleaner', 
        icon: Sparkles, 
        color: 'bg-violet-500',
        description: 'Full-service caregiver & home management expert'
    },
};

export default function CareProviderPortfolioPage() {
    const params = useParams();
    const router = useRouter();
    const { user } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const proId = params.proId as string;

    const proRef = useMemoFirebase(() => {
        if (!firestore || !proId) return null;
        return doc(firestore, 'nannies', proId);
    }, [firestore, proId]);

    const { data: pro, isLoading: isProLoading } = useDoc<CareProvider>(proRef);

    const reviewsQuery = useMemoFirebase(() => {
        if (!firestore || !proId) return null;
        return query(
            collection(firestore, 'reviews'),
            where('targetId', '==', proId),
            orderBy('createdAt', 'desc'),
            limit(5)
        );
    }, [firestore, proId]);

    const { data: reviews, isLoading: isReviewsLoading } = useCollection<Review>(reviewsQuery);

    const handleStartChat = async () => {
        if (!user || !pro || !firestore) {
            router.push('/login');
            return;
        }

        try {
            const chatCol = collection(firestore, 'chats');
            const q = query(chatCol, where('participants', 'array-contains', user.uid));
            const snap = await getDocs(q);
            
            const existingChat = snap.docs.find(d => {
                const participants = d.data().participants as string[];
                return participants.includes(pro.id);
            });

            if (existingChat) {
                router.push(`/chat/${existingChat.id}`);
                return;
            }

            const serviceInfo = serviceLabels[pro.serviceType || 'nanny'];

            const newChat = await addDoc(chatCol, {
                participants: [user.uid, pro.id],
                participantsData: {
                    [user.uid]: { 
                        name: user.displayName || 'User', 
                        avatarUrl: user.photoURL || '', 
                        role: 'user' 
                    },
                    [pro.id]: { 
                        name: `${pro.firstName} ${pro.lastName}`, 
                        avatarUrl: pro.profileImageUrl || '', 
                        role: pro.serviceType === 'cleaning' ? 'cleaner' : 'nanny'
                    }
                },
                category: serviceInfo.label,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
                lastMessage: null
            });
            router.push(`/chat/${newChat.id}`);
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Connection Failure", description: error.message });
        }
    };

    const handleBook = () => {
        router.push(`/nanny?proId=${proId}`);
    };

    if (isProLoading || isReviewsLoading) return <LoadingSpinner />;
    if (!pro) return <div className="p-20 text-center uppercase font-black opacity-20">Identity Node Offline</div>;

    const displayReviews = reviews?.filter(r => r.id !== '_init') || [];
    const serviceInfo = serviceLabels[pro.serviceType || 'nanny'];
    const ServiceIcon = serviceInfo.icon;

    return (
        <div className="min-h-screen bg-background text-foreground font-display selection:bg-primary selection:text-white pb-40">
            {/* Floating Header */}
            <header className="fixed top-0 left-0 right-0 z-50 p-6 pt-12 flex items-center justify-between pointer-events-none">
                <Button 
                    variant="ghost" 
                    size="icon" 
                    className="rounded-2xl size-11 bg-black/20 backdrop-blur-md border border-white/10 text-white pointer-events-auto shadow-xl active:scale-90 transition-all" 
                    onClick={() => router.back()}
                >
                    <ArrowLeft size={20} />
                </Button>
                <Button 
                    variant="ghost" 
                    size="icon" 
                    className="rounded-2xl size-11 bg-black/20 backdrop-blur-md border border-white/10 text-white pointer-events-auto shadow-xl active:scale-90 transition-all"
                >
                    <Share size={18} />
                </Button>
            </header>

            <main className="w-full max-w-md mx-auto bg-background min-h-screen shadow-2xl relative">
                {/* Hero Section */}
                <section className="relative h-[480px] w-full overflow-hidden">
                    <Image 
                        src={pro.profileImageUrl || `https://picsum.photos/seed/${proId}/800/1200`}
                        alt={`${pro.firstName} ${pro.lastName}`}
                        fill 
                        className="object-cover transition-transform duration-[3000ms] scale-110 hover:scale-100"
                        priority
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-background via-background/40 to-transparent"></div>
                    
                    <div className="absolute bottom-10 left-8 right-8 space-y-4">
                        <div className="flex items-center gap-3 flex-wrap">
                            {pro.isVerified && (
                                <Badge className={cn("text-white border-none font-black text-[9px] uppercase tracking-[0.2em] px-3 py-1 shadow-lg", serviceInfo.color)}>
                                    <ShieldCheck size={12} className="mr-1.5" /> Verified Pro
                                </Badge>
                            )}
                            <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-black/40 backdrop-blur-md border border-white/10">
                                <div className="size-1.5 rounded-full bg-green-500 animate-pulse"></div>
                                <span className="text-[9px] font-black text-white uppercase tracking-widest">Available</span>
                            </div>
                            <Badge className="bg-white/20 backdrop-blur-md text-white border-none font-black text-[9px] uppercase tracking-widest px-3 py-1">
                                <ServiceIcon size={10} className="mr-1.5" /> {serviceInfo.label}
                            </Badge>
                        </div>
                        <div className="space-y-1">
                            <h1 className="text-5xl font-black uppercase tracking-tighter text-white leading-none drop-shadow-2xl">
                                {pro.firstName} <br/> {pro.lastName}
                            </h1>
                            <p className="text-white/70 text-base font-bold uppercase tracking-widest opacity-80">{serviceInfo.description}</p>
                        </div>
                    </div>
                </section>

                <div className="px-8 space-y-12 mt-10">
                    {/* Stats Grid */}
                    <section className="grid grid-cols-3 gap-4">
                        <div className="bg-primary/5 border border-primary/10 p-5 rounded-[1.5rem] text-center flex flex-col items-center justify-center group hover:bg-primary/10 transition-all duration-500">
                            <div className="flex items-center gap-1 text-primary mb-1">
                                <span className="text-2xl font-black tracking-tighter">{pro.rating?.toFixed(1) || '5.0'}</span>
                                <Star size={14} className="fill-current" />
                            </div>
                            <span className="text-[8px] font-black uppercase tracking-widest opacity-40">Rating</span>
                        </div>
                        <div className="bg-primary/5 border border-primary/10 p-5 rounded-[1.5rem] text-center flex flex-col items-center justify-center group hover:bg-primary/10 transition-all duration-500">
                            <span className="text-2xl font-black tracking-tighter text-primary mb-1">{pro.jobsCompleted || 0}</span>
                            <span className="text-[8px] font-black uppercase tracking-widest opacity-40">Tasks</span>
                        </div>
                        <div className="bg-primary/5 border border-primary/10 p-5 rounded-[1.5rem] text-center flex flex-col items-center justify-center group hover:bg-primary/10 transition-all duration-500">
                            <span className="text-xl font-black tracking-tighter text-primary mb-1">₣{(pro.ratePerHour || 0).toLocaleString()}</span>
                            <span className="text-[8px] font-black uppercase tracking-widest opacity-40">Per Hour</span>
                        </div>
                    </section>

                    {/* Service Specialties */}
                    <section className="space-y-4">
                        <h2 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary ml-1">Service Capabilities</h2>
                        <div className="grid grid-cols-2 gap-3">
                            {pro.serviceType === 'nanny' || pro.serviceType === 'both' ? (
                                <>
                                    {['Infant Care', 'Child Development', 'Homework Support', 'Meal Preparation'].map(skill => (
                                        <div key={skill} className="flex items-center gap-3 p-4 rounded-2xl bg-secondary/30 border border-border/50">
                                            <CheckCircle2 size={14} className="text-primary shrink-0" />
                                            <span className="text-[10px] font-black uppercase tracking-tighter">{skill}</span>
                                        </div>
                                    ))}
                                </>
                            ) : null}
                            {pro.serviceType === 'cleaning' || pro.serviceType === 'both' ? (
                                <>
                                    {['Deep Cleaning', 'Laundry & Ironing', 'Kitchen Sanitizing', 'Eco Products'].map(skill => (
                                        <div key={skill} className="flex items-center gap-3 p-4 rounded-2xl bg-secondary/30 border border-border/50">
                                            <CheckCircle2 size={14} className="text-primary shrink-0" />
                                            <span className="text-[10px] font-black uppercase tracking-tighter">{skill}</span>
                                        </div>
                                    ))}
                                </>
                            ) : null}
                        </div>
                    </section>

                    {/* Professional Narrative */}
                    <section className="space-y-4">
                        <h2 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary ml-1">Professional Narrative</h2>
                        <div className="relative group">
                            <Quote className="absolute -left-4 -top-2 size-10 text-primary opacity-5" />
                            <p className="text-muted-foreground text-sm leading-relaxed font-medium italic pl-4 border-l-2 border-primary/20">
                                "{pro.bio || `A dedicated ${serviceInfo.label.toLowerCase()} with a passion for creating safe, nurturing, and spotless environments. Committed to excellence in every home I serve through the EataLyft platform.`}"
                            </p>
                        </div>
                    </section>

                    {/* Additional Details */}
                    <section className="space-y-4">
                        <h2 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary ml-1">Profile Details</h2>
                        <div className="bg-secondary/30 rounded-[2rem] border border-border/50 divide-y divide-border/10 overflow-hidden">
                            {[
                                { label: 'Location', value: pro.address || 'Cameroon', icon: MapPin },
                                { label: 'Experience', value: pro.experience ? `${pro.experience} years` : 'Professional', icon: Clock },
                                { label: 'Availability', value: pro.availability || 'Monday – Saturday', icon: Activity },
                            ].map(({ label, value, icon: Icon }) => (
                                <div key={label} className="flex items-center justify-between px-6 py-4">
                                    <div className="flex items-center gap-3">
                                        <Icon size={14} className="text-primary opacity-60" />
                                        <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground opacity-60">{label}</span>
                                    </div>
                                    <span className="text-[10px] font-bold text-foreground text-right max-w-[180px]">{value}</span>
                                </div>
                            ))}
                        </div>
                    </section>

                    {/* Client Reviews */}
                    <section className="space-y-6 pb-10">
                        <div className="flex justify-between items-end px-1">
                            <h2 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary leading-none">Client Verdicts</h2>
                            <span className="text-[9px] font-black text-muted-foreground uppercase tracking-widest opacity-40">Verified Reviews</span>
                        </div>
                        <div className="flex overflow-x-auto gap-5 hide-scrollbar -mx-8 px-8 snap-x pb-4">
                            {displayReviews.length > 0 ? displayReviews.map(review => (
                                <div key={review.id} className="min-w-[300px] bg-secondary/30 p-8 rounded-[2.5rem] border border-border/50 shadow-sm snap-center relative overflow-hidden group hover:border-primary/20 transition-all">
                                    <div className="flex items-center gap-4 mb-6 relative z-10">
                                        <Avatar className="size-12 border-2 border-primary/10 rounded-2xl shadow-lg">
                                            <AvatarImage src={review.userAvatar} className="object-cover" />
                                            <AvatarFallback className="font-black bg-background text-primary uppercase text-xs">{review.userName[0]}</AvatarFallback>
                                        </Avatar>
                                        <div className="min-w-0">
                                            <p className="font-black text-sm uppercase tracking-tighter text-foreground truncate">{review.userName}</p>
                                            <div className="flex gap-0.5 mt-1">
                                                {Array.from({length: 5}).map((_, i) => (
                                                    <Star key={i} size={10} className={cn("transition-all", i < review.rating ? "text-amber-500 fill-amber-500" : "text-border opacity-30")} />
                                                ))}
                                            </div>
                                        </div>
                                        {review.createdAt && (
                                            <span className="ml-auto text-[8px] font-bold text-muted-foreground uppercase opacity-40 shrink-0">
                                                {formatDistanceToNow(
                                                    review.createdAt.toDate ? review.createdAt.toDate() : new Date(review.createdAt.seconds * 1000),
                                                    { addSuffix: true }
                                                )}
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-sm text-muted-foreground italic font-medium leading-relaxed">"{review.comment}"</p>
                                </div>
                            )) : (
                                <div className="w-full py-16 text-center opacity-20 grayscale border-2 border-dashed border-border/50 rounded-[2.5rem] flex flex-col items-center justify-center gap-4">
                                    <Heart size={32} />
                                    <p className="text-[9px] font-black uppercase tracking-[0.3em]">No Reviews Yet</p>
                                </div>
                            )}
                        </div>
                    </section>
                </div>
            </main>

            {/* Sticky Command Bar */}
            <footer className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md z-50">
                <div className="bg-background/80 backdrop-blur-2xl border-t border-border/50 px-8 pt-6 pb-10 flex items-center justify-between gap-4 shadow-2xl">
                    <Button 
                        variant="outline" 
                        onClick={handleStartChat}
                        className="flex-1 h-16 rounded-[1.5rem] border-primary text-primary font-black uppercase tracking-widest text-[10px] hover:bg-primary/5 transition-all shadow-sm gap-2"
                    >
                        <MessageSquare size={18} />
                        Chat First
                    </Button>
                    <Button 
                        onClick={handleBook}
                        className="flex-[1.5] h-16 bg-primary hover:bg-red-600 text-white font-black rounded-[1.5rem] shadow-2xl shadow-primary/30 flex items-center justify-between px-8 transition-all active:scale-[0.98] group overflow-hidden relative"
                    >
                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                        <span className="text-[11px] uppercase tracking-[0.2em] relative z-10">Book Now</span>
                        <div className="p-2 rounded-xl bg-white/20 group-hover:translate-x-1 transition-transform border border-white/10 relative z-10">
                            <ArrowRight size={18} />
                        </div>
                    </Button>
                </div>
            </footer>
        </div>
    );
=======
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
  const { user } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const proId = params.proId as string;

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
    if (!user || !pro || !firestore) { router.push('/login'); return; }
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
    <div className="min-h-screen bg-background pb-40">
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
            {pro.childAgeRanges?.length && (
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
              {pro.languages?.length && (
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
>>>>>>> cbdd28e (Add nanny portfolio and enhance ledger exports and transaction details)
}
