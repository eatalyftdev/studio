'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useUser, useDoc, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { doc, collection, query, orderBy, serverTimestamp } from 'firebase/firestore';
import { addDocumentNonBlocking, setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ArrowLeft, Send, CheckCircle2, Clock, ShieldCheck, Phone } from 'lucide-react';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { playNotificationSound } from '@/lib/sound';

type SupportTicket = {
  id: string;
  userId: string;
  subject: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  createdAt: any;
};

type SupportReply = {
  id: string;
  senderId: string;
  senderRole: 'admin' | 'user';
  message: string;
  createdAt: any;
};

export default function TicketConversationPage() {
    const params = useParams();
    const router = useRouter();
    const { user } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const [replyText, setReplyText] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const scrollRef = useRef<HTMLDivElement>(null);
    
    const ticketId = params.ticketId as string;

    const ticketRef = useMemoFirebase(() => {
        if (!firestore || !ticketId) return null;
        return doc(firestore, 'support_tickets', ticketId);
    }, [firestore, ticketId]);

    const { data: ticket, isLoading: isTicketLoading } = useDoc<SupportTicket>(ticketRef);

    const repliesQuery = useMemoFirebase(() => {
        if (!firestore || !ticketId) return null;
        return query(collection(firestore, 'support_tickets', ticketId, 'replies'), orderBy('createdAt', 'asc'));
    }, [firestore, ticketId]);

    const { data: replies, isLoading: areRepliesLoading } = useCollection<SupportReply>(repliesQuery);

    useEffect(() => {
        if (!areRepliesLoading && replies && replies.length > 0) {
            const lastReply = replies[replies.length - 1];
            // Play notification sound for incoming administrative replies
            if (lastReply.senderRole === 'admin' && lastReply.id !== '_init') {
                playNotificationSound();
            }
        }
        scrollRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [replies, areRepliesLoading]);

    const handleSendReply = async () => {
        if (!replyText.trim() || !user || !ticketRef || !firestore) return;
        
        const msg = replyText.trim();
        setIsSubmitting(true);
        setReplyText('');

        try {
            const repliesCol = collection(firestore, 'support_tickets', ticketId, 'replies');
            await addDocumentNonBlocking(repliesCol, {
                senderId: user.uid,
                senderRole: 'user',
                message: msg,
                createdAt: serverTimestamp(),
            });

            // Re-open ticket if it was resolved
            if (ticket?.status === 'resolved' || ticket?.status === 'closed') {
                setDocumentNonBlocking(ticketRef, { status: 'in_progress', updatedAt: serverTimestamp() }, { merge: true });
            }
        } catch (error) {
            toast({ variant: 'destructive', title: 'Dispatch Failed', description: (error as Error).message });
            setReplyText(msg);
        } finally {
            setIsSubmitting(false);
        }
    };

    if (isTicketLoading) return <LoadingSpinner />;
    if (!ticket) return <div className="flex h-screen items-center justify-center p-8 uppercase font-black opacity-20">Inquiry Terminated</div>;

    return (
        <div className="flex flex-col h-screen w-full max-w-md mx-auto bg-background-dark text-white animate-in fade-in duration-700 overflow-hidden shadow-2xl">
            <header className="sticky top-0 z-50 bg-background-dark/90 backdrop-blur-xl border-b border-white/5 px-6 py-4 flex items-center justify-between">
                <Button variant="ghost" size="icon" className="rounded-full size-11 bg-white/5" onClick={() => router.back()}>
                    <ArrowLeft size={20} />
                </Button>
                <div className="flex flex-col items-center">
                    <span className="text-[10px] font-black text-primary uppercase tracking-[0.3em]">Support Node</span>
                    <h1 className="text-sm font-black uppercase tracking-tighter">#{ticket.id.substring(0,8).toUpperCase()}</h1>
                </div>
                <Button variant="ghost" size="icon" className="rounded-full size-11 bg-white/5">
                    <Phone size={18} className="text-primary" />
                </Button>
            </header>

            <main className="flex-1 overflow-y-auto no-scrollbar p-6 space-y-8">
                {/* Original Inquiry Node */}
                <div className="space-y-4">
                    <div className="p-6 rounded-[2rem] bg-card border border-white/5 shadow-2xl relative overflow-hidden group">
                        <div className="absolute top-0 left-0 w-full h-1 bg-primary/20"></div>
                        <h3 className="text-lg font-black uppercase tracking-tighter text-primary mb-2 leading-none">{ticket.subject}</h3>
                        <p className="text-xs font-medium text-[#cb9090] leading-relaxed opacity-80">{ticket.message}</p>
                        <div className="mt-4 flex items-center justify-between">
                            <span className="text-[8px] font-black uppercase tracking-[0.3em] opacity-40">Mission Initialized</span>
                            <Badge variant="outline" className="text-[8px] h-4 font-black uppercase border-primary/20 text-primary">
                                {ticket.createdAt ? format(ticket.createdAt.toDate(), 'MMM d, p') : 'Syncing...'}
                            </Badge>
                        </div>
                    </div>
                </div>

                <div className="space-y-6 pb-4">
                    {replies?.filter(r => r.id !== '_init').map((reply) => {
                        const isAdmin = reply.senderRole === 'admin';
                        return (
                            <div key={reply.id} className={cn("flex flex-col gap-2 max-w-[85%]", isAdmin ? "mr-auto" : "ml-auto items-end")}>
                                <div className="flex items-center gap-2 mb-1 px-1">
                                    <span className="text-[9px] font-black uppercase tracking-widest opacity-40">{isAdmin ? 'Support Pilot' : 'Client Node'}</span>
                                    <span className="text-[8px] font-bold opacity-20">{reply.createdAt ? format(reply.createdAt.toDate(), 'p') : ''}</span>
                                </div>
                                <div className={cn(
                                    "p-4 rounded-[1.5rem] text-sm font-medium leading-relaxed shadow-lg border backdrop-blur-md",
                                    isAdmin 
                                        ? "bg-secondary border-white/5 text-white rounded-tl-none" 
                                        : "bg-primary border-primary/20 text-white rounded-tr-none shadow-primary/10"
                                )}>
                                    {reply.message}
                                </div>
                            </div>
                        )
                    })}
                    <div ref={scrollRef} />
                </div>
            </main>

            <footer className="p-6 bg-background-dark/90 backdrop-blur-xl border-t border-white/5 pb-safe">
                <div className="relative group">
                    <Textarea 
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder="Transmit intelligence..." 
                        className="min-h-[80px] rounded-2xl bg-white/5 border-none p-4 text-sm font-medium focus:ring-1 focus:ring-primary/30 resize-none pr-14 shadow-inner text-white placeholder:text-white/20"
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                handleSendReply();
                            }
                        }}
                    />
                    <Button 
                        size="icon" 
                        onClick={handleSendReply}
                        disabled={isSubmitting || !replyText.trim()}
                        className="absolute bottom-3 right-3 size-11 rounded-xl shadow-2xl shadow-primary/30 active:scale-90 transition-all"
                    >
                        <Send size={18} />
                    </Button>
                </div>
                <div className="mt-4 flex justify-center items-center gap-3 opacity-20">
                    <ShieldCheck size={12} className="text-primary" />
                    <span className="text-[8px] font-black uppercase tracking-[0.4em]">Node Cluster Sync Active</span>
                </div>
            </footer>
        </div>
    );
}