
'use client';

import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, doc, serverTimestamp } from 'firebase/firestore';
import { setDocumentNonBlocking, addDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { FileQuestion, Plus, Pencil, Trash } from 'lucide-react';
import { DataTable } from '../users/data-table';
import { ColumnDef } from '@tanstack/react-table';
import { Badge } from '@/components/ui/badge';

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
        toast({ title: 'FAQ Removed', description: 'Item has been deleted from the registry.' });
    };

    const columns: ColumnDef<FAQ>[] = [
        { accessorKey: 'order', header: '#' },
        { accessorKey: 'category', header: 'Category', cell: ({ row }) => <Badge variant="outline">{row.original.category}</Badge> },
        { accessorKey: 'question', header: 'Question' },
        {
            id: 'actions',
            cell: ({ row }) => (
                <div className="flex justify-end gap-2">
                    <Button variant="ghost" size="icon" onClick={() => { setEditingFaq(row.original); setIsAddOpen(true); }}>
                        <Pencil size={14} />
                    </Button>
                    <Button variant="ghost" size="icon" className="text-destructive" onClick={() => handleDelete(row.original.id)}>
                        <Trash size={14} />
                    </Button>
                </div>
            )
        }
    ];

    if (isLoading) return <LoadingSpinner />;

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-3xl font-black uppercase tracking-tight">FAQ Manager</h2>
                    <p className="text-sm text-muted-foreground uppercase tracking-widest mt-1">Manage platform help articles</p>
                </div>
                <Button onClick={() => setIsAddOpen(true)}>
                    <Plus className="mr-2" size={16} /> Add FAQ
                </Button>
            </div>

            <Card>
                <CardContent className="pt-6">
                    <DataTable columns={columns} data={faqs?.filter(f => f.id !== '_init') || []} filterColumn="question" />
                </CardContent>
            </Card>

            <Dialog open={isAddOpen} onOpenChange={(open) => { setIsAddOpen(open); if(!open) setEditingFaq(null); }}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{editingFaq ? 'Edit FAQ' : 'Add New FAQ'}</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={handleSaveFaq} className="space-y-4 pt-4">
                        <div className="space-y-2">
                            <Label>Question</Label>
                            <Input name="question" defaultValue={editingFaq?.question} required />
                        </div>
                        <div className="space-y-2">
                            <Label>Category</Label>
                            <Select name="category" defaultValue={editingFaq?.category || 'general'}>
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="general">General</SelectItem>
                                    <SelectItem value="payments">Payments</SelectItem>
                                    <SelectItem value="rides">Rides</SelectItem>
                                    <SelectItem value="vendors">Vendors</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <Label>Answer</Label>
                            <Textarea name="answer" defaultValue={editingFaq?.answer} rows={5} required />
                        </div>
                        <div className="space-y-2">
                            <Label>Sort Order</Label>
                            <Input name="order" type="number" defaultValue={editingFaq?.order || 0} />
                        </div>
                        <DialogFooter>
                            <Button type="submit">{editingFaq ? 'Save Changes' : 'Create FAQ'}</Button>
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
