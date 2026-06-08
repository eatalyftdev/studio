'use client';

/**
 * @fileOverview LyftCare Active Mission Hub.
 * High-fidelity terminal for caregiver mission execution.
 * 
 * - Real-time state synchronization.
 * - Client identity auditing.
 * - Integrated navigation and communication nodes.
 */

import React, { useState, useEffect } from 'react';
import { useMissionChat } from '@/hooks/use-mission-chat';
import { useRouter, useParams } from 'next/navigation';
import { useUser, useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { doc, getDoc, updateDoc, serverTimestamp, onSnapshot } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { 
    ArrowLeft, 
    MessageSquare, 
    Navigation, 
    CheckCircle2, 
    MoreHorizontal, 
    MapPin, 
    Clock, 
    ShieldCheck, 
    Check,
    AlertCircle,
    Activity,
    Zap,
    Briefcase,
    Phone,
    Loader2
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';

type Mission = {
    id: string;
    userId: string;
    nannyId: string;
    serviceType: string;
    address: string;
    status: 'requested' | 'accepted' | 'in_progress' | 'completed' | 'cancelled';
    scheduledAt: any;
    totalCost: number;
    duration: number;
    description?: string;
    chatId?: string;
};

type Customer = {
    id: string;
    firstName: string;
    lastName: string;
    photoURL?: string;
    phoneNumber?: string;
};

export default function NannyActiveMissionPage() {
    const params = useParams();
    const router = useRouter();
    const { user: nannyUser } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const missionId = params.missionId as string;

    const [isDark, setIsDark] = useState(true);
    const [mission, setMission] = useState<Mission | null>(null);
    const [customer, setCustomer] = useState<Customer | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isUpdating, setIsUpdating] = useState(false);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'dark';
        setIsDark(theme === 'dark');
    }, []);

    const { chatId: resolvedChatId, isCreating: isChatCreating, openChat } = useMissionChat({
        missionType: 'nanny',
        missionId: missionId,
        myUid: nannyUser?.uid,
        otherPartyUid: mission?.userId,
        existingChatId: mission?.chatId,
    });

    const mapBg = PlaceHolderImages.find(p => p.id === 'map-background');

    useEffect(() => {
        if (!firestore || !missionId) return;

        const missionRef = doc(firestore, 'nanny_jobs', missionId);
        const unsub = onSnapshot(missionRef, async (snap) => {
            if (snap.exists()) {
                const data = { ...(snap.data() as Omit<Mission, 'id'>), id: snap.id };
                setMission(data);

                // Fetch Customer Data
                if (data.userId) {
                    const cSnap = await getDoc(doc(firestore, 'users', data.userId));
                    if (cSnap.exists()) setCustomer({ ...(cSnap.data() as Omit<Customer, 'id'>), id: cSnap.id });
                }
                setIsLoading(false);
            } else {
                router.replace('/nanny/dashboard');
            }
        });

        return () => unsub();
    }, [firestore, missionId, router]);

    const updateMissionStatus = async (status: Mission['status']) => {
        if (!firestore || !missionId || !nannyUser) return;
        setIsUpdating(true);
        try {
            const missionRef = doc(firestore, 'nanny_jobs', missionId);
            const nannyRef = doc(firestore, 'nannies', nannyUser.uid);

            await updateDoc(missionRef, { 
                status, 
                updatedAt: serverTimestamp(),
                ...(status === 'completed' && { completedAt: serverTimestamp() })
            });

            if (status === 'completed') {
                await updateDoc(nannyRef, { 
                    availability: 'available', 
                    currentJobId: null,
                    updatedAt: serverTimestamp() 
                });
                toast({ title: "Mission Accomplished", description: "Ledger updated. Returning to dashboard." });
                router.push('/nanny/dashboard');
            } else {
                toast({ title: "Protocol Updated", description: `Manifest state synchronized to ${status.toUpperCase()}.` });
            }
        } catch (error) {
            toast({ variant: 'destructive', title: "Sync Failure", description: (error as Error).message });
        } finally {
            setIsUpdating(false);
        }
    };

    if (isLoading) return <LoadingSpinner />;
    if (!mission) return null;

    const isWorking = mission.status === 'in_progress';

    return (
        <div className={cn("flex min-h-screen flex-col font-display text-foreground max-w-md mx-auto w-full border-x border-border/50 shadow-2xl animate-in fade-in duration-1000 overflow-hidden", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>
            
            {/* Status Bar Space & Global Header */}
            <div className="sticky top-0 z-50 bg-background/90 backdrop-blur-xl border-b border-border/50">
                <div className="h-8 w-full flex items-center justify-between px-6 opacity-40">
                    <span className="text-[10px] font-black">9:41</span>
                    <Activity size={12} className="text-primary animate-pulse" />
                </div>
                <header className="px-6 py-4 flex items-center justify-between">
                    <Button variant="ghost" size="icon" className="rounded-full size-10 bg-secondary/50" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div className="flex flex-col items-center">
                        <h1 className="text-[10px] uppercase tracking-[0.3em] text-primary font-black">Mission Manifest</h1>
                        <div className="flex items-center gap-1.5 mt-1">
                            <div className={cn("size-1.5 rounded-full bg-primary", isWorking && "animate-pulse")} />
                            <span className="text-[10px] font-bold uppercase tracking-widest opacity-60">
                                {isWorking ? 'Task in Progress' : 'Dispatch Active'}
                            </span>
                        </div>
                    </div>
                    <Button variant="ghost" size="icon" className="rounded-full size-10 bg-secondary/50">
                        <MoreHorizontal size={20} />
                    </Button>
                </header>
            </div>

            <main className="flex-1 overflow-y-auto no-scrollbar px-6 pt-6 pb-40 space-y-8">
                
                {/* Client Identity Node */}
                <section className="bg-card rounded-[2.5rem] p-6 border-2 border-primary/10 shadow-xl relative overflow-hidden group">
                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary to-transparent opacity-40"></div>
                    <div className="flex items-center justify-between relative z-10">
                        <div className="flex gap-4">
                            <div className="relative">
                                <Avatar className="size-16 border-2 border-primary/20 p-0.5 rounded-2xl shadow-lg">
                                    <AvatarImage src={customer?.photoURL} className="object-cover" />
                                    <AvatarFallback className="font-black bg-secondary text-primary">{customer?.firstName[0]}</AvatarFallback>
                                </Avatar>
                                <div className="absolute -bottom-1 -right-1 size-6 bg-green-500 rounded-full border-2 border-background flex items-center justify-center shadow-sm">
                                    <ShieldCheck size={12} className="text-white" />
                                </div>
                            </div>
                            <div className="space-y-1">
                                <h2 className="text-xl font-black uppercase tracking-tighter">{customer?.firstName} {customer?.lastName}</h2>
                                <p className="text-primary font-black text-[10px] uppercase tracking-widest flex items-center gap-1.5">
                                    <Badge variant="outline" className="h-5 px-2 border-primary/20 text-primary text-[8px] uppercase">{mission.serviceType}</Badge>
                                </p>
                                <p className="text-[9px] font-mono font-black opacity-40 uppercase tracking-widest pt-1">ID: #{mission.id.substring(0,8).toUpperCase()}</p>
                            </div>
                        </div>
                        <Button className="size-12 rounded-2xl shadow-lg shadow-primary/20 p-0" onClick={openChat} disabled={isChatCreating || !resolvedChatId}>
                            <MessageSquare size={20} />
                        </Button>
                    </div>
                </section>

                {/* Stats Ledger */}
                <section className="grid grid-cols-2 gap-4">
                    <div className="bg-secondary/30 p-5 rounded-[1.5rem] border border-border/50 shadow-inner group transition-all hover:border-primary/30">
                        <span className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground block mb-2 opacity-60">Manifest Duration</span>
                        <div className="flex items-baseline gap-1.5 text-foreground">
                            <span className="text-3xl font-black tracking-tighter">{mission.duration || 4.5}</span>
                            <span className="text-[10px] font-bold uppercase tracking-widest opacity-40">hours</span>
                        </div>
                    </div>
                    <div className="bg-primary/5 p-5 rounded-[1.5rem] border border-primary/10 shadow-inner group transition-all hover:border-primary/30">
                        <span className="text-[9px] font-black uppercase tracking-[0.2em] text-primary block mb-2 opacity-60">Est. Settlement</span>
                        <div className="flex items-baseline gap-1 text-primary">
                            <span className="text-3xl font-black tracking-tighter">₣{mission.totalCost?.toLocaleString() || '---'}</span>
                        </div>
                    </div>
                </section>

                {/* Geolocation Protocol */}
                <section className="space-y-4">
                    <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground ml-1">Site Location</h3>
                    <div className="relative rounded-[2.5rem] overflow-hidden h-48 group shadow-xl border border-border/50">
                        {mapBg && <Image src={mapBg.imageUrl} alt="" fill className="object-cover opacity-40 grayscale group-hover:scale-110 duration-1000 transition-transform" />}
                        <div className="absolute inset-0 bg-gradient-to-t from-background via-transparent to-transparent"></div>
                        <div className="absolute bottom-6 left-6 right-6 flex items-center justify-between z-10">
                            <div className="max-w-[60%]">
                                <p className="text-xs font-black uppercase tracking-tighter truncate text-foreground">{mission.address}</p>
                                <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">Primary Site Node</p>
                            </div>
                            <Button className="h-10 px-5 rounded-xl bg-primary hover:bg-red-600 text-white font-black text-[9px] uppercase tracking-widest shadow-lg active:scale-95 transition-all gap-2">
                                <Navigation size={14} />
                                NAVIGATE
                            </Button>
                        </div>
                    </div>
                </section>

                {/* Technical Instructions */}
                <section className="space-y-4">
                    <div className="flex items-center justify-between px-1">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground">Manifest Briefing</h3>
                        <Badge variant="outline" className="border-primary/20 text-primary text-[8px] animate-pulse">URGENT NODE</Badge>
                    </div>
                    <div className="bg-primary/5 border-l-4 border-primary p-6 rounded-[1.5rem] rounded-tl-none shadow-sm">
                        <p className="text-sm leading-relaxed italic font-medium opacity-80 text-foreground/80">
                            "{mission.description || 'No special requirements detailed for this manifest node. Maintain standard protocol.'}"
                        </p>
                    </div>
                </section>

                {/* Mission Checklist (Optional Expansion) */}
                <section className="space-y-6">
                    <div className="flex items-center justify-between px-1">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground">Fulfillment Node</h3>
                        <Badge variant="secondary" className="text-[8px] font-black uppercase">Standard Audit</Badge>
                    </div>
                    <div className="space-y-3">
                        <div className="flex items-center gap-4 bg-secondary/30 p-5 rounded-[1.5rem] border border-border/50 opacity-60 grayscale group">
                            <div className="size-6 rounded-lg bg-primary flex items-center justify-center shadow-sm">
                                <Check size={14} className="text-white stroke-[4px]" />
                            </div>
                            <span className="text-xs font-bold uppercase tracking-tight line-through">Security Handshake Verified</span>
                        </div>
                        <div className={cn(
                            "flex items-center gap-4 p-5 rounded-[1.5rem] border transition-all duration-500",
                            isWorking ? "bg-primary/5 border-primary/30" : "bg-secondary/30 border-border/50 opacity-40"
                        )}>
                            <div className={cn(
                                "size-6 rounded-lg flex items-center justify-center transition-all",
                                isWorking ? "bg-primary shadow-lg shadow-primary/20" : "border-2 border-muted-foreground/30"
                            )}>
                                {isWorking && <Zap size={14} className="text-white fill-current animate-pulse" />}
                            </div>
                            <span className={cn("text-xs font-black uppercase tracking-tight", isWorking ? "text-foreground" : "text-muted-foreground")}>
                                {isWorking ? "Continuous Observation Active" : "Arrival Pending"}
                            </span>
                        </div>
                    </div>
                </section>
            </main>

            {/* Platform Control Dock */}
            <footer className="fixed bottom-0 left-0 right-0 p-6 pt-10 bg-gradient-to-t from-background via-background to-transparent z-[60]">
                <div className="max-w-md mx-auto space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                        <Button
                            variant="outline"
                            className="h-12 rounded-2xl border-border bg-background hover:bg-secondary font-black tracking-widest uppercase text-[10px] flex flex-col gap-0.5 transition-all active:scale-95"
                            onClick={openChat}
                            disabled={isChatCreating || !resolvedChatId}
                        >
                            {isChatCreating ? <Loader2 size={16} className="text-primary animate-spin" /> : <MessageSquare size={16} className="text-primary" />}
                            <span>{isChatCreating ? '...' : 'Chat'}</span>
                        </Button>
                        <Button
                            variant="outline"
                            className="h-12 rounded-2xl border-border bg-background hover:bg-secondary font-black tracking-widest uppercase text-[10px] flex flex-col gap-0.5 transition-all"
                            asChild
                        >
                            <a href={`tel:${customer?.phoneNumber || ''}`}>
                                <Phone size={16} className="text-primary" />
                                <span>Call</span>
                            </a>
                        </Button>
                    </div>
                    <div className="flex gap-4">
                        <Button 
                            disabled={isWorking || isUpdating || mission.status === 'completed'}
                            onClick={() => updateMissionStatus('in_progress')}
                            variant="outline" 
                            className="flex-1 h-16 rounded-[1.5rem] border-border bg-background hover:bg-secondary font-black tracking-widest uppercase text-xs transition-all active:scale-95 shadow-sm"
                        >
                            Arrived
                        </Button>
                        <Button 
                            disabled={!isWorking || isUpdating}
                            onClick={() => updateMissionStatus('completed')}
                            className="flex-[2] h-16 bg-primary hover:bg-red-600 text-white font-black rounded-[1.5rem] shadow-2xl shadow-primary/30 flex items-center justify-center gap-3 active:scale-[0.98] transition-all group overflow-hidden relative"
                        >
                            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                            <span className="relative z-10 uppercase tracking-[0.2em]">{isUpdating ? 'SYNCING...' : 'Complete Service'}</span>
                            <CheckCircle2 size={20} className="relative z-10 transition-transform group-hover:scale-110" />
                        </Button>
                    </div>
                </div>
                
                {/* iOS Home Protocol */}
                <div className="mt-6 w-32 h-1.5 bg-foreground/10 rounded-full mx-auto"></div>
            </footer>
        </div>
    );
}
