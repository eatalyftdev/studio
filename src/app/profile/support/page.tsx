
'use client';

import React, { useMemo } from 'react';
import { useUser, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, where, orderBy } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft, Plus, LifeBuoy, ChevronRight, Clock, CheckCircle2, MessageSquare, AlertCircle } from 'lucide-react';
import LoadingSpinner from '@/components/loading-spinner';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import BottomNav from '@/components/bottom-nav';
import { cn } from '@/lib/utils';
import EatalyftBot from '@/components/eatalyft-bot';

type SupportTicket = {
  id: string;
  userId: string;
  subject: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  createdAt: any;
};

export default function SupportHubPage() {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const firestore = useFirestore();

    const ticketsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(collection(firestore, 'support_tickets'), where('userId', '==', user.uid), orderBy('createdAt', 'desc'));
    }, [user, firestore]);

    const { data: tickets, isLoading: areTicketsLoading } = useCollection<SupportTicket>(ticketsQuery);

    const getStatusConfig = (status: string) => {
        switch (status) {
            case 'resolved': return { color: "text-green-500 border-green-500/20 bg-green-500/5", icon: CheckCircle2 };
            case 'in_progress': return { color: "text-blue-500 border-blue-500/20 bg-blue-500/5", icon: Clock };
            case 'open': return { color: "text-orange-500 border-orange-500/20 bg-orange-500/5", icon: AlertCircle, pulse: true };
            default: return { color: "text-muted-foreground", icon: Clock };
        }
    };

    if (isUserLoading || areTicketsLoading) return <LoadingSpinner />;

    return (
        <div className="relative flex flex-col h-full min-h-screen w-full max-w-md mx-auto overflow-hidden bg-background animate-in fade-in duration-700 shadow-2xl border-x border-border/50">
            <header className="sticky top-0 z-40 bg-background/95 backdrop-blur-md px-4 py-4 flex items-center justify-between border-b border-border/50">
                <Button variant="ghost" size="icon" className="rounded-full size-10 bg-secondary/50" onClick={() => router.back()}>
                    <ArrowLeft className="size-5" />
                </Button>
                <div className="flex flex-col items-center">
                    <h1 className="text-sm font-black uppercase tracking-[0.2em]">Inquiry Hub</h1>
                    <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">Mission Assurance</p>
                </div>
                <Button variant="ghost" size="icon" className="rounded-full bg-primary/10 text-primary hover:bg-primary hover:text-white transition-all" asChild>
                    <Link href="/profile/support/new">
                        <Plus className="size-5" />
                    </Link>
                </Button>
            </header>

            <main className="flex-1 overflow-y-auto no-scrollbar p-6 space-y-8 pb-32">
                <div className="flex flex-col gap-2">
                    <h2 className="text-3xl font-black tracking-tighter uppercase leading-none">Ecosystem <br/> <span className="text-primary">Support</span></h2>
                    <p className="text-xs text-muted-foreground font-medium uppercase tracking-widest">Global administrative assistance ledger.</p>
                </div>

                {/* EataBot mascot — animated brand greeter */}
                <div className="flex flex-col items-center gap-3 py-4 rounded-[2rem] bg-gradient-to-br from-primary/5 via-transparent to-primary/10 border border-primary/10 relative overflow-hidden">
                    <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,hsl(var(--primary)/0.18),transparent_60%)] pointer-events-none" />
                    <EatalyftBot variant="hero" />
                    <div className="text-center px-6 relative z-10">
                        <p className="text-xs font-black uppercase tracking-[0.3em] text-foreground">EataBot at your service</p>
                        <p className="text-[10px] text-muted-foreground font-medium mt-1">Open a ticket below or chat with us via WhatsApp.</p>
                    </div>
                </div>

                <div className="flex flex-col gap-4">
                    {tickets && tickets.filter(t => t.id !== '_init').length > 0 ? (
                        tickets.filter(t => t.id !== '_init').map((ticket) => {
                            const config = getStatusConfig(ticket.status);
                            const StatusIcon = config.icon;
                            const date = ticket.createdAt?.toDate ? ticket.createdAt.toDate() : (ticket.createdAt?.seconds ? new Date(ticket.createdAt.seconds * 1000) : new Date());

                            return (
                                <Link key={ticket.id} href={`/history/support/${ticket.id}`} className="group relative p-5 rounded-[1.5rem] bg-card border border-border/50 hover:border-primary/30 transition-all duration-500 active:scale-[0.98] shadow-sm">
                                    <div className="flex justify-between items-start mb-3">
                                        <div className="space-y-1">
                                            <div className="flex items-center gap-2">
                                                <Badge variant="outline" className="text-[8px] font-black uppercase h-4 px-1.5 border-primary/20 text-primary">#{ticket.id.substring(0,6).toUpperCase()}</Badge>
                                                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">{format(date, 'MMM d, yyyy')}</span>
                                            </div>
                                            <h3 className="text-sm font-black uppercase tracking-tight truncate max-w-[200px] pt-1">{ticket.subject}</h3>
                                        </div>
                                        <Badge variant={ticket.priority === 'urgent' ? 'destructive' : 'secondary'} className="text-[8px] font-black uppercase px-1.5 h-4">{ticket.priority}</Badge>
                                    </div>
                                    <p className="text-xs text-muted-foreground line-clamp-1 mb-4 font-medium opacity-80">{ticket.message}</p>
                                    <div className="flex items-center justify-between pt-2 border-t border-border/10">
                                        <div className={cn("flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest", config.color)}>
                                            {config.pulse && <span className="size-1.5 rounded-full bg-orange-500 animate-pulse mr-0.5"></span>}
                                            <StatusIcon size={10} />
                                            {ticket.status.replace('_', ' ')}
                                        </div>
                                        <ChevronRight size={14} className="text-muted-foreground opacity-30 group-hover:opacity-100 group-hover:text-primary transition-all" />
                                    </div>
                                </Link>
                            )
                        })
                    ) : (
                        <div className="flex flex-col items-center justify-center py-12 text-center">
                            <p className="text-xs font-black uppercase tracking-[0.3em] text-muted-foreground">No Support History</p>
                            <Button variant="link" className="text-primary mt-2 font-black uppercase text-[10px]" asChild>
                                <Link href="/profile/support/new">Initialize Inquiry</Link>
                            </Button>
                        </div>
                    )}
                </div>

                <div className="pt-6">
                    <div className="p-6 rounded-[2rem] bg-secondary/30 border border-border/50 text-center space-y-4">
                        <div className="size-12 rounded-2xl bg-background mx-auto flex items-center justify-center border border-border/50">
                            <LifeBuoy className="size-6 text-muted-foreground" />
                        </div>
                        <div className="space-y-1">
                            <h4 className="text-sm font-black uppercase tracking-widest">Need Direct Sync?</h4>
                            <p className="text-[10px] text-muted-foreground font-medium px-4">Our support pilots are standing by via encrypted WhatsApp channels.</p>
                        </div>
                        <Button className="w-full h-14 rounded-xl bg-white text-slate-900 font-black uppercase tracking-widest text-[10px] shadow-sm hover:scale-[0.98] transition-transform" asChild>
                            <a href="https://wa.me/237676998732" target="_blank">Connect to Live Proxy</a>
                        </Button>
                    </div>
                </div>
            </main>
            <BottomNav />
        </div>
    );
}
