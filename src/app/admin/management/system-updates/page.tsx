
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
import { Sparkles, Plus, Trash } from 'lucide-react';
import { DataTable } from '../users/data-table';
import { ColumnDef } from '@tanstack/react-table';
import { Badge } from '@/components/ui/badge';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';

type SystemUpdate = {
  id: string;
  version: string;
  title: string;
  description: string;
  type: 'feature' | 'fix' | 'improvement' | 'security';
  createdAt: any;
};

export default function AdminSystemUpdates() {
    const firestore = useFirestore();
    const { toast } = useToast();
    const [isAddOpen, setIsAddOpen] = useState(false);

    const updatesQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'system_updates'), orderBy('createdAt', 'desc'));
    }, [firestore]);

    const { data: updates, isLoading } = useCollection<SystemUpdate>(updatesQuery);

    const handleSaveUpdate = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!firestore) return;
        
        const formData = new FormData(e.currentTarget);
        const data = {
            version: formData.get('version') as string,
            title: formData.get('title') as string,
            description: formData.get('description') as string,
            type: formData.get('type') as string,
            createdAt: serverTimestamp(),
        };

        const updateCol = collection(firestore, 'system_updates');
        addDocumentNonBlocking(updateCol, data).then(docRef => {
            if (docRef) setDocumentNonBlocking(docRef, { id: docRef.id }, { merge: true });
        });
        
        toast({ title: 'Update Published' });
        setIsAddOpen(false);
    };

    const columns: ColumnDef<SystemUpdate>[] = [
        { accessorKey: 'version', header: 'v-Core' },
        { 
            accessorKey: 'type', 
            header: 'Category',
            cell: ({ row }) => (
                <Badge variant={row.original.type === 'security' ? 'destructive' : 'default'} className="uppercase text-[9px] font-black">
                    {row.original.type}
                </Badge>
            )
        },
        { accessorKey: 'title', header: 'Headline' },
        { 
            accessorKey: 'createdAt', 
            header: 'Date',
            cell: ({ row }) => {
                const date = row.original.createdAt?.toDate?.() || new Date();
                return format(date, 'MMM d, p');
            }
        },
        {
            id: 'actions',
            cell: ({ row }) => (
                <Button variant="ghost" size="icon" className="text-destructive">
                    <Trash size={14} />
                </Button>
            )
        }
    ];

    if (isLoading) return <LoadingSpinner />;

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-3xl font-black uppercase tracking-tight">System Changelog</h2>
                    <p className="text-sm text-muted-foreground uppercase tracking-widest mt-1">Manage platform version updates</p>
                </div>
                <Button onClick={() => setIsAddOpen(true)}>
                    <Plus className="mr-2" size={16} /> New Log
                </Button>
            </div>

            <Card>
                <CardContent className="pt-6">
                    <DataTable columns={columns} data={updates?.filter(u => u.id !== '_init') || []} filterColumn="title" />
                </CardContent>
            </Card>

            <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Log System Change</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={handleSaveUpdate} className="space-y-4 pt-4">
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label>Build Version</Label>
                                <Input name="version" placeholder="e.g. 2.0.4" required />
                            </div>
                            <div className="space-y-2">
                                <Label>Update Type</Label>
                                <Select name="type" defaultValue="improvement">
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="feature">Feature</SelectItem>
                                        <SelectItem value="fix">Bug Fix</SelectItem>
                                        <SelectItem value="improvement">Improvement</SelectItem>
                                        <SelectItem value="security">Security</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                        <div className="space-y-2">
                            <Label>Headline</Label>
                            <Input name="title" required />
                        </div>
                        <div className="space-y-2">
                            <Label>Technical Description</Label>
                            <Textarea name="description" rows={4} required />
                        </div>
                        <DialogFooter>
                            <Button type="submit" className="w-full">Release Update</Button>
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
