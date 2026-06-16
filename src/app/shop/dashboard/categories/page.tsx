'use client';

import React, { useState } from 'react';
import { FolderOpen, Plus, Trash, Loader2 } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { useFireCollection } from '@/hooks/use-fire-collection';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';

type Category = { id: string; name: string; description?: string; productCount?: number };

export default function ShopCategoriesPage() {
  const { toast } = useToast();
  const { data: categories, isLoading, mutate } = useFireCollection<Category>('/api/shop/categories', { dataKey: 'categories' });
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({ name: '', description: '' });

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name) { toast({ title: 'Name is required', variant: 'destructive' }); return; }
    setSubmitting(true);
    try {
      const res = await fetch('/api/shop/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      if (!res.ok) throw new Error('Failed');
      toast({ title: 'Category added' });
      setIsAddOpen(false);
      setForm({ name: '', description: '' });
      mutate();
    } catch (e: any) {
      toast({ title: 'Error', description: e.message, variant: 'destructive' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      await fetch(`/api/shop/categories?id=${deleteId}`, { method: 'DELETE' });
      toast({ title: 'Category deleted' });
      setDeleteId(null);
      mutate();
    } catch (e: any) {
      toast({ title: 'Error', description: e.message, variant: 'destructive' });
    }
  };

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1">Organisation</p>
          <h1 className="text-2xl font-black tracking-tight">Categories</h1>
        </div>
        <Button onClick={() => setIsAddOpen(true)} className="bg-primary hover:bg-red-600 text-white font-black rounded-2xl h-11 px-5 shadow-lg shadow-primary/20">
          <Plus size={16} className="mr-1.5" /> Add Category
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16 rounded-2xl" />)}</div>
      ) : (categories || []).length === 0 ? (
        <Card className="border-none shadow-sm rounded-3xl">
          <CardContent className="py-16 text-center">
            <FolderOpen size={40} className="text-muted-foreground mx-auto mb-3" />
            <p className="font-black text-lg">No categories yet</p>
            <p className="text-sm text-muted-foreground mt-1">Organise your products into categories.</p>
            <Button onClick={() => setIsAddOpen(true)} className="mt-4 bg-primary text-white font-black rounded-2xl"><Plus size={16} className="mr-1.5" /> Add Category</Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {(categories || []).map(cat => (
            <Card key={cat.id} className="border-none shadow-sm rounded-2xl hover:shadow-md transition-all">
              <CardContent className="p-4 flex items-center gap-4">
                <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <FolderOpen size={18} className="text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-black text-sm">{cat.name}</p>
                  {cat.description && <p className="text-xs text-muted-foreground truncate">{cat.description}</p>}
                  {cat.productCount !== undefined && <p className="text-[10px] font-bold text-muted-foreground">{cat.productCount} products</p>}
                </div>
                <Button variant="ghost" size="icon" onClick={() => setDeleteId(cat.id)} className="h-9 w-9 rounded-xl text-destructive hover:bg-destructive/10">
                  <Trash size={15} />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="rounded-3xl">
          <DialogHeader><DialogTitle className="font-black">New Category</DialogTitle></DialogHeader>
          <form onSubmit={handleAdd} className="space-y-4 pt-2">
            <div>
              <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Category Name *</Label>
              <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Summer Collection" className="mt-1.5 h-12 bg-secondary/50 border-none rounded-xl font-bold" />
            </div>
            <div>
              <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Description</Label>
              <Textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="Optional description…" className="mt-1.5 bg-secondary/50 border-none rounded-xl resize-none" rows={3} />
            </div>
            <Button type="submit" disabled={submitting} className="w-full h-12 rounded-2xl bg-primary hover:bg-red-600 text-white font-black">
              {submitting ? <Loader2 className="animate-spin size-5" /> : 'Add Category'}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={o => !o && setDeleteId(null)}>
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-black">Delete category?</AlertDialogTitle>
            <AlertDialogDescription>Products in this category will not be deleted, only the category itself.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl font-bold">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="rounded-xl font-black bg-destructive hover:bg-red-700">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
