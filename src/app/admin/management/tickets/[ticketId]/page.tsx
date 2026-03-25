'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useUser, useDoc, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { doc, collection, query, orderBy, serverTimestamp, getDoc } from 'firebase/firestore';
import { setDocumentNonBlocking, addDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ArrowLeft, Send, LifeBuoy, User, Clock, CheckCircle, ShieldCheck, Mail, Phone, Calendar } from 'lucide-react';
import { format } from 'date-fns';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { sendNotification } from '@/ai/flows/send-notification-flow';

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

export default function SupportTicketReplyPage() {
    const params = useParams();
    const router = useRouter();
    const { user: adminUser } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const [replyText, setReplyText] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const repliesEndRef = useRef<HTMLDivElement>(null);
    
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

    const [customer, setCustomer] = useState<{ firstName: string; lastName: string; email: string; avatar: string; fcmToken?: string } | null>(null);

    useEffect(() => {
        if (!firestore || !ticket?.userId) return;
        getDoc(doc(firestore, 'users', ticket.userId)).then(snap => {
            if (snap.exists()) {
                const data = snap.data();
                setCustomer({
                    firstName: data.firstName || 'Customer',
                    lastName: data.lastName || '',
                    email: data.email || '',
                    avatar: data.photoURL || '',
                    fcmToken: data.fcmToken,
                });
            }
        });
    }, [firestore, ticket?.userId]);

    useEffect(() => {
        repliesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [replies]);

    const handleSendReply = async () => {
        if (!replyText.trim() || !adminUser || !ticketRef) return;
        setIsSubmitting(true);

        try {
            const repliesCol = collection(firestore!, 'support_tickets', ticketId, 'replies');
            await addDocumentNonBlocking(repliesCol, {
                senderId: adminUser.uid,
                senderRole: 'admin',
                message: replyText,
                createdAt: serverTimestamp(),
            });

            // Update ticket status
            if (ticket?.status === 'open') {
                setDocumentNonBlocking(ticketRef, { status: 'in_progress', updatedAt: serverTimestamp() }, { merge: true });
            }

            // Trigger Push Notification to Customer
            if (customer?.fcmToken) {
                sendNotification({
                    fcmToken: customer.fcmToken,
                    title: 'Support Update',
                    body: 'A support agent has replied to your inquiry.',
                    sound: 'default',
                    data: {
                        type: 'ticket_reply',
                        ticketId: ticketId,
                        route: `/profile/support/tickets/${ticketId}`
                    }
                }).catch(console.error);
            }

            setReplyText('');
            toast({ title: 'Reply Dispatched', description: 'User has been notified via push alert.' });
        } catch (error) {
            toast({ variant: 'destructive', title: 'Dispatch Failed', description: (error as Error).message });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleResolve = () => {
        if (!ticketRef) return;
        setDocumentNonBlocking(ticketRef, { status: 'resolved', updatedAt: serverTimestamp() }, { merge: true });
        toast({ title: 'Ticket Resolved', description: 'This inquiry has been marked as completed.' });
    };

    if (isTicketLoading) return <LoadingSpinner />;
    if (!ticket) return <div className="p-8 text-center text-foreground">Ticket not found.</div>;

    return (
        <div className="flex-1 flex flex-col h-[calc(100vh-160px)] animate-in fade-in duration-700">
            {/* Header */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
                <div className="flex items-center gap-4">
                    <Button variant="outline" size="icon" className="rounded-full bg-background" onClick={() => router.back()}>
                        <ArrowLeft size={18} />
                    </Button>
                    <div>
                        <h2 className="text-2xl font-black tracking-tighter uppercase text-foreground">Reply to Ticket</h2>
                        <p className="text-xs text-muted-foreground font-bold uppercase tracking-widest mt-1">Transaction Ref: #{ticket.id.substring(0,8)}</p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Button variant="outline" size="sm" className="h-10 font-bold uppercase tracking-widest text-[10px]" onClick={handleResolve} disabled={ticket.status === 'resolved'}>
                        {ticket.status === 'resolved' ? 'Resolved' : 'Mark Resolved'}
                    </Button>
                    <Button size="sm" className="h-10 font-black uppercase tracking-widest text-[10px] shadow-lg shadow-primary/20" onClick={handleSendReply} disabled={isSubmitting || !replyText.trim()}>
                        <Send size={14} className="mr-2" /> Send Response
                    </Button>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 flex-1 min-h-0">
                {/* Main Thread */}
                <div className="lg:col-span-8 flex flex-col gap-6 overflow-hidden">
                    <Card className="flex flex-col flex-1 overflow-hidden bg-card border-none shadow-sm">
                        <div className="flex-1 overflow-y-auto p-6 space-y-8 no-scrollbar bg-secondary/10">
                            {/* Original Inquiry */}
                            <div className="flex gap-4">
                                <Avatar className="size-10 border border-primary/20">
                                    <AvatarImage src={customer?.avatar} />
                                    <AvatarFallback>{customer?.firstName[0]}</AvatarFallback>
                                </Avatar>
                                <div className="flex-1 space-y-2">
                                    <div className="flex items-center justify-between">
                                        <p className="text-sm font-bold text-foreground">{customer?.firstName} {customer?.lastName} <span className="text-muted-foreground font-medium text-xs ml-2 uppercase tracking-tighter">Opened the ticket</span></p>
                                        <span className="text-[10px] font-bold text-muted-foreground uppercase">{ticket.createdAt ? format(ticket.createdAt.toDate(), 'MMM d, p') : ''}</span>
                                    </div>
                                    <div className="p-4 rounded-2xl bg-white border border-border/50 shadow-sm">
                                        <h4 className="font-black text-sm uppercase mb-2 text-primary">{ticket.subject}</h4>
                                        <p className="text-sm text-slate-600 leading-relaxed font-medium">{ticket.message}</p>
                                    </div>
                                </div>
                            </div>

                            {/* Replies */}
                            {areRepliesLoading ? <div className="flex justify-center py-8"><LoadingSpinner /></div> : (
                                replies?.filter(r => r.id !== '_init').map((reply) => {
                                    const isAdmin = reply.senderRole === 'admin';
                                    return (
                                        <div key={reply.id} className={cn("flex gap-4", isAdmin && "flex-row-reverse")}>
                                            <Avatar className={cn("size-10 border", isAdmin ? "border-primary/20 bg-primary/5" : "border-border")}>
                                                <AvatarImage src={isAdmin ? adminUser?.photoURL || '' : customer?.avatar} />
                                                <AvatarFallback>{isAdmin ? 'A' : customer?.firstName[0]}</AvatarFallback>
                                            </Avatar>
                                            <div className={cn("flex-1 space-y-2", isAdmin && "text-right")}>
                                                <div className={cn("flex items-center justify-between", isAdmin && "flex-row-reverse")}>
                                                    <p className="text-sm font-bold text-foreground">
                                                        {isAdmin ? 'System Support' : `${customer?.firstName} ${customer?.lastName}`} 
                                                        <span className="text-muted-foreground font-medium text-xs mx-2 uppercase tracking-tighter">
                                                            {isAdmin ? 'Admin Response' : 'Customer Reply'}
                                                        </span>
                                                    </p>
                                                    <span className="text-[10px] font-bold text-muted-foreground uppercase">
                                                        {reply.createdAt ? format(reply.createdAt.toDate(), 'MMM d, p') : 'Pending'}
                                                    </span>
                                                </div>
                                                <div className={cn(
                                                    "p-4 rounded-2xl border shadow-sm inline-block max-w-[90%] text-left",
                                                    isAdmin ? "bg-primary text-white border-primary/20" : "bg-white border-border/50"
                                                )}>
                                                    <p className="text-sm font-medium leading-relaxed">{reply.message}</p>
                                                </div>
                                            </div>
                                        </div>
                                    )
                                })
                            )}
                            <div ref={repliesEndRef} />
                        </div>

                        {/* Reply Box */}
                        <div className="p-6 border-t border-border/10 bg-secondary/20">
                            <div className="relative group">
                                <Textarea 
                                    className="w-full bg-background border-border/50 rounded-2xl p-4 text-sm font-medium focus:ring-primary/20 min-h-[120px] resize-none pr-12 shadow-inner"
                                    placeholder="Type your official administrative response here..."
                                    value={replyText}
                                    onChange={(e) => setReplyText(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter' && !e.shiftKey) {
                                            e.preventDefault();
                                            handleSendReply();
                                        }
                                    }}
                                />
                                <div className="absolute bottom-4 right-4 text-[10px] font-bold text-muted-foreground uppercase opacity-40 group-focus-within:opacity-100 transition-opacity">
                                    Press Enter to send
                                </div>
                            </div>
                        </div>
                    </Card>
                </div>

                {/* Sidebar Context */}
                <div className="lg:col-span-4 space-y-6">
                    <Card className="border-none shadow-sm bg-card overflow-hidden">
                        <CardHeader className="bg-secondary/30 border-b border-border/10 pb-4">
                            <CardTitle className="text-sm font-black uppercase tracking-widest text-foreground">Customer Insight</CardTitle>
                        </CardHeader>
                        <CardContent className="pt-6 space-y-6">
                            <div className="flex items-center gap-4">
                                <div className="relative">
                                    <Avatar className="size-16 border-2 border-primary/20 p-0.5">
                                        <AvatarImage src={customer?.avatar} />
                                        <AvatarFallback>{customer?.firstName[0]}</AvatarFallback>
                                    </Avatar>
                                    <div className={cn("absolute -bottom-1 -right-1 size-5 rounded-full border-2 border-background flex items-center justify-center", customer?.fcmToken ? "bg-green-500" : "bg-slate-400")}>
                                        <ShieldCheck size={12} className="text-white"/>
                                    </div>
                                </div>
                                <div className="min-w-0">
                                    <h3 className="text-lg font-black text-foreground truncate">{customer?.firstName} {customer?.lastName}</h3>
                                    <div className="flex items-center gap-1 text-[10px] font-black text-primary uppercase tracking-widest mt-1">
                                        {customer?.fcmToken ? 'Push Enabled' : 'Offline Mode'}
                                    </div>
                                </div>
                            </div>
                            
                            <div className="space-y-4">
                                <div className="flex items-center gap-3 text-sm font-medium text-muted-foreground">
                                    <Mail className="size-4 shrink-0" />
                                    <span className="truncate">{customer?.email}</span>
                                </div>
                                <div className="flex items-center gap-3 text-sm font-medium text-muted-foreground">
                                    <Phone className="size-4 shrink-0" />
                                    <span>+237 6XX XXX XXX</span>
                                </div>
                                <div className="flex items-center gap-3 text-sm font-medium text-muted-foreground">
                                    <Calendar className="size-4 shrink-0" />
                                    <span>Joined 2023</span>
                                </div>
                            </div>

                            <div className="pt-6 border-t border-border/50">
                                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground mb-4">Ticket Metadata</p>
                                <div className="space-y-3">
                                    <div className="flex justify-between items-center">
                                        <span className="text-xs font-bold text-muted-foreground uppercase">Priority</span>
                                        <Badge variant={ticket.priority === 'urgent' ? 'destructive' : 'default'} className="uppercase text-[9px] font-black h-5 px-2">{ticket.priority}</Badge>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-xs font-bold text-muted-foreground uppercase">State</span>
                                        <span className={cn("text-xs font-black uppercase tracking-widest", ticket.status === 'resolved' ? "text-green-500" : "text-primary")}>{ticket.status.replace('_', ' ')}</span>
                                    </div>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="border-none shadow-sm bg-primary text-white overflow-hidden">
                        <CardContent className="p-6">
                            <div className="size-10 rounded-lg bg-white/20 flex items-center justify-center mb-4">
                                <CheckCircle size={20} />
                            </div>
                            <h4 className="font-black text-sm uppercase tracking-wider">Operational Protocol</h4>
                            <p className="text-xs font-medium text-white/80 mt-2 leading-relaxed">
                                Replies are dispatched via encrypted FCM tunnels. All administrative communication is logged for ecosystem transparency.
                            </p>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    );
}

function Label({ children, className }: { children: React.ReactNode, className?: string }) {
    return <p className={cn("text-xs font-bold uppercase tracking-widest text-muted-foreground", className)}>{children}</p>;
}
