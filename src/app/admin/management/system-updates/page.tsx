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
        
        toast({ title: 'Update Published', description: 'Technical log has been synchronized.' });
        setIsAddOpen(false);
    };

    const handleDelete = (id: string) => {
        if (!firestore) return;
        const updateRef = doc(firestore, 'system_updates', id);
        deleteDocumentNonBlocking(updateRef);
        toast({ title: 'Log Removed' });
    }

    const columns: ColumnDef<SystemUpdate>[] = [
        { accessorKey: 'version', header: 'v-Core', cell: ({ row }) => <span className="font-mono font-black text-xs">v.{row.original.version}</span> },
        { 
            accessorKey: 'type', 
            header: 'Category',
            cell: ({ row }) => {
                const type = row.original.type;
                const colors = {
                    feature: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
                    fix: 'bg-green-500/10 text-green-500 border-green-500/20',
                    improvement: 'bg-purple-500/10 text-purple-500 border-purple-500/20',
                    security: 'bg-destructive/10 text-destructive border-destructive/20'
                };
                return (
                    <Badge variant="outline" className={cn("uppercase text-[9px] font-black h-5 px-2", colors[type] || 'default')}>
                        {type}
                    </Badge>
                )
            }
        },
        { accessorKey: 'title', header: 'Headline', cell: ({ row }) => <span className="font-bold text-sm">{row.original.title}</span> },
        { 
            accessorKey: 'createdAt', 
            header: 'Release Time',
            cell: ({ row }) => {
                const date = row.original.createdAt?.toDate?.() || new Date();
                return <span className="text-[10px] font-black text-muted-foreground uppercase">{format(date, 'MMM d, p')}</span>;
            }
        },
        {
            id: 'actions',
            cell: ({ row }) => (
                <div className="flex justify-end">
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => handleDelete(row.original.id)}>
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
                    <h2 className="text-3xl font-black uppercase tracking-tight text-foreground">Ecosystem Ledger</h2>
                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-[0.2em] mt-1">Broadcast system changelogs and platform evolution</p>
                </div>
                <Button onClick={() => setIsAddOpen(true)} className="h-11 px-6 font-black uppercase tracking-widest text-xs shadow-lg shadow-primary/20">
                    <Plus className="mr-2" size={16} /> Log System Update
                </Button>
            </div>

            <Card className="border-none shadow-sm overflow-hidden bg-card">
                <CardContent className="pt-6">
                    <DataTable columns={columns} data={updates?.filter(u => u.id !== '_init') || []} filterColumn="title" />
                </CardContent>
            </Card>

            <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
                <DialogContent className="max-w-md rounded-2xl">
                    <DialogHeader>
                        <DialogTitle className="font-black uppercase tracking-tighter text-xl text-primary">Log Update Vector</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={handleSaveUpdate} className="space-y-5 pt-4">
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Build Version</Label>
                                <Input name="version" placeholder="e.g. 2.0.4" required className="h-12 bg-secondary/50 border-none rounded-xl font-mono font-bold" />
                            </div>
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Update Type</Label>
                                <Select name="type" defaultValue="improvement">
                                    <SelectTrigger className="h-12 bg-secondary/50 border-none rounded-xl font-bold">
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
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Vector Headline</Label>
                            <Input name="title" required className="h-12 bg-secondary/50 border-none rounded-xl font-bold" />
                        </div>
                        <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Technical Insight</Label>
                            <Textarea name="description" rows={5} required className="bg-secondary/50 border-none rounded-xl font-medium resize-none leading-relaxed" placeholder="Detail the technical shifts..." />
                        </div>
                        <DialogFooter className="pt-2">
                            <Button type="submit" className="w-full h-12 font-black uppercase tracking-widest text-xs shadow-lg shadow-primary/20">
                                Deploy Log Entry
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
