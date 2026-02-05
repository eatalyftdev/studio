
'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore } from '@/firebase';
import { collection, doc, serverTimestamp } from 'firebase/firestore';
import { addDocumentNonBlocking, setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArrowLeft, Send, Sparkles, ShieldCheck } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import LoadingSpinner from '@/components/loading-spinner';

export default function NewSupportTicketPage() {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const firestore = useFirestore();
    const { toast } = useToast();
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleCreateTicket = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!user || !firestore) return;
        setIsSubmitting(true);

        const formData = new FormData(e.currentTarget);
        const data = {
            userId: user.uid, // Explicitly using auth uid for security rules
            subject: formData.get('subject') as string,
            message: formData.get('message') as string,
            category: formData.get('category') as string,
            priority: formData.get('priority') as string,
            status: 'open',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
        };

        try {
            const ticketCol = collection(firestore, 'support_tickets');
            const docRef = await addDocumentNonBlocking(ticketCol, data);
            
            if (docRef) {
                // Perform the ID sync in a non-blocking way
                setDocumentNonBlocking(docRef, { id: docRef.id }, { merge: true });
            }
            
            toast({ 
                title: "Inquiry Dispatched", 
                description: "Your ticket has been synchronized with the administration terminal." 
            });
            router.push('/profile/support');
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Dispatch Failure", description: error.message });
            setIsSubmitting(false);
        }
    };

    if (isUserLoading) return <LoadingSpinner />;

    return (
        <div className="relative flex flex-col h-full min-h-screen w-full max-w-md mx-auto overflow-hidden bg-background animate-in fade-in duration-700">
            <header className="sticky top-0 z-40 bg-background/90 backdrop-blur-md px-4 py-4 flex items-center justify-between border-b border-border/50">
                <Button variant="ghost" size="icon" className="rounded-full" onClick={() => router.back()}>
                    <ArrowLeft className="size-5" />
                </Button>
                <h1 className="text-base font-black uppercase tracking-[0.2em]">New Inquiry</h1>
                <div className="size-10" />
            </header>

            <main className="flex-1 p-6 pb-32">
                <div className="flex flex-col gap-2 mb-8">
                    <h2 className="text-3xl font-black tracking-tighter uppercase leading-none">Support <br/> <span className="text-primary">Interface</span></h2>
                    <p className="text-xs text-muted-foreground font-medium uppercase tracking-widest">Detail your requirement for rapid assistance.</p>
                </div>

                <form onSubmit={handleCreateTicket} className="space-y-6">
                    <div className="space-y-2">
                        <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Inquiry Category</Label>
                        <Select name="category" defaultValue="general" required>
                            <SelectTrigger className="h-14 bg-secondary/50 border-none rounded-2xl font-bold">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="general">General Support</SelectItem>
                                <SelectItem value="billing">Billing & Wallet</SelectItem>
                                <SelectItem value="ride">Mobility Assistance</SelectItem>
                                <SelectItem value="food">Culinary Issues</SelectItem>
                                <SelectItem value="parcel">Logistics Tracking</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="space-y-2">
                        <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Priority Level</Label>
                        <Select name="priority" defaultValue="medium" required>
                            <SelectTrigger className="h-14 bg-secondary/50 border-none rounded-2xl font-bold">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="low">Standard</SelectItem>
                                <SelectItem value="medium">Medium</SelectItem>
                                <SelectItem value="high">High Priority</SelectItem>
                                <SelectItem value="urgent">Urgent Assistance</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="space-y-2">
                        <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Subject Headline</Label>
                        <Input name="subject" required className="h-14 bg-secondary/50 border-none rounded-2xl font-bold placeholder:font-medium" placeholder="Brief summary of your issue..." />
                    </div>

                    <div className="space-y-2">
                        <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Detailed Requirement</Label>
                        <Textarea name="message" required rows={6} className="bg-secondary/50 border-none rounded-2xl font-medium p-4 resize-none leading-relaxed" placeholder="Describe the situation in detail..." />
                    </div>

                    <div className="p-4 rounded-2xl bg-primary/5 border border-primary/10 flex items-start gap-3">
                        <ShieldCheck className="size-5 text-primary shrink-0 mt-0.5" />
                        <p className="text-[10px] font-medium text-muted-foreground leading-relaxed">
                            Support tickets are synchronized with our high-priority administrative terminal. Average response time: 15-30 minutes.
                        </p>
                    </div>

                    <Button type="submit" disabled={isSubmitting} className="w-full h-16 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] shadow-xl shadow-primary/20 gap-3 group active:scale-[0.98] transition-all">
                        {isSubmitting ? 'Synchronizing...' : 'Initialize Dispatch'}
                        <Send className="size-5 group-hover:translate-x-1 group-hover:-translate-y-1 transition-transform" />
                    </Button>
                </form>
            </main>
        </div>
    );
}
