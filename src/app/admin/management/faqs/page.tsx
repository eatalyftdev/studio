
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
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { FileQuestion, Plus, Pencil, Trash } from 'lucide-react';
import { DataTable } from '../users/data-table';
import { ColumnDef } from '@tanstack/react-table';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

type FAQ = {
  id: string;
  question: string;
  answer: string;
  category: string;
  order: number;
};

export default function AdminFAQManager() {
    const firestore = useFirestore();
    const { toast } = useToast();
    const [isAddOpen, setIsAddOpen] = useState(false);
    const [editingFaq, setEditingFaq] = useState<FAQ | null>(null);

    const faqQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'faqs'), orderBy('order', 'asc'));
    }, [firestore]);

    const { data: faqs, isLoading } = useCollection<FAQ>(faqQuery);

    const handleSaveFaq = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!firestore) return;
        
        const formData = new FormData(e.currentTarget);
        const data = {
            question: formData.get('question') as string,
            answer: formData.get('answer') as string,
            category: formData.get('category') as string,
            order: Number(formData.get('order')),
            updatedAt: serverTimestamp(),
        };

        if (editingFaq) {
            const faqRef = doc(firestore, 'faqs', editingFaq.id);
            setDocumentNonBlocking(faqRef, data, { merge: true });
            toast({ title: 'FAQ Updated' });
        } else {
            const faqCol = collection(firestore, 'faqs');
            addDocumentNonBlocking(faqCol, data).then(docRef => {
                if (docRef) setDocumentNonBlocking(docRef, { id: docRef.id }, { merge: true });
            });
            toast({ title: 'FAQ Added' });
        }
        setIsAddOpen(false);
        setEditingFaq(null);
    };

    const handleDelete = (id: string) => {
        if (!firestore) return;
        const faqRef = doc(firestore, 'faqs', id);
        deleteDocumentNonBlocking(faqRef);
        toast({ title: 'FAQ Removed', description: 'Item deleted from the registry.' });
    };

    const columns: ColumnDef<FAQ>[] = [
        { accessorKey: 'order', header: '#' },
        { 
            accessorKey: 'category', 
            header: 'Category', 
            cell: ({ row }) => <Badge variant="outline" className="uppercase text-[9px] font-black px-2 h-5 bg-secondary/50">{row.original.category}</Badge> 
        },
        { 
            accessorKey: 'question', 
            header: 'Question', 
            cell: ({ row }) => <span className="font-bold text-sm text-foreground">{row.original.question}</span> 
        },
        {
            id: 'actions',
            cell: ({ row }) => (
                <div className="flex justify-end gap-2">
                    <Button variant="ghost" size="icon" className="h-8 w-8 hover:bg-primary/10 hover:text-primary" onClick={() => { setEditingFaq(row.original); setIsAddOpen(true); }}>
                        <Pencil size={14} />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:bg-destructive/10" onClick={() => handleDelete(row.original.id)}>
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
                    <h2 className="text-3xl font-black uppercase tracking-tight">Help Architecture</h2>
                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-[0.2em] mt-1">Manage ecosystem FAQs and self-service content</p>
                </div>
                <Button onClick={() => { setEditingFaq(null); setIsAddOpen(true); }} className="h-11 px-6 font-black uppercase tracking-widest text-xs shadow-lg shadow-primary/20">
                    <Plus className="mr-2" size={16} /> New Help Entry
                </Button>
            </div>

            <Card className="border-none shadow-sm overflow-hidden bg-card">
                <CardContent className="pt-6">
                    <DataTable columns={columns} data={faqs?.filter(f => f.id !== '_init') || []} filterColumn="question" />
                </CardContent>
            </Card>

            <Dialog open={isAddOpen} onOpenChange={(open) => { setIsAddOpen(open); if(!open) setEditingFaq(null); }}>
                <DialogContent className="max-w-md rounded-2xl">
                    <DialogHeader>
                        <DialogTitle className="font-black uppercase tracking-tighter text-xl text-primary">{editingFaq ? 'Refine Help Entry' : 'Create Help Entry'}</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={handleSaveFaq} className="space-y-5 pt-4">
                        <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Question / Title</Label>
                            <Input name="question" defaultValue={editingFaq?.question} required className="h-12 bg-secondary/50 border-none rounded-xl font-bold" />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Category</Label>
                                <Select name="category" defaultValue={editingFaq?.category || 'general'}>
                                    <SelectTrigger className="h-12 bg-secondary/50 border-none rounded-xl font-bold">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="general">General</SelectItem>
                                        <SelectItem value="payments">Payments</SelectItem>
                                        <SelectItem value="rides">Rides</SelectItem>
                                        <SelectItem value="vendors">Vendors</SelectItem>
                                        <SelectItem value="account">Account</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Display Rank</Label>
                                <Input name="order" type="number" defaultValue={editingFaq?.order || 0} className="h-12 bg-secondary/50 border-none rounded-xl font-bold" />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Knowledge Base Content</Label>
                            <Textarea name="answer" defaultValue={editingFaq?.answer} rows={6} required className="bg-secondary/50 border-none rounded-xl font-medium resize-none leading-relaxed" placeholder="Enter the official platform answer..." />
                        </div>
                        <DialogFooter className="pt-2">
                            <Button type="submit" className="w-full h-12 font-black uppercase tracking-widest text-xs shadow-lg shadow-primary/20">
                                {editingFaq ? 'Synchronize Publication' : 'Publish to Ecosystem'}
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
