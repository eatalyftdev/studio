
'use client';

import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { useFirestore, useCollection, useMemoFirebase, useUser } from '@/firebase';
import { collection, query, orderBy, doc, serverTimestamp } from 'firebase/firestore';
import { setDocumentNonBlocking, addDocumentNonBlocking, deleteDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { FileText, Plus, Pencil, Trash, Image as ImageIcon, Camera, Loader2 } from 'lucide-react';
import { DataTable } from '../users/data-table';
import { ColumnDef } from '@tanstack/react-table';
import { Badge } from '@/components/ui/badge';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { useS3Upload } from '@/hooks/use-s3-upload';
import { Label } from '@/components/ui/label';
import Image from 'next/image';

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
    const { user } = useUser();
    const { toast } = useToast();
    const { uploadFile, isUploading } = useS3Upload();
    
    const [isAddOpen, setIsAddOpen] = useState(false);
    const [editingPost, setEditingPost] = useState<BlogPost | null>(null);
    const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

    const blogQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'blog_posts'), orderBy('publishedAt', 'desc'));
    }, [firestore]);

    const { data: posts, isLoading } = useCollection<BlogPost>(blogQuery);

    const handleImageSync = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !user) return;

        const result = await uploadFile(file, 'blog');
        if (result) {
            setPreviewImageUrl(result.publicUrl);
            toast({ title: "Editorial Media Synced" });
        }
    };

    const handleSavePost = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!firestore) return;
        
        const formData = new FormData(e.currentTarget);
        const data = {
            title: formData.get('title') as string,
            excerpt: formData.get('excerpt') as string,
            content: formData.get('content') as string,
            author: formData.get('author') as string,
            imageUrl: previewImageUrl || editingPost?.imageUrl || '',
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
        setEditingPost(null);
        setPreviewImageUrl(null);
    };

    const handleDelete = (id: string) => {
        if (!firestore) return;
        const postRef = doc(firestore, 'blog_posts', id);
        deleteDocumentNonBlocking(postRef);
        toast({ title: 'Article Deleted' });
    }

    const columns: ColumnDef<BlogPost>[] = [
        { 
            accessorKey: 'title', 
            header: 'Article Headline',
            cell: ({ row }) => (
                <div className="flex flex-col">
                    <span className="font-bold text-foreground">{row.original.title}</span>
                    <span className="text-[10px] text-muted-foreground truncate max-w-[250px]">{row.original.excerpt}</span>
                </div>
            )
        },
        { accessorKey: 'author', header: 'Author', cell: ({ row }) => <Badge variant="outline" className="font-bold text-[10px] uppercase">{row.original.author}</Badge> },
        { 
            accessorKey: 'publishedAt', 
            header: 'Release Date', 
            cell: ({ row }) => {
                const date = row.original.publishedAt?.toDate?.() || new Date();
                return <span className="text-[10px] font-bold text-muted-foreground uppercase">{format(date, 'MMM d, yyyy')}</span>;
            }
        },
        {
            id: 'actions',
            cell: ({ row }) => (
                <div className="flex justify-end gap-2">
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => { setEditingPost(row.original); setIsAddOpen(true); }}>
                        <Pencil size={14} />
                    </Button>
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
                    <h2 className="text-3xl font-black uppercase tracking-tight">Editorial Hub</h2>
                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-[0.2em] mt-1">Manage platform news and community articles</p>
                </div>
                <Button onClick={() => { setEditingPost(null); setPreviewImageUrl(null); setIsAddOpen(true); }} className="h-11 px-6 font-black uppercase tracking-widest text-xs shadow-lg shadow-primary/20">
                    <Plus className="mr-2" size={16} /> Draft New Post
                </Button>
            </div>

            <Card className="border-none shadow-sm overflow-hidden bg-card">
                <CardContent className="pt-6">
                    <DataTable columns={columns} data={posts?.filter(p => p.id !== '_init') || []} filterColumn="title" />
                </CardContent>
            </Card>

            <Dialog open={isAddOpen} onOpenChange={(open) => { setIsAddOpen(open); if(!open) { setEditingPost(null); setPreviewImageUrl(null); } }}>
                <DialogContent className="max-w-2xl rounded-[2.5rem] p-8 border-none shadow-2xl overflow-y-auto max-h-[90vh]">
                    <DialogHeader>
                        <DialogTitle className="font-black uppercase tracking-tighter text-xl">{editingPost ? 'Refine Article' : 'Broadcast New Article'}</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={handleSavePost} className="space-y-5 pt-4">
                        
                        <div className="flex flex-col items-center py-8 bg-secondary/30 rounded-[2.5rem] border border-border/50 shadow-inner relative group">
                            <div className="w-full aspect-video rounded-[2rem] overflow-hidden relative border-2 border-primary/20 shadow-2xl bg-background">
                                <Image src={previewImageUrl || editingPost?.imageUrl || 'https://placehold.co/800x450/f20d0d/white.png?text=HERO'} alt="" fill className="object-cover" />
                                {isUploading && <div className="absolute inset-0 bg-black/40 flex items-center justify-center"><Loader2 className="animate-spin text-white" /></div>}
                            </div>
                            <input type="file" id="blog-photo" className="sr-only" onChange={handleImageSync} accept="image/*" disabled={isUploading} />
                            <Label htmlFor="blog-photo" className="mt-6 px-6 h-12 rounded-xl bg-primary text-white font-black uppercase text-[10px] tracking-widest cursor-pointer hover:bg-red-600 transition-all shadow-xl active:scale-95 flex items-center gap-2">
                                <Camera size={16} /> {isUploading ? 'SYNCING...' : 'SYNC HERO MEDIA'}
                            </Label>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Headline</Label>
                                <Input name="title" defaultValue={editingPost?.title} required className="h-12 bg-secondary/50 border-none rounded-xl font-bold" />
                            </div>
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Author Alias</Label>
                                <Input name="author" defaultValue={editingPost?.author || 'Eatalyft Team'} required className="h-12 bg-secondary/50 border-none rounded-xl font-bold" />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Brief Excerpt</Label>
                            <Input name="excerpt" defaultValue={editingPost?.excerpt} maxLength={150} placeholder="A short hook for the feed..." className="h-12 bg-secondary/50 border-none rounded-xl font-medium" />
                        </div>
                        <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Full Editorial Content</Label>
                            <Textarea name="content" defaultValue={editingPost?.content} rows={8} required className="bg-secondary/50 border-none rounded-xl font-medium resize-none leading-relaxed" placeholder="Write your story here..." />
                        </div>
                        <DialogFooter className="pt-2">
                            <Button type="submit" className="w-full h-14 font-black uppercase tracking-widest text-sm shadow-xl shadow-primary/20">
                                {editingPost ? 'Synchronize Publication' : 'Broadcast Article'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}
