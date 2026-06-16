'use client';

import React, { useState } from 'react';
import { Package, Plus, Edit, Trash, Search, Eye, EyeOff, Loader2 } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { useFireCollection } from '@/hooks/use-fire-collection';
import { useFireDoc } from '@/hooks/use-fire-doc';
import { useToast } from '@/hooks/use-toast';
import { useS3Upload } from '@/hooks/use-s3-upload';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import Image from 'next/image';

type Product  = { id: string; name: string; description?: string; price: number; imageUrl?: string; category?: string; inStock?: boolean; shopId: string };
type Category = { id: string; name: string };

export default function ShopProductsPage() {
  const { toast } = useToast();
  const { uploadFile, isUploading } = useS3Upload();

  const { data: products, isLoading, mutate } = useFireCollection<Product>('/api/shop/products', { dataKey: 'products' });
  const { data: categories }                  = useFireCollection<Category>('/api/shop/categories', { dataKey: 'categories' });

  const [search, setSearch] = useState('');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editProduct, setEditProduct] = useState<Product | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({ name: '', description: '', price: '', imageUrl: '', category: '', inStock: true });

  const filtered = (products || []).filter(p =>
    !search || p.name.toLowerCase().includes(search.toLowerCase())
  );

  const resetForm = () => setForm({ name: '', description: '', price: '', imageUrl: '', category: '', inStock: true });

  const openAdd = () => { resetForm(); setEditProduct(null); setIsAddOpen(true); };
  const openEdit = (p: Product) => {
    setForm({ name: p.name, description: p.description || '', price: String(p.price), imageUrl: p.imageUrl || '', category: p.category || '', inStock: p.inStock !== false });
    setEditProduct(p);
    setIsAddOpen(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const result = await uploadFile(file, 'shop-products');
    if (result) setForm(f => ({ ...f, imageUrl: result.publicUrl }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name || !form.price) { toast({ title: 'Name and price are required', variant: 'destructive' }); return; }
    setSubmitting(true);
    try {
      const payload = { name: form.name, description: form.description, price: Number(form.price), imageUrl: form.imageUrl, category: form.category, inStock: form.inStock };
      const res = editProduct
        ? await fetch('/api/shop/products', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: editProduct.id, ...payload }) })
        : await fetch('/api/shop/products', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      if (!res.ok) throw new Error('Failed');
      toast({ title: editProduct ? 'Product updated' : 'Product added' });
      setIsAddOpen(false);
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
      const res = await fetch(`/api/shop/products?id=${deleteId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed');
      toast({ title: 'Product deleted' });
      setDeleteId(null);
      mutate();
    } catch (e: any) {
      toast({ title: 'Error', description: e.message, variant: 'destructive' });
    }
  };

  const toggleStock = async (p: Product) => {
    try {
      await fetch('/api/shop/products', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: p.id, inStock: !p.inStock }) });
      mutate();
    } catch {}
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1">Catalog</p>
          <h1 className="text-2xl font-black tracking-tight">Products</h1>
        </div>
        <Button onClick={openAdd} className="bg-primary hover:bg-red-600 text-white font-black rounded-2xl h-11 px-5 shadow-lg shadow-primary/20">
          <Plus size={16} className="mr-1.5" /> Add Product
        </Button>
      </div>

      <div className="relative">
        <Search size={15} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search products…" className="pl-10 h-11 bg-card border-none rounded-2xl" />
      </div>

      {isLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-52 rounded-3xl" />)}
        </div>
      ) : filtered.length === 0 ? (
        <Card className="border-none shadow-sm rounded-3xl">
          <CardContent className="py-16 text-center">
            <Package size={40} className="text-muted-foreground mx-auto mb-3" />
            <p className="font-black text-lg">No products yet</p>
            <p className="text-sm text-muted-foreground mt-1">Add your first product to get started.</p>
            <Button onClick={openAdd} className="mt-4 bg-primary hover:bg-red-600 text-white font-black rounded-2xl">
              <Plus size={16} className="mr-1.5" /> Add Product
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {filtered.map(p => (
            <Card key={p.id} className="border-none shadow-sm rounded-3xl overflow-hidden hover:shadow-md transition-all group">
              <div className="relative h-32 bg-gray-100">
                {p.imageUrl && p.imageUrl.startsWith('http') ? (
                  <Image src={p.imageUrl} alt={p.name} fill className="object-cover" unoptimized />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center"><Package size={28} className="text-gray-300" /></div>
                )}
                {p.inStock === false && (
                  <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                    <span className="text-white text-[9px] font-black uppercase tracking-widest bg-black/60 px-2 py-0.5 rounded-full">Out of Stock</span>
                  </div>
                )}
              </div>
              <CardContent className="p-3">
                <h4 className="font-black text-sm truncate">{p.name}</h4>
                <p className="font-black text-primary mt-0.5">₣{p.price.toLocaleString()}</p>
                {p.category && (
                  <Badge variant="secondary" className="mt-1.5 text-[9px] font-black uppercase h-4 px-1.5">{p.category}</Badge>
                )}
                <div className="flex gap-1.5 mt-3">
                  <Button size="sm" variant="outline" onClick={() => openEdit(p)} className="flex-1 h-8 rounded-xl text-xs font-black">
                    <Edit size={12} className="mr-1" /> Edit
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => toggleStock(p)} className="h-8 w-8 p-0 rounded-xl">
                    {p.inStock !== false ? <Eye size={14} /> : <EyeOff size={14} />}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setDeleteId(p.id)} className="h-8 w-8 p-0 rounded-xl text-destructive border-destructive/20">
                    <Trash size={13} />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Add/Edit Dialog */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="rounded-3xl max-w-lg max-h-[90vh] overflow-y-auto no-scrollbar">
          <DialogHeader>
            <DialogTitle className="font-black">{editProduct ? 'Edit Product' : 'Add New Product'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-5 pt-2">
            <div className="flex flex-col items-center py-5 bg-secondary/30 rounded-2xl border border-border/50">
              <div className="size-24 rounded-2xl overflow-hidden relative border-2 border-primary/20 bg-background flex items-center justify-center">
                {form.imageUrl && form.imageUrl.startsWith('http') ? (
                  <Image src={form.imageUrl} alt="Product" fill className="object-cover" unoptimized />
                ) : (
                  <Package size={28} className="text-muted-foreground opacity-30" />
                )}
                {isUploading && <div className="absolute inset-0 bg-black/40 flex items-center justify-center"><Loader2 className="animate-spin text-white size-5" /></div>}
              </div>
              <input type="file" id="product-img" className="sr-only" accept="image/*" onChange={handleImageUpload} disabled={isUploading} />
              <Label htmlFor="product-img" className="mt-3 px-4 h-9 rounded-xl bg-primary text-white font-black text-[10px] uppercase tracking-widest cursor-pointer flex items-center">
                {isUploading ? 'Uploading…' : 'Upload Image'}
              </Label>
            </div>

            <div>
              <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Product Name *</Label>
              <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Awesome Product" className="mt-1.5 h-12 bg-secondary/50 border-none rounded-xl font-bold" />
            </div>
            <div>
              <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Price (XAF) *</Label>
              <Input type="number" value={form.price} onChange={e => setForm(f => ({ ...f, price: e.target.value }))} placeholder="5000" className="mt-1.5 h-12 bg-secondary/50 border-none rounded-xl font-black" />
            </div>
            <div>
              <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Category</Label>
              <Input value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} placeholder="Fashion, Electronics…" className="mt-1.5 h-12 bg-secondary/50 border-none rounded-xl font-bold" list="cat-list" />
              <datalist id="cat-list">
                {(categories || []).map(c => <option key={c.id} value={c.name} />)}
              </datalist>
            </div>
            <div>
              <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Description</Label>
              <Textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="Tell customers about this product…" className="mt-1.5 bg-secondary/50 border-none rounded-xl font-medium resize-none" rows={3} />
            </div>
            <div className="flex items-center gap-3">
              <input type="checkbox" id="in-stock" checked={form.inStock} onChange={e => setForm(f => ({ ...f, inStock: e.target.checked }))} className="size-4 rounded" />
              <Label htmlFor="in-stock" className="text-sm font-bold cursor-pointer">In Stock</Label>
            </div>

            <Button type="submit" disabled={submitting || isUploading} className="w-full h-13 rounded-2xl bg-primary hover:bg-red-600 text-white font-black">
              {submitting ? <Loader2 className="animate-spin size-5" /> : editProduct ? 'Save Changes' : 'Add Product'}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={o => !o && setDeleteId(null)}>
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-black">Delete product?</AlertDialogTitle>
            <AlertDialogDescription>This action cannot be undone.</AlertDialogDescription>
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
