'use client';

import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, doc, serverTimestamp } from 'firebase/firestore';
import { addDocumentNonBlocking, setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { Megaphone, Plus, Bell, Target, Link as LinkIcon, Send } from 'lucide-react';
import { DataTable } from '../users/data-table';
import { ColumnDef } from '@tanstack/react-table';
import { Badge } from '@/components/ui/badge';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';

type Broadcast = {
  id: string;
  title: string;
  body: string;
  targetAudience: 'all' | 'drivers' | 'riders' | 'agents';
  createdAt: any;
};

export default function AdminBroadcastCenter() {
    const firestore = useFirestore();
    const { toast } = useToast();
    const [isAddOpen, setIsAddOpen] = useState(false);

    const broadcastQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'broadcast_notifications'), orderBy('createdAt', 'desc'));
    }, [firestore]);

    const { data: broadcasts, isLoading } = useCollection<Broadcast>(broadcastQuery);

    const handleSendBroadcast = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!firestore) return;
        
        const formData = new FormData(e.currentTarget);
        const data = {
            title: formData.get('title') as string,
            body: formData.get('body') as string,
            targetAudience: formData.get('audience') as string,
            deepLink: formData.get('deepLink') as string || null,
            imageUrl: formData.get('imageUrl') as string || null,
            createdAt: serverTimestamp(),
            sentBy: 'System Admin',
        };

        const broadcastCol = collection(firestore, 'broadcast_notifications');
        addDocumentNonBlocking(broadcastCol, data).then(docRef => {
            if (docRef) setDocumentNonBlocking(docRef, { id: docRef.id }, { merge: true });
        });
        
        toast({ 
            title: 'Broadcast Dispatched!', 
            description: `Notification is being queued for ${data.targetAudience} users.` 
        });
        setIsAddOpen(false);
    };

    const columns: ColumnDef<Broadcast>[] = [
        { 
            accessorKey: 'title', 
            header: 'Headline',
            cell: ({ row }) => (
                <div className="flex flex-col">
                    <span className="font-bold text-sm">{row.original.title}</span>
                    <span className="text-[10px] text-muted-foreground truncate max-w-[200px]">{row.original.body}</span>
                </div>
            )
        },
        { 
            accessorKey: 'targetAudience', 
            header: 'Audience',
            cell: ({ row }) => (
                <Badge variant="outline" className="uppercase text-[9px] font-black h-5 px-2 bg-secondary/50">
                    {row.original.targetAudience}
                </Badge>
            )
        },
        { 
            accessorKey: 'createdAt', 
            header: 'Dispatch Time',
            cell: ({ row }) => {
                const date = row.original.createdAt?.toDate?.() || new Date();
                return <span className="text-[10px] font-black text-muted-foreground uppercase">{format(date, 'MMM d, p')}</span>;
            }
        },
    ];

    if (isLoading) return <LoadingSpinner />;

    return (
        <div className="space-y-6 animate-in fade-in duration-700">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-3xl font-black uppercase tracking-tight">Broadcast Center</h2>
                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-[0.2em] mt-1">Global ecosystem push notification management</p>
                </div>
                <Button onClick={() => setIsAddOpen(true)} className="h-11 px-6 font-black uppercase tracking-widest text-xs shadow-lg shadow-primary/20">
                    <Megaphone className="mr-2" size={16} /> Compose Broadcast
                </Button>
            </div>

            <Card className="border-none shadow-sm overflow-hidden bg-card">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6 flex items-center justify-between flex-row">
                    <div>
                        <CardTitle className="text-lg font-black uppercase tracking-tight">Dispatch Log</CardTitle>
                        <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Audit of platform-wide alerts</CardDescription>
                    </div>
                    <Badge className="bg-green-500 text-white font-black text-[9px] animate-pulse">FCM GATEWAY: READY</Badge>
                </CardHeader>
                <CardContent className="pt-6">
                    <DataTable columns={columns} data={broadcasts?.filter(b => b.id !== '_init') || []} filterColumn="title" />
                </CardContent>
            </Card>

            <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
                <DialogContent className="max-w-md rounded-2xl">
                    <DialogHeader>
                        <DialogTitle className="font-black uppercase tracking-tighter text-xl text-primary">Global Dispatch</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={handleSendBroadcast} className="space-y-5 pt-4">
                        <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Target Audience</Label>
                            <Select name="audience" defaultValue="all">
                                <SelectTrigger className="h-12 bg-secondary/50 border-none rounded-xl font-bold">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">Everyone (Global)</SelectItem>
                                    <SelectItem value="riders">Standard Riders</SelectItem>
                                    <SelectItem value="drivers">Lyft Pilots</SelectItem>
                                    <SelectItem value="agents">Fleet Agents</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Alert Headline</Label>
                            <Input name="title" required placeholder="Flash Sale: 50% Off!" className="h-12 bg-secondary/50 border-none rounded-xl font-bold" />
                        </div>
                        <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Message Content</Label>
                            <Textarea name="body" rows={4} required className="bg-secondary/50 border-none rounded-xl font-medium resize-none leading-relaxed" placeholder="Keep it concise and high-impact..." />
                        </div>
                        <div className="grid grid-cols-1 gap-4">
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1 flex items-center gap-1"><LinkIcon size={10}/> Deep Link (Internal Route)</Label>
                                <Input name="deepLink" placeholder="/promo or /wallet" className="h-12 bg-secondary/50 border-none rounded-xl font-mono text-xs" />
                            </div>
                        </div>
                        <DialogFooter className="pt-2">
                            <Button type="submit" className="w-full h-14 font-black uppercase tracking-widest text-sm shadow-lg shadow-primary/20">
                                Dispatch Ecosystem Alert
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}

function Label({ children, className }: { children: React.ReactNode, className?: string }) {
    return <p className={cn("text-xs font-bold uppercase tracking-widest text-muted-foreground", className)}>{children}</p>;
}
