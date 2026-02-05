'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useUser, useDoc, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { doc, collection, query, orderBy, serverTimestamp, getDoc } from 'firebase/firestore';
import { addDocumentNonBlocking, setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ArrowLeft, Send, CheckCircle2, Clock, AlertCircle } from 'lucide-react';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';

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
        scrollRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [replies]);

    const handleSendReply = async () => {
        if (!replyText.trim() || !user || !ticketRef) return;
        setIsSubmitting(true);

        try {
            const repliesCol = collection(firestore!, 'support_tickets', ticketId, 'replies');
            await addDocumentNonBlocking(repliesCol, {
                senderId: user.uid,
                senderRole: 'user',
                message: replyText,
                createdAt: serverTimestamp(),
            });

            // Update status if it was closed
            if (ticket?.status === 'resolved' || ticket?.status === 'closed') {
                setDocumentNonBlocking(ticketRef, { status: 'in_progress', updatedAt: serverTimestamp() }, { merge: true });
            }

            setReplyText('');
            toast({ title: 'Message Dispatched' });
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Dispatch Failed', description: error.message });
        } finally {
            setIsSubmitting(false);
        }
    };

    if (isTicketLoading) return <LoadingSpinner />;
    if (!ticket) return <div className="p-8 text-center text-muted-foreground uppercase font-black">Inquiry Node Terminated</div>;

    return (
        <div className="flex flex-col h-screen w-full max-w-md mx-auto bg-background animate-in fade-in duration-700 overflow-hidden">
            <header className="sticky top-0 z-40 bg-background/95 backdrop-blur-md px-4 py-4 flex items-center justify-between border-b border-border/50">
                <Button variant="ghost" size="icon" className="rounded-full" onClick={() => router.back()}>
                    <ArrowLeft className="size-5" />
                </Button>
                <div className="flex flex-col items-center">
                    <h1 className="text-sm font-black uppercase tracking-[0.2em]">Inquiry Thread</h1>
                    <span className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">REF: #{ticket.id.substring(0,8)}</span>
                </div>
                <div className="size-10" />
            </header>

            <main className="flex-1 overflow-y-auto no-scrollbar p-6 space-y-8 bg-secondary/10">
                {/* Original Message */}
                <div className="space-y-4">
                    <div className="flex items-center gap-3">
                        <Avatar className="size-10 border-2 border-primary/20">
                            <AvatarImage src={user?.photoURL || ''} />
                            <AvatarFallback className="font-black bg-secondary text-primary">{user?.displayName?.[0]}</AvatarFallback>
                        </Avatar>
                        <div className="flex flex-col">
                            <span className="text-xs font-black uppercase tracking-tighter">Mission Start</span>
                            <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">{ticket.createdAt ? format(ticket.createdAt.toDate(), 'MMM d, p') : ''}</span>
                        </div>
                    </div>
                    <div className="p-5 rounded-2xl bg-card border border-border shadow-sm">
                        <h3 className="text-sm font-black text-primary uppercase tracking-tight mb-2">{ticket.subject}</h3>
                        <p className="text-xs font-medium text-slate-600 leading-relaxed">{ticket.message}</p>
                    </div>
                </div>

                <div className="h-px w-full bg-border/50 flex items-center justify-center">
                    <span className="bg-background px-4 text-[8px] font-black uppercase tracking-[0.3em] text-muted-foreground">Intelligence Stream</span>
                </div>

                {/* Conversation */}
                <div className="space-y-6">
                    {replies?.filter(r => r.id !== '_init').map((reply) => {
                        const isAdmin = reply.senderRole === 'admin';
                        return (
                            <div key={reply.id} className={cn("flex flex-col gap-2 max-w-[85%]", isAdmin ? "mr-auto" : "ml-auto items-end")}>
                                <div className="flex items-center gap-2 mb-1 px-1">
                                    <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">{isAdmin ? 'Admin Response' : 'My Reply'}</span>
                                    <span className="text-[8px] font-bold text-muted-foreground opacity-40">{reply.createdAt ? format(reply.createdAt.toDate(), 'p') : ''}</span>
                                </div>
                                <div className={cn(
                                    "p-4 rounded-2xl text-xs font-medium leading-relaxed shadow-sm",
                                    isAdmin ? "bg-secondary border border-border text-foreground rounded-tl-none" : "bg-primary text-white rounded-tr-none shadow-primary/20"
                                )}>
                                    {reply.message}
                                </div>
                            </div>
                        )
                    })}
                    <div ref={scrollRef} />
                </div>
            </main>

            <footer className="p-4 bg-background border-t border-border/50 pb-safe">
                <div className="relative group">
                    <Textarea 
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder="Add intelligence to thread..." 
                        className="min-h-[100px] rounded-2xl bg-secondary/50 border-none p-4 text-xs font-medium focus:ring-primary/20 resize-none pr-12 shadow-inner"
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
                        className="absolute bottom-3 right-3 size-10 rounded-xl shadow-lg shadow-primary/20"
                    >
                        <Send size={16} />
                    </Button>
                </div>
            </footer>
        </div>
    );
}
