'use client';

import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, doc, serverTimestamp } from 'firebase/firestore';
import { setDocumentNonBlocking, addDocumentNonBlocking, deleteDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { Quote, Plus, Pencil, Trash, Star, User } from 'lucide-react';
import { DataTable } from '../users/data-table';
import { ColumnDef } from '@tanstack/react-table';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

type Testimonial = {
  id: string;
  userName: string;
  userRole: string;
  content: string;
  rating: number;
  avatarUrl: string;
  isActive: boolean;
};

export default function AdminTestimonialManager() {
    const firestore = useFirestore();
    const { toast } = useToast();
    const [isAddOpen, setIsAddOpen] = useState(false);
    const [editingTestimonial, setEditingTestimonial] = useState<Testimonial | null>(null);

    const testimonialQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'testimonials'), orderBy('createdAt', 'desc'));
    }, [firestore]);

    const { data: testimonials, isLoading } = useCollection<Testimonial>(testimonialQuery);

    const handleSaveTestimonial = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!firestore) return;
        
        const formData = new FormData(e.currentTarget);
        const data = {
            userName: formData.get('userName') as string,
            userRole: formData.get('userRole') as string,
            content: formData.get('content') as string,
            rating: Number(formData.get('rating')),
            avatarUrl: (formData.get('avatarUrl') as string) || null,
            isActive: true,
            updatedAt: serverTimestamp(),
        };

        if (editingTestimonial) {
            const testimonialRef = doc(firestore, 'testimonials', editingTestimonial.id);
            setDocumentNonBlocking(testimonialRef, data, { merge: true });
            toast({ title: 'Testimonial Synchronized' });
        } else {
            const testimonialCol = collection(firestore, 'testimonials');
            addDocumentNonBlocking(testimonialCol, { ...data, createdAt: serverTimestamp() }).then(docRef => {
                if (docRef) setDocumentNonBlocking(docRef, { id: docRef.id }, { merge: true });
            });
            toast({ title: 'Testimonial Published' });
        }
        setIsAddOpen(false);
        setEditingTestimonial(null);
    };

    const toggleStatus = (testimonial: Testimonial) => {
        if (!firestore) return;
        const testimonialRef = doc(firestore, 'testimonials', testimonial.id);
        setDocumentNonBlocking(testimonialRef, { isActive: !testimonial.isActive }, { merge: true });
        toast({ title: 'Status Toggled' });
    };

    const columns: ColumnDef<Testimonial>[] = [
        { 
            accessorKey: 'userName', 
            header: 'Customer',
            cell: ({ row }) => (
                <div className="flex items-center gap-3">
                    <Avatar className="size-8 border border-border/50">
                        {row.original.avatarUrl && <AvatarImage src={row.original.avatarUrl} alt={row.original.userName} />}
                        <AvatarFallback className="text-[10px] font-black uppercase bg-secondary text-primary">
                            {(row.original.userName || 'U')[0]}
                        </AvatarFallback>
                    </Avatar>
                    <div className="flex flex-col">
                        <span className="font-bold text-sm">{row.original.userName || 'Anonymous'}</span>
                        <span className="text-[9px] text-muted-foreground uppercase tracking-widest">{row.original.userRole}</span>
                    </div>
                </div>
            )
        },
        { 
            accessorKey: 'content', 
            header: 'Verdict',
            cell: ({ row }) => <p className="text-[11px] text-muted-foreground italic line-clamp-1 max-w-[200px]">"{row.original.content}"</p>
        },
        { 
            accessorKey: 'rating', 
            header: 'Rating',
            cell: ({ row }) => (
                <div className="flex items-center gap-1">
                    <Star className="size-3 text-amber-500 fill-current" />
                    <span className="text-xs font-black">{row.original.rating}</span>
                </div>
            )
        },
        { 
            accessorKey: 'isActive', 
            header: 'Live',
            cell: ({ row }) => <Switch checked={row.original.isActive} onCheckedChange={() => toggleStatus(row.original)} />
        },
        {
            id: 'actions',
            cell: ({ row }) => (
                <div className="flex justify-end gap-2">
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => { setEditingTestimonial(row.original); setIsAddOpen(true); }}>
                        <Pencil size={14} />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => deleteDocumentNonBlocking(doc(firestore!, 'testimonials', row.original.id))}>
                        <Trash size={14} />
                    </Button>
                </div>
            )
        }
    ];

    if (isLoading) return <LoadingSpinner />;

    return (
        <div className="space-y-6 animate-in fade-in duration-700">
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-3xl font-black uppercase tracking-tight">Platform Voices</h2>
                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-[0.2em] mt-1">Manage ecosystem testimonials and success stories</p>
                </div>
                <Button onClick={() => { setEditingTestimonial(null); setIsAddOpen(true); }} className="h-11 px-6 font-black uppercase tracking-widest text-xs shadow-lg shadow-primary/20">
                    <Plus className="mr-2" size={16} /> New Testimonial
                </Button>
            </div>

            <Card className="border-none shadow-sm overflow-hidden bg-card">
                <CardContent className="pt-6">
                    <DataTable columns={columns} data={testimonials?.filter(t => t.id !== '_init') || []} filterColumn="userName" />
                </CardContent>
            </Card>

            <Dialog open={isAddOpen} onOpenChange={(open) => { setIsAddOpen(open); if(!open) setEditingTestimonial(null); }}>
                <DialogContent className="max-w-md rounded-2xl">
                    <DialogHeader>
                        <DialogTitle className="font-black uppercase tracking-tighter text-xl">Testimonial Protocol</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={handleSaveTestimonial} className="space-y-5 pt-4">
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Customer Name</Label>
                                <Input name="userName" defaultValue={editingTestimonial?.userName} required className="h-12 bg-secondary/50 border-none rounded-xl font-bold" />
                            </div>
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Role/Tagline</Label>
                                <Input name="userRole" defaultValue={editingTestimonial?.userRole} placeholder="e.g. Regular Rider" className="h-12 bg-secondary/50 border-none rounded-xl font-bold" />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Avatar URL</Label>
                            <Input name="avatarUrl" defaultValue={editingTestimonial?.avatarUrl} placeholder="https://..." className="h-12 bg-secondary/50 border-none rounded-xl font-mono text-xs" />
                        </div>
                        <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Rating (1-5)</Label>
                            <Input name="rating" type="number" min="1" max="5" defaultValue={editingTestimonial?.rating || 5} required className="h-12 bg-secondary/50 border-none rounded-xl font-bold" />
                        </div>
                        <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Experience Content</Label>
                            <Textarea name="content" defaultValue={editingTestimonial?.content} rows={4} required className="bg-secondary/50 border-none rounded-xl font-medium resize-none leading-relaxed" placeholder="Detailed user experience..." />
                        </div>
                        <DialogFooter className="pt-2">
                            <Button type="submit" className="w-full h-12 font-black uppercase tracking-widest text-xs shadow-lg shadow-primary/20">
                                {editingTestimonial ? 'Sync Experience' : 'Deploy Voice'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}
