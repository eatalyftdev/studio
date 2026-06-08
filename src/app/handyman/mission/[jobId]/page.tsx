'use client';

/**
 * @fileOverview FixHub Active Mission Terminal.
 * Real-time command hub for handyman job execution.
 *
 * - Live Firestore job state synchronization.
 * - Auto-creates chat session via useMissionChat.
 * - WebSocket-powered messaging with typing indicators.
 * - Client identity panel and milestone step controls.
 */

import React, { useState, useEffect } from 'react';
import { useMissionChat } from '@/hooks/use-mission-chat';
import { useRouter, useParams } from 'next/navigation';
import { useUser, useFirestore } from '@/firebase';
import { doc, getDoc, updateDoc, serverTimestamp, onSnapshot } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import {
    ArrowLeft,
    MessageSquare,
    Phone,
    CheckCircle2,
    MapPin,
    Clock,
    Star,
    Wrench,
    Zap,
    ShieldCheck,
    AlertTriangle,
    ChevronRight,
    Loader2,
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

type HandymanJob = {
    id: string;
    userId: string;
    handymanId: string;
    serviceType: string;
    address: string;
    description?: string;
    status: 'requested' | 'accepted' | 'in_progress' | 'completed' | 'cancelled';
    scheduledAt: any;
    totalCost?: number;
    duration?: number;
    chatId?: string;
};

type Client = {
    id: string;
    firstName: string;
    lastName: string;
    photoURL?: string;
    phoneNumber?: string;
    rating?: number;
};

const STATUS_FLOW: HandymanJob['status'][] = ['accepted', 'in_progress', 'completed'];

const STATUS_CONFIG: Record<string, { label: string; color: string; next?: string; nextLabel?: string }> = {
    accepted:    { label: 'Accepted', color: 'bg-blue-500/10 text-blue-600 border-blue-500/20',    next: 'in_progress', nextLabel: 'Mark Arrived & Start' },
    in_progress: { label: 'In Progress', color: 'bg-amber-500/10 text-amber-600 border-amber-500/20', next: 'completed', nextLabel: 'Mark Complete' },
    completed:   { label: 'Completed', color: 'bg-green-500/10 text-green-600 border-green-500/20' },
    cancelled:   { label: 'Cancelled', color: 'bg-red-500/10 text-red-600 border-red-500/20' },
};

export default function HandymanActiveMissionPage() {
    const params = useParams();
    const router = useRouter();
    const { user: handymanUser } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const jobId = params.jobId as string;

    const [isDark, setIsDark] = useState(true);
    const [job, setJob] = useState<HandymanJob | null>(null);
    const [client, setClient] = useState<Client | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'dark';
        setIsDark(theme === 'dark');
    }, []);
    const [isUpdating, setIsUpdating] = useState(false);

    const { chatId: resolvedChatId, isCreating: isChatCreating, openChat } = useMissionChat({
        missionType: 'handyman',
        missionId: jobId,
        myUid: handymanUser?.uid,
        otherPartyUid: job?.userId,
        existingChatId: job?.chatId,
    });

    useEffect(() => {
        if (!firestore || !jobId) return;

        const jobRef = doc(firestore, 'handyman_jobs', jobId);
        const unsub = onSnapshot(jobRef, async (snap) => {
            if (snap.exists()) {
                const data = { ...(snap.data() as Omit<HandymanJob, 'id'>), id: snap.id };
                setJob(data);

                if (data.userId) {
                    const cSnap = await getDoc(doc(firestore, 'users', data.userId));
                    if (cSnap.exists()) setClient({ ...(cSnap.data() as Omit<Client, 'id'>), id: cSnap.id });
                }
                setIsLoading(false);
            } else {
                router.replace('/handyman/dashboard');
            }
        });

        return () => unsub();
    }, [firestore, jobId, router]);

    const handleAdvanceStatus = async () => {
        if (!firestore || !job || isUpdating) return;
        const config = STATUS_CONFIG[job.status];
        if (!config?.next) return;

        setIsUpdating(true);
        try {
            const updates: Record<string, any> = {
                status: config.next,
                updatedAt: serverTimestamp(),
            };
            if (config.next === 'in_progress') updates.startedAt = serverTimestamp();
            if (config.next === 'completed') {
                updates.completedAt = serverTimestamp();
                // Free up the handyman
                await updateDoc(doc(firestore, 'handymen', handymanUser!.uid), {
                    availability: 'available',
                    currentJobId: null,
                    updatedAt: serverTimestamp(),
                });
            }
            await updateDoc(doc(firestore, 'handyman_jobs', jobId), updates);
            toast({ title: config.next === 'completed' ? '✅ Job Complete!' : '🔧 Status Updated', description: `Mission advanced to ${config.next.replace('_', ' ')}.` });
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Update Failed', description: err.message });
        } finally {
            setIsUpdating(false);
        }
    };

    if (isLoading) return <LoadingSpinner />;
    if (!job) return null;

    const statusCfg = STATUS_CONFIG[job.status] ?? STATUS_CONFIG.accepted;
    const canAdvance = !!statusCfg.next;

    return (
        <div className={cn("min-h-screen font-display text-foreground flex flex-col animate-in fade-in duration-700", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>

            {/* Header */}
            <header className="fixed top-0 left-0 right-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 pt-12 pb-4 flex items-center justify-between shadow-sm">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-full size-10 bg-secondary/50 active:scale-90 transition-all" onClick={() => router.back()}>
                        <ArrowLeft size={20} className="text-primary" />
                    </Button>
                    <div>
                        <p className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground opacity-60">FixHub Terminal</p>
                        <h1 className="text-lg font-black uppercase tracking-tighter leading-tight">Active Job</h1>
                    </div>
                </div>
                <Badge className={cn('border text-[9px] font-black uppercase tracking-widest rounded-full px-3 py-1', statusCfg.color)}>
                    {statusCfg.label}
                </Badge>
            </header>

            <main className="flex-1 pt-36 pb-48 px-6 space-y-6">

                {/* Client Card */}
                <section className="bg-secondary/30 rounded-[2rem] border border-border/50 p-6 shadow-inner">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4">
                            <Avatar className="size-16 border-2 border-primary/20 shadow-xl">
                                <AvatarImage src={client?.photoURL} className="object-cover" />
                                <AvatarFallback className="font-black bg-secondary text-primary text-lg">
                                    {client?.firstName?.[0] || 'C'}
                                </AvatarFallback>
                            </Avatar>
                            <div className="space-y-1">
                                <h2 className="text-xl font-black uppercase tracking-tighter">
                                    {client?.firstName} {client?.lastName}
                                </h2>
                                <div className="flex items-center gap-1.5">
                                    <Badge variant="outline" className="h-5 px-2 border-primary/20 text-primary text-[8px] uppercase">
                                        {job.serviceType}
                                    </Badge>
                                    {client?.rating && (
                                        <span className="flex items-center gap-0.5 text-[9px] font-black text-amber-500">
                                            <Star size={10} fill="currentColor" />
                                            {client.rating.toFixed(1)}
                                        </span>
                                    )}
                                </div>
                                <p className="text-[9px] font-mono font-black opacity-40 uppercase tracking-widest pt-1">
                                    ID: #{job.id.substring(0, 8).toUpperCase()}
                                </p>
                            </div>
                        </div>
                        <Button
                            className="size-12 rounded-2xl shadow-lg shadow-primary/20 p-0"
                            onClick={openChat}
                            disabled={isChatCreating || !resolvedChatId}
                        >
                            {isChatCreating ? <Loader2 size={20} className="animate-spin" /> : <MessageSquare size={20} />}
                        </Button>
                    </div>
                </section>

                {/* Mission Stats */}
                <section className="grid grid-cols-2 gap-4">
                    <div className="bg-secondary/30 p-5 rounded-[1.5rem] border border-border/50 shadow-inner">
                        <span className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground block mb-2 opacity-60">Duration</span>
                        <div className="flex items-baseline gap-1.5">
                            <span className="text-3xl font-black tracking-tighter">{job.duration || '—'}</span>
                            <span className="text-[10px] font-bold uppercase tracking-widest opacity-40">hrs</span>
                        </div>
                    </div>
                    <div className="bg-primary/5 p-5 rounded-[1.5rem] border border-primary/10 shadow-inner">
                        <span className="text-[9px] font-black uppercase tracking-[0.2em] text-primary block mb-2 opacity-60">Settlement</span>
                        <div className="flex items-baseline gap-1 text-primary">
                            <span className="text-3xl font-black tracking-tighter">₣{job.totalCost?.toLocaleString() || '—'}</span>
                        </div>
                    </div>
                </section>

                {/* Location */}
                <section className="bg-secondary/30 rounded-[2rem] border border-border/50 p-6 shadow-inner space-y-4">
                    <div className="flex items-start gap-4">
                        <div className="size-10 rounded-2xl bg-primary/10 flex items-center justify-center shrink-0">
                            <MapPin size={18} className="text-primary" />
                        </div>
                        <div>
                            <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground opacity-60 mb-1">Job Site</p>
                            <p className="font-black text-sm leading-snug">{job.address}</p>
                        </div>
                    </div>
                    {job.description && (
                        <div className="flex items-start gap-4">
                            <div className="size-10 rounded-2xl bg-primary/10 flex items-center justify-center shrink-0">
                                <Wrench size={18} className="text-primary" />
                            </div>
                            <div>
                                <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground opacity-60 mb-1">Scope of Work</p>
                                <p className="font-medium text-sm leading-relaxed opacity-80">{job.description}</p>
                            </div>
                        </div>
                    )}
                </section>

                {/* Mission Steps */}
                <section className="bg-secondary/30 rounded-[2rem] border border-border/50 p-6 shadow-inner space-y-3">
                    <p className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground opacity-60 mb-4">Mission Protocol</p>
                    {(['accepted', 'in_progress', 'completed'] as HandymanJob['status'][]).map((step, i) => {
                        const idx = STATUS_FLOW.indexOf(job.status);
                        const stepIdx = STATUS_FLOW.indexOf(step);
                        const done = idx > stepIdx || job.status === 'completed';
                        const active = job.status === step;
                        return (
                            <div key={step} className={cn('flex items-center gap-3 p-4 rounded-2xl border transition-all', active ? 'border-primary/30 bg-primary/5' : done ? 'border-green-500/20 bg-green-500/5 opacity-60' : 'border-border/30 opacity-30')}>
                                <div className={cn('size-8 rounded-xl flex items-center justify-center shrink-0', active ? 'bg-primary text-white' : done ? 'bg-green-500 text-white' : 'bg-secondary/50')}>
                                    {done ? <CheckCircle2 size={16} /> : <span className="text-xs font-black">{i + 1}</span>}
                                </div>
                                <span className="text-[10px] font-black uppercase tracking-widest">
                                    {step === 'accepted' ? 'En Route to Site' : step === 'in_progress' ? 'Job In Progress' : 'Job Complete'}
                                </span>
                                {active && <ChevronRight size={14} className="ml-auto text-primary animate-pulse" />}
                            </div>
                        );
                    })}
                </section>

            </main>

            {/* Bottom Action Bar */}
            <div className="fixed bottom-0 left-0 right-0 z-50 bg-background/95 backdrop-blur-xl border-t border-border/50 p-6 pb-10 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                    <Button
                        variant="outline"
                        className="h-12 rounded-2xl border-border bg-secondary/30 hover:bg-primary/5 flex flex-col gap-0.5 transition-all active:scale-95"
                        onClick={openChat}
                        disabled={isChatCreating || !resolvedChatId}
                    >
                        {isChatCreating ? <Loader2 size={16} className="text-primary animate-spin" /> : <MessageSquare size={16} className="text-primary" />}
                        <span className="text-[10px] font-black uppercase tracking-widest">{isChatCreating ? '...' : 'Chat'}</span>
                    </Button>
                    <Button
                        variant="outline"
                        className="h-12 rounded-2xl border-border bg-secondary/30 hover:bg-primary/5 flex flex-col gap-0.5 transition-all"
                        asChild
                    >
                        <a href={`tel:${client?.phoneNumber || ''}`}>
                            <Phone size={16} className="text-primary" />
                            <span className="text-[10px] font-black uppercase tracking-widest">Call</span>
                        </a>
                    </Button>
                </div>

                {canAdvance && (
                    <Button
                        className="w-full h-16 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.15em] text-xs shadow-2xl shadow-primary/30 transition-all active:scale-[0.98]"
                        onClick={handleAdvanceStatus}
                        disabled={isUpdating}
                    >
                        {isUpdating ? <Loader2 size={20} className="animate-spin mr-2" /> : <Zap size={20} className="mr-2" />}
                        {statusCfg.nextLabel}
                    </Button>
                )}

                {job.status === 'completed' && (
                    <div className="flex items-center justify-center gap-2 py-3">
                        <ShieldCheck size={16} className="text-green-500" />
                        <span className="text-[10px] font-black uppercase tracking-widest text-green-600">Mission Completed & Synchronized</span>
                    </div>
                )}
            </div>
        </div>
    );
}
