'use client';

/**
 * @fileOverview Redefined FixHub Professional Mission & Reputation Ledger.
 * High-fidelity audit hub for technicians to review mission history and client verdicts.
 * Synchronized with the Horizon 2.0 design system.
 */

import React, { useMemo, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, where, orderBy, getDoc, doc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { 
    ArrowLeft, 
    Wrench, 
    Clock, 
    CheckCircle2, 
    XCircle, 
    Receipt, 
    ShieldCheck, 
    MapPin, 
    ChevronRight, 
    Activity,
    Star,
    MessageSquare,
    Sun,
    Moon,
    Search,
    Bolt,
    Hammer,
    Paintbrush,
    Scissors,
    Sparkles,
    User
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format, formatDistanceToNow } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import HandymanNav from '@/components/handyman/handyman-nav';

type Job = {
    id: string;
    userId: string;
    category: string;
    address: string;
    status: 'requested' | 'accepted' | 'in_progress' | 'completed' | 'cancelled';
    scheduledAt: any;
    estimatedCost: number;
};

type Review = {
    id: string;
    userName: string;
    rating: number;
    comment: string;
    userAvatar?: string;
    createdAt?: any;
};

const categoryIcons: Record<string, any> = {
    plumbing: Wrench,
    electrical: Bolt,
    carpentry: Hammer,
    repair: Wrench,
    painting: Paintbrush,
    barber: Scissors,
    nailtech: Sparkles,
    hairstylist: User,
    tailor: Scissors,
    mechanic: Wrench,
};

const ClientIdentityNode = ({ userId }: { userId: string }) => {
    const firestore = useFirestore();
    const [client, setClient] = useState<any>(null);

    useEffect(() => {
        if (!firestore || !userId) return;
        getDoc(doc(firestore, 'users', userId)).then(snap => {
            if (snap.exists()) setClient(snap.data());
        });
    }, [firestore, userId]);

    if (!client) return <div className="h-4 w-24 bg-secondary animate-pulse rounded"></div>;

    return (
        <div className="flex items-center gap-3">
            <Avatar className="size-8 border border-border/50 rounded-lg">
                <AvatarImage src={client.photoURL} />
                <AvatarFallback className="font-black bg-secondary text-primary uppercase">{client.firstName[0]}</AvatarFallback>
            </Avatar>
            <span className="font-bold text-xs uppercase tracking-tighter truncate max-w-[120px]">{client.firstName} {client.lastName}</span>
        </div>
    );
};

const JobHistoryCard = ({ job }: { job: Job }) => {
    const router = useRouter();
    const isCompleted = job.status === 'completed';
    const Icon = categoryIcons[job.category] || Wrench;
    const dateVal = job.scheduledAt?.toDate ? job.scheduledAt.toDate() : (job.scheduledAt?.seconds ? new Date(job.scheduledAt.seconds * 1000) : new Date());

    return (
        <div 
            onClick={() => router.push(`/history/handyman/${job.id}`)}
            className="group relative flex flex-col gap-5 p-6 rounded-[2.5rem] bg-card border border-border/50 hover:border-primary/30 transition-all duration-700 active:scale-[0.98] shadow-sm hover:shadow-xl overflow-hidden cursor-pointer"
        >
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary to-transparent opacity-20"></div>
            <div className="flex justify-between items-start relative z-10">
                <div className="flex items-center gap-4">
                    <div className={cn(
                        "size-14 rounded-2xl flex items-center justify-center shadow-sm border border-border/50 transition-all duration-700 group-hover:scale-110",
                        isCompleted ? "bg-green-500/10 text-green-500" : "bg-primary/10 text-primary"
                    )}>
                        <Icon size={28} />
                    </div>
                    <div>
                        <div className="flex items-center gap-2">
                            <span className="text-[10px] font-mono font-black text-muted-foreground uppercase tracking-widest opacity-60">Ref: #{job.id.substring(0, 8).toUpperCase()}</span>
                        </div>
                        <h3 className="text-sm font-black uppercase tracking-tight pt-1 leading-none text-foreground">
                            {job.category} Mission
                        </h3>
                    </div>
                </div>
                <div className="text-right">
                    <p className="text-xl font-black text-foreground tracking-tighter leading-none">₣{(job.estimatedCost || 0).toLocaleString()}</p>
                    <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-[0.2em] mt-1.5 opacity-60">Yield Node</p>
                </div>
            </div>
            <div className="flex items-center justify-between p-4 rounded-2xl bg-secondary/30 border border-border/50 group-hover:bg-secondary/50 transition-all relative z-10">
                <div className="flex items-center gap-3 min-w-0">
                    <MapPin size={14} className="text-primary shrink-0" />
                    <p className="text-xs font-bold uppercase truncate pr-4 opacity-80">{job.address}</p>
                </div>
                <ChevronRight className="size-4 text-muted-foreground opacity-30 group-hover:opacity-100 group-hover:translate-x-1 transition-all" />
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-border/10 relative z-10">
                <ClientIdentityNode userId={job.userId} />
                <div className="flex flex-col items-end">
                    <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground opacity-40">{format(dateVal, 'MMM d, yyyy')}</span>
                    <Badge variant="outline" className={cn(
                        "mt-1 capitalize h-5 text-[8px] font-black px-2",
                        isCompleted ? "bg-green-500/10 text-green-500 border-green-500/20" : "bg-orange-500/10 text-orange-500 border-orange-500/20"
                    )}>{job.status.replace('_', ' ')}</Badge>
                </div>
            </div>
            <div className="absolute -right-4 -bottom-4 size-16 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
        </div>
    );
};

export default function HandymanHistoryPage() {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const firestore = useFirestore();
    const [searchQuery, setSearchQuery] = useState('');
    const [isDark, setIsDark] = useState(true);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'dark';
        setIsDark(theme === 'dark');
    }, []);

    const jobsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(collection(firestore, 'handyman_jobs'), where('handymanId', '==', user.uid), orderBy('scheduledAt', 'desc'));
    }, [user, firestore]);

    const reviewsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(collection(firestore, 'reviews'), where('targetId', '==', user.uid), orderBy('createdAt', 'desc'));
    }, [user, firestore]);

    const { data: jobs, isLoading: areJobsLoading } = useCollection<Job>(jobsQuery);
    const { data: reviews, isLoading: areReviewsLoading } = useCollection<Review>(reviewsQuery);

    const filteredJobs = useMemo(() => {
        const valid = jobs?.filter(j => j.id !== '_init') || [];
        if (!searchQuery.trim()) return valid;
        const q = searchQuery.toLowerCase();
        return valid.filter(j => j.address.toLowerCase().includes(q) || j.category.toLowerCase().includes(q));
    }, [jobs, searchQuery]);

    const toggleTheme = () => {
        const newTheme = !isDark ? 'light' : 'dark';
        setIsDark(!isDark);
        localStorage.setItem('theme', newTheme);
        if (newTheme === 'dark') document.documentElement.classList.add('dark');
        else document.documentElement.classList.remove('dark');
    };

    if (isUserLoading || areJobsLoading || areReviewsLoading) return <LoadingSpinner />;
    if (!user) return null;

    return (
        <div className={cn("flex min-h-screen flex-col text-foreground font-display transition-colors duration-700 pb-40", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>
            <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between shadow-sm">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div className="flex flex-col">
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Mission Hub</span>
                        <h1 className="text-xl font-black uppercase tracking-tighter leading-none">Job Ledger</h1>
                    </div>
                </div>
                <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={toggleTheme}>
                    {isDark ? <Sun size={20} /> : <Moon size={20} />}
                </Button>
            </header>

            <main className="max-w-4xl mx-auto w-full p-6 md:p-10 space-y-8 animate-in fade-in duration-1000">
                <div className="relative group">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" size={20} />
                    <Input className="h-14 pl-12 pr-6 rounded-[1.5rem] bg-secondary/50 border-none shadow-inner font-black uppercase tracking-[0.3em] text-[10px] focus-visible:ring-1 focus-visible:ring-primary/20" placeholder="Filter mission log..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} />
                </div>

                <Tabs defaultValue="missions" className="w-full">
                    <div className="flex items-center justify-between mb-8 px-1">
                        <TabsList className="bg-secondary/30 h-12 p-1.5 rounded-2xl border border-border/50 inline-flex gap-1">
                            <TabsTrigger value="missions" className="rounded-xl font-black text-[9px] uppercase tracking-widest px-6 data-[state=active]:bg-background data-[state=active]:shadow-lg h-full transition-all">Missions ({filteredJobs.length})</TabsTrigger>
                            <TabsTrigger value="reviews" className="rounded-xl font-black text-[9px] uppercase tracking-widest px-6 data-[state=active]:bg-background data-[state=active]:shadow-lg h-full transition-all">Verdicts</TabsTrigger>
                        </TabsList>
                        <Badge variant="outline" className="h-8 px-4 rounded-xl border-primary/20 text-primary font-black uppercase tracking-widest text-[8px] bg-primary/5">SYNC: AM-04</Badge>
                    </div>

                    <TabsContent value="missions" className="m-0 space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-700">
                        {filteredJobs.length > 0 ? filteredJobs.map(job => <JobHistoryCard key={job.id} job={job} />) : (
                            <div className="py-32 text-center flex flex-col items-center gap-6 opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[3rem] bg-secondary/10">
                                <Receipt size={64} className="text-muted-foreground mb-2" />
                                <h3 className="text-2xl font-black uppercase tracking-tighter">Log Quiescent</h3>
                            </div>
                        )}
                    </TabsContent>

                    <TabsContent value="reviews" className="m-0 space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-700">
                        {reviews?.filter(r => r.id !== '_init').map((review) => (
                            <div key={review.id} className="group relative flex flex-col gap-6 bg-card border border-border/50 hover:border-primary/30 transition-all duration-700 rounded-[2.5rem] p-8 shadow-sm">
                                <div className="flex justify-between items-start relative z-10">
                                    <div className="flex items-center gap-5">
                                        <Avatar className="size-14 border-2 border-primary/10 rounded-2xl shadow-md">
                                            <AvatarImage src={review.userAvatar} className="object-cover" />
                                            <AvatarFallback className="font-black bg-secondary text-primary text-xs uppercase">{review.userName[0]}</AvatarFallback>
                                        </Avatar>
                                        <div>
                                            <p className="font-black text-sm uppercase tracking-tighter text-foreground truncate max-w-[150px]">{review.userName}</p>
                                            <div className="flex gap-0.5 mt-1">
                                                {Array.from({length: 5}).map((_, i) => (
                                                    <Star key={i} size={10} className={cn(i < review.rating ? "text-amber-500 fill-amber-500" : "text-border")} />
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                    <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest opacity-40">
                                        {review.createdAt ? formatDistanceToNow(review.createdAt.toDate(), { addSuffix: true }) : 'Verified Verdict'}
                                    </span>
                                </div>
                                <p className="text-sm text-muted-foreground italic font-medium leading-relaxed pl-4 border-l-2 border-primary/20">"{review.comment}"</p>
                            </div>
                        ))}
                        {(!reviews || reviews.filter(r => r.id !== '_init').length === 0) && (
                            <div className="py-24 text-center flex flex-col items-center gap-6 opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[2.5rem] flex flex-col items-center justify-center gap-4 bg-secondary/10">
                                <MessageSquare size={48} className="text-muted-foreground" />
                                <p className="text-[10px] font-black uppercase tracking-[0.3em]">No feedback nodes in cluster</p>
                            </div>
                        )}
                    </TabsContent>
                </Tabs>

                <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 text-center space-y-4 shadow-inner">
                    <div className={cn("size-12 rounded-xl mx-auto flex items-center justify-center border border-border shadow-sm text-primary", isDark ? "bg-[#1a1a1a]" : "bg-white")}>
                        <ShieldCheck size={24} />
                    </div>
                    <div className="space-y-1">
                        <h4 className="text-sm font-black uppercase tracking-widest text-foreground">Operational Audit Active</h4>
                        <p className="text-[9px] text-muted-foreground font-bold px-4 leading-relaxed uppercase tracking-widest opacity-60">
                            Every mission is synchronized with the national technical grid. Node verification AM-04 active.
                        </p>
                    </div>
                </div>
            </main>
            <HandymanNav />
        </div>
    );
}
