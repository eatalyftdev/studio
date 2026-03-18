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
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { FileText, Plus, Pencil, Trash, Image as ImageIcon, Camera, Loader2, Globe, Tag, Eye, EyeOff, Search } from 'lucide-react';
import { DataTable } from '../users/data-table';
import { ColumnDef } from '@tanstack/react-table';
import { Badge } from '@/components/ui/badge';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { useS3Upload } from '@/hooks/use-s3-upload';
import { Label } from '@/components/ui/label';
import Image from 'next/image';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

type BlogPost = {
  id: string;
  title: string;
  excerpt: string;
  content: string;
  author: string;
  imageUrl: string;
  category?: string;
  slug?: string;
  tags?: string;
  metaDescription?: string;
  status?: 'published' | 'draft';
  publishedAt: any;
};

const CATEGORIES = ['News', 'Rides', 'Food', 'Delivery', 'Earning', 'Tips', 'Announcement', 'Guide'];

function slugify(text: string) {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export default function AdminBlogManager() {
  const firestore = useFirestore();
  const { user } = useUser();
  const { toast } = useToast();
  const { uploadFile, isUploading } = useS3Upload();

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<BlogPost | null>(null);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [titleValue, setTitleValue] = useState('');
  const [slugValue, setSlugValue] = useState('');
  const [category, setCategory] = useState('News');
  const [status, setStatus] = useState<'published' | 'draft'>('published');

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
      toast({ title: 'Editorial Media Synced' });
    }
  };

  const handleTitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setTitleValue(val);
    if (!editingPost) setSlugValue(slugify(val));
  };

  const handleOpenCreate = () => {
    setEditingPost(null);
    setPreviewImageUrl(null);
    setTitleValue('');
    setSlugValue('');
    setCategory('News');
    setStatus('published');
    setIsAddOpen(true);
  };

  const handleOpenEdit = (post: BlogPost) => {
    setEditingPost(post);
    setPreviewImageUrl(null);
    setTitleValue(post.title);
    setSlugValue(post.slug || slugify(post.title));
    setCategory(post.category || 'News');
    setStatus(post.status || 'published');
    setIsAddOpen(true);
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
      category,
      slug: slugValue || slugify(formData.get('title') as string),
      tags: (formData.get('tags') as string || '').split(',').map(t => t.trim()).filter(Boolean),
      metaDescription: formData.get('metaDescription') as string,
      status,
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
      toast({ title: status === 'published' ? 'Article Published' : 'Saved as Draft' });
    }
    setIsAddOpen(false);
    setEditingPost(null);
    setPreviewImageUrl(null);
  };

  const handleDelete = (id: string) => {
    if (!firestore) return;
    deleteDocumentNonBlocking(doc(firestore, 'blog_posts', id));
    toast({ title: 'Article Deleted' });
  };

  const filteredPosts = posts?.filter(p => p.id !== '_init') || [];
  const publishedCount = filteredPosts.filter(p => p.status !== 'draft').length;
  const draftCount = filteredPosts.filter(p => p.status === 'draft').length;

  const columns: ColumnDef<BlogPost>[] = [
    {
      accessorKey: 'title',
      header: 'Article Headline',
      cell: ({ row }) => (
        <div className="flex flex-col max-w-[240px]">
          <span className="font-bold text-foreground truncate">{row.original.title}</span>
          <span className="text-[10px] text-muted-foreground truncate opacity-60">{row.original.excerpt}</span>
          {row.original.slug && (
            <span className="text-[9px] font-mono text-muted-foreground opacity-40 truncate">/blog/{row.original.slug}</span>
          )}
        </div>
      ),
    },
    {
      accessorKey: 'category',
      header: 'Category',
      cell: ({ row }) => (
        <Badge variant="secondary" className="text-[9px] font-black uppercase tracking-widest">
          {row.original.category || 'Uncategorized'}
        </Badge>
      ),
    },
    {
      accessorKey: 'author',
      header: 'Author',
      cell: ({ row }) => (
        <Badge variant="outline" className="font-bold text-[10px] uppercase">{row.original.author}</Badge>
      ),
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => {
        const isDraft = row.original.status === 'draft';
        return (
          <Badge variant="outline" className={cn(
            'h-5 text-[9px] font-black uppercase tracking-widest px-2 gap-1',
            isDraft ? 'bg-yellow-500/10 text-yellow-600 border-yellow-500/20' : 'bg-green-500/10 text-green-600 border-green-500/20'
          )}>
            {isDraft ? <EyeOff size={8} /> : <Eye size={8} />}
            {isDraft ? 'Draft' : 'Live'}
          </Badge>
        );
      },
    },
    {
      accessorKey: 'publishedAt',
      header: 'Date',
      cell: ({ row }) => {
        const date = row.original.publishedAt?.toDate?.() || new Date();
        return <span className="text-[10px] font-bold text-muted-foreground uppercase">{format(date, 'MMM d, yyyy')}</span>;
      },
    },
    {
      id: 'actions',
      cell: ({ row }) => (
        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="icon" className="h-8 w-8" title="View live" asChild>
            <a href={`/blog/${row.original.slug || row.original.id}`} target="_blank" rel="noopener noreferrer">
              <Globe size={13} />
            </a>
          </Button>
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleOpenEdit(row.original)}>
            <Pencil size={13} />
          </Button>
          <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => handleDelete(row.original.id)}>
            <Trash size={13} />
          </Button>
        </div>
      ),
    },
  ];

  if (isLoading) return <LoadingSpinner />;

  return (
    <div className="space-y-6 animate-in fade-in duration-700">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-black uppercase tracking-tight">Editorial Hub</h2>
          <p className="text-xs font-bold text-muted-foreground uppercase tracking-[0.2em] mt-1">
            Manage platform news and community articles
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" className="h-11 px-5 font-black uppercase tracking-widest text-xs rounded-xl" asChild>
            <a href="/blog" target="_blank" rel="noopener noreferrer">
              <Globe size={14} className="mr-2" /> View Blog
            </a>
          </Button>
          <Button onClick={handleOpenCreate} className="h-11 px-6 font-black uppercase tracking-widest text-xs shadow-lg shadow-primary/20">
            <Plus className="mr-2" size={16} /> Draft New Post
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'Total Posts', value: filteredPosts.length },
          { label: 'Published', value: publishedCount },
          { label: 'Drafts', value: draftCount },
        ].map(s => (
          <Card key={s.label} className="border-none shadow-sm bg-card rounded-2xl">
            <CardContent className="p-5 text-center">
              <p className="text-2xl font-black">{s.value}</p>
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground opacity-60 mt-1">{s.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="border-none shadow-sm overflow-hidden bg-card">
        <CardContent className="pt-6">
          <DataTable columns={columns} data={filteredPosts} filterColumn="title" />
        </CardContent>
      </Card>

      <Dialog open={isAddOpen} onOpenChange={open => { setIsAddOpen(open); if (!open) { setEditingPost(null); setPreviewImageUrl(null); } }}>
        <DialogContent className="max-w-3xl rounded-[2.5rem] p-0 border-none shadow-2xl overflow-y-auto max-h-[90vh]">
          <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10">
            <DialogTitle className="font-black uppercase tracking-tighter text-xl">
              {editingPost ? 'Refine Article' : 'Broadcast New Article'}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSavePost} className="p-8 space-y-6">
            <div className="flex flex-col items-center py-6 bg-secondary/30 rounded-[2rem] border border-border/50 relative">
              <div className="w-full aspect-video rounded-[1.5rem] overflow-hidden relative border-2 border-primary/20 shadow-2xl bg-background">
                <Image
                  src={previewImageUrl || editingPost?.imageUrl || 'https://placehold.co/800x450/f20d0d/white.png?text=HERO+IMAGE'}
                  alt=""
                  fill
                  className="object-cover"
                />
                {isUploading && (
                  <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                    <Loader2 className="animate-spin text-white" />
                  </div>
                )}
              </div>
              <input type="file" id="blog-photo" className="sr-only" onChange={handleImageSync} accept="image/*" disabled={isUploading} />
              <Label htmlFor="blog-photo" className="mt-5 px-6 h-11 rounded-xl bg-primary text-white font-black uppercase text-[10px] tracking-widest cursor-pointer hover:bg-red-600 transition-all shadow-xl active:scale-95 flex items-center gap-2">
                <Camera size={14} /> {isUploading ? 'SYNCING...' : 'SYNC HERO MEDIA'}
              </Label>
            </div>

            <Tabs defaultValue="content">
              <TabsList className="bg-secondary/30 h-11 p-1 rounded-xl border border-border/50 inline-flex gap-1 mb-4">
                <TabsTrigger value="content" className="rounded-lg font-black text-[10px] uppercase tracking-widest px-5 data-[state=active]:bg-card data-[state=active]:shadow h-full">Content</TabsTrigger>
                <TabsTrigger value="seo" className="rounded-lg font-black text-[10px] uppercase tracking-widest px-5 data-[state=active]:bg-card data-[state=active]:shadow h-full">
                  <Search size={11} className="mr-1.5" /> SEO & Meta
                </TabsTrigger>
              </TabsList>

              <TabsContent value="content" className="m-0 space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Headline</Label>
                    <Input
                      name="title"
                      value={titleValue}
                      onChange={handleTitleChange}
                      required
                      className="h-12 bg-secondary/50 border-none rounded-xl font-bold"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Author</Label>
                    <Input
                      name="author"
                      defaultValue={editingPost?.author || 'EataLyft Team'}
                      required
                      className="h-12 bg-secondary/50 border-none rounded-xl font-bold"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Category</Label>
                    <Select value={category} onValueChange={setCategory}>
                      <SelectTrigger className="h-12 bg-secondary/50 border-none rounded-xl font-bold">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-2xl border-none shadow-xl">
                        {CATEGORIES.map(c => (
                          <SelectItem key={c} value={c} className="font-bold rounded-xl">{c}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Publish Status</Label>
                    <Select value={status} onValueChange={v => setStatus(v as any)}>
                      <SelectTrigger className="h-12 bg-secondary/50 border-none rounded-xl font-bold">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-2xl border-none shadow-xl">
                        <SelectItem value="published" className="font-bold rounded-xl">✅ Published (Live)</SelectItem>
                        <SelectItem value="draft" className="font-bold rounded-xl">📝 Draft (Hidden)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Brief Excerpt</Label>
                  <Input
                    name="excerpt"
                    defaultValue={editingPost?.excerpt}
                    maxLength={180}
                    placeholder="A short hook for the feed... (used for SEO description)"
                    className="h-12 bg-secondary/50 border-none rounded-xl font-medium"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Full Editorial Content</Label>
                  <Textarea
                    name="content"
                    defaultValue={editingPost?.content}
                    rows={9}
                    required
                    className="bg-secondary/50 border-none rounded-xl font-medium resize-none leading-relaxed"
                    placeholder="Write your story here... (use new lines for paragraphs)"
                  />
                </div>
              </TabsContent>

              <TabsContent value="seo" className="m-0 space-y-5">
                <div className="p-5 rounded-2xl bg-primary/5 border border-primary/10">
                  <p className="text-[10px] font-black uppercase tracking-widest text-primary mb-1 flex items-center gap-1.5">
                    <Search size={11} /> SEO Optimization
                  </p>
                  <p className="text-xs text-muted-foreground font-medium leading-relaxed">
                    Fill these fields to help your article rank on Google for keywords like "ride booking in Bamenda", "food delivery Cameroon", "taxi app Cameroon".
                  </p>
                </div>
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">URL Slug</Label>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-black text-muted-foreground opacity-50 whitespace-nowrap">/blog/</span>
                    <Input
                      value={slugValue}
                      onChange={e => setSlugValue(slugify(e.target.value))}
                      placeholder="ride-booking-bamenda-cameroon"
                      className="h-12 bg-secondary/50 border-none rounded-xl font-mono text-sm"
                    />
                  </div>
                  <p className="text-[9px] text-muted-foreground font-medium ml-1 opacity-60">Auto-generated from title. Keep it short, keyword-rich, and lowercase.</p>
                </div>
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">
                    Meta Description <span className="opacity-50">(150–160 chars ideal)</span>
                  </Label>
                  <Textarea
                    name="metaDescription"
                    defaultValue={editingPost?.metaDescription}
                    rows={3}
                    maxLength={160}
                    placeholder="Book rides instantly, order food, and earn with EataLyft in Cameroon. The #1 mobility app in Bamenda."
                    className="bg-secondary/50 border-none rounded-xl font-medium resize-none"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">
                    Target Keywords <span className="opacity-50">(comma-separated)</span>
                  </Label>
                  <Input
                    name="tags"
                    defaultValue={Array.isArray(editingPost?.tags) ? editingPost.tags.join(', ') : editingPost?.tags || ''}
                    placeholder="ride booking Bamenda, taxi app Cameroon, food delivery Cameroon"
                    className="h-12 bg-secondary/50 border-none rounded-xl font-medium"
                  />
                  <p className="text-[9px] text-muted-foreground font-medium ml-1 opacity-60">
                    Focus: ride booking in Bamenda · delivery services Cameroon · earn money driving Cameroon · food delivery Bamenda
                  </p>
                </div>

                <div className="space-y-3 p-5 rounded-2xl bg-secondary/30 border border-border/50">
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">SEO Preview (Google)</p>
                  <div className="space-y-1">
                    <p className="text-blue-600 font-medium text-sm truncate">
                      {titleValue || editingPost?.title || 'Your Article Title'} — EataLyft Blog
                    </p>
                    <p className="text-green-700 text-[10px] font-mono">
                      eatalyft.cm/blog/{slugValue || 'article-slug'}
                    </p>
                    <p className="text-muted-foreground text-xs leading-relaxed">
                      {editingPost?.metaDescription || editingPost?.excerpt || 'Your meta description will appear here. Keep it under 160 characters.'}
                    </p>
                  </div>
                </div>
              </TabsContent>
            </Tabs>

            <DialogFooter className="pt-2">
              <Button type="submit" className="w-full h-14 font-black uppercase tracking-widest text-sm shadow-xl shadow-primary/20">
                {editingPost ? 'Synchronize Publication' : status === 'published' ? 'Publish Article' : 'Save Draft'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
