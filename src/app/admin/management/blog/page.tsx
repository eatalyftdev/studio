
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
import { useToast } from '@/hooks/use-toast';
import { FileText, Plus, Pencil, Trash, Image as ImageIcon } from 'lucide-react';
import { DataTable } from '../users/data-table';
import { ColumnDef } from '@tanstack/react-table';
import { Badge } from '@/components/ui/badge';
import { format } from 'date-fns';

type BlogPost = {
  id: string;
  title: string;
  excerpt: string;
  content: string;
  author: string;
  imageUrl: string;
  publishedAt: any;
};

export default function AdminBlogManager() {
    const firestore = useFirestore();
    const { toast } = useToast();
    const [isAddOpen, setIsAddOpen] = useState(false);
    const [editingPost, setEditingFaq] = useState<BlogPost | null>(null);

    const blogQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'blog_posts'), orderBy('publishedAt', 'desc'));
    }, [firestore]);

    const { data: posts, isLoading } = useCollection<BlogPost>(blogQuery);

    const handleSavePost = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!firestore) return;
        
        const formData = new FormData(e.currentTarget);
        const data = {
            title: formData.get('title') as string,
            excerpt: formData.get('excerpt') as string,
            content: formData.get('content') as string,
            author: formData.get('author') as string,
            imageUrl: formData.get('imageUrl') as string,
            publishedAt: editingPost?.publishedAt || serverTimestamp(),
            updatedAt: serverTimestamp(),
        };

        if (editingPost) {
            const postRef = doc(firestore, 'blog_posts', editingPost.id);
            setDocumentNonBlocking(postRef, data, { merge: true });
            toast({ title: 'Article Updated' });
        } else {
            const postCol = collection(firestore, 'blog_posts');
            addDocumentNonBlocking(postCol, data).then(docRef => {
                if (docRef) setDocumentNonBlocking(docRef, { id: docRef.id }, { merge: true });
            });
            toast({ title: 'Article Published' });
        }
        setIsAddOpen(false);
        setEditingFaq(null);
    };

    const columns: ColumnDef<BlogPost>[] = [
        { accessorKey: 'title', header: 'Title' },
        { accessorKey: 'author', header: 'Author' },
        { 
            accessorKey: 'publishedAt', 
            header: 'Date', 
            cell: ({ row }) => {
                const date = row.original.publishedAt?.toDate?.() || new Date();
                return format(date, 'MMM d, yyyy');
            }
        },
        {
            id: 'actions',
            cell: ({ row }) => (
                <div className="flex justify-end gap-2">
                    <Button variant="ghost" size="icon" onClick={() => { setEditingFaq(row.original); setIsAddOpen(true); }}>
                        <Pencil size={14} />
                    </Button>
                    <Button variant="ghost" size="icon" className="text-destructive">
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
                    <h2 className="text-3xl font-black uppercase tracking-tight">Editorial Hub</h2>
                    <p className="text-sm text-muted-foreground uppercase tracking-widest mt-1">Manage platform articles and news</p>
                </div>
                <Button onClick={() => setIsAddOpen(true)}>
                    <Plus className="mr-2" size={16} /> New Article
                </Button>
            </div>

            <Card>
                <CardContent className="pt-6">
                    <DataTable columns={columns} data={posts?.filter(p => p.id !== '_init') || []} filterColumn="title" />
                </CardContent>
            </Card>

            <Dialog open={isAddOpen} onOpenChange={(open) => { setIsAddOpen(open); if(!open) setEditingFaq(null); }}>
                <DialogContent className="max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>{editingPost ? 'Edit Article' : 'Publish New Article'}</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={handleSavePost} className="space-y-4 pt-4">
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label>Article Title</Label>
                                <Input name="title" defaultValue={editingPost?.title} required />
                            </div>
                            <div className="space-y-2">
                                <Label>Author</Label>
                                <Input name="author" defaultValue={editingPost?.author || 'Eatalyft Team'} required />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <Label>Hero Image URL</Label>
                            <Input name="imageUrl" defaultValue={editingPost?.imageUrl} placeholder="https://..." />
                        </div>
                        <div className="space-y-2">
                            <Label>Short Excerpt</Label>
                            <Input name="excerpt" defaultValue={editingPost?.excerpt} maxLength={150} />
                        </div>
                        <div className="space-y-2">
                            <Label>Full Content (Markdown/HTML)</Label>
                            <Textarea name="content" defaultValue={editingPost?.content} rows={10} required />
                        </div>
                        <DialogFooter>
                            <Button type="submit" className="w-full">{editingPost ? 'Update Article' : 'Publish Article'}</Button>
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
