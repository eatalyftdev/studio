'use client';

/**
 * Admin Food Categories — CRUD for food_categories collection.
 */

import React, { useState } from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useCollection, useFirestore, useMemoFirebase, useUser } from '@/firebase';
import {
  collection, doc, addDoc, updateDoc, deleteDoc,
  serverTimestamp, query, orderBy,
} from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import { Plus, Pencil, Trash2, GripVertical, Utensils, Eye, EyeOff, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface FoodCategory {
  id: string;
  name: string;
  icon: string;
  sortOrder: number;
  isActive: boolean;
  createdAt?: any;
}

const SEED_CATEGORIES = [
  { icon: '🍔', name: 'Burgers' }, { icon: '🍕', name: 'Pizza' },
  { icon: '🍗', name: 'Chicken' }, { icon: '🍛', name: 'Rice Dishes' },
  { icon: '🍿', name: 'Snacks' },  { icon: '🥤', name: 'Drinks' },
  { icon: '🍰', name: 'Desserts' },{ icon: '🥘', name: 'Local Food' },
  { icon: '🛒', name: 'Groceries' },{ icon: '🥖', name: 'Bakery' },
];

export default function FoodCategoriesPage() {
  const { isChecking } = useRequireRole(['admin', 'super_admin', 'superAdmin']);
  const firestore = useFirestore();
  const { user } = useUser();
  const { toast } = useToast();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FoodCategory | null>(null);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('🍽️');
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const catQ = useMemoFirebase(() =>
    firestore ? query(collection(firestore, 'food_categories'), orderBy('sortOrder', 'asc')) : null,
    [firestore],
  );
  const { data: categories, isLoading } = useCollection<FoodCategory>(catQ);

  if (isChecking || isLoading) return <LoadingSpinner />;

  const cats = (categories || []).filter(c => c.id !== '_init');

  const openAdd = () => { setEditing(null); setName(''); setIcon('🍽️'); setModalOpen(true); };
  const openEdit = (c: FoodCategory) => { setEditing(c); setName(c.name); setIcon(c.icon); setModalOpen(true); };

  const save = async () => {
    if (!firestore || !name.trim()) return;
    setSaving(true);
    try {
      if (editing) {
        await updateDoc(doc(firestore, 'food_categories', editing.id), { name: name.trim(), icon });
        toast({ title: 'Updated', description: `${name} updated.` });
      } else {
        await addDoc(collection(firestore, 'food_categories'), {
          name: name.trim(), icon,
          sortOrder: cats.length + 1,
          isActive: true,
          createdAt: serverTimestamp(),
        });
        toast({ title: 'Added', description: `${name} category created.` });
      }
      setModalOpen(false);
    } catch (e: any) {
      toast({ title: 'Error', description: e.message, variant: 'destructive' });
    } finally { setSaving(false); }
  };

  const toggleActive = async (c: FoodCategory) => {
    if (!firestore) return;
    await updateDoc(doc(firestore, 'food_categories', c.id), { isActive: !c.isActive });
  };

  const remove = async (c: FoodCategory) => {
    if (!firestore || !confirm(`Delete "${c.name}"?`)) return;
    await deleteDoc(doc(firestore, 'food_categories', c.id));
    toast({ title: 'Deleted', description: `${c.name} removed.` });
  };

  const seedDefaults = async () => {
    if (!firestore) return;
    setSeeding(true);
    try {
      for (let i = 0; i < SEED_CATEGORIES.length; i++) {
        const { name, icon } = SEED_CATEGORIES[i];
        if (cats.some(c => c.name.toLowerCase() === name.toLowerCase())) continue;
        await addDoc(collection(firestore, 'food_categories'), {
          name, icon, sortOrder: cats.length + i + 1, isActive: true, createdAt: serverTimestamp(),
        });
      }
      toast({ title: 'Seeded!', description: 'Default categories added.' });
    } catch (e: any) {
      toast({ title: 'Error', description: e.message, variant: 'destructive' });
    } finally { setSeeding(false); }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-orange-500/10">
              <Utensils size={22} className="text-orange-500" />
            </div>
            <div>
              <h1 className="text-2xl font-black">Food Categories</h1>
              <p className="text-sm text-muted-foreground">{cats.length} categories · {cats.filter(c => c.isActive).length} active</p>
            </div>
          </div>
          <div className="flex gap-2">
            {cats.length === 0 && (
              <Button variant="outline" onClick={seedDefaults} disabled={seeding} size="sm">
                {seeding ? <Loader2 size={14} className="animate-spin mr-1" /> : null}
                Seed Defaults
              </Button>
            )}
            <Button onClick={openAdd} size="sm">
              <Plus size={15} className="mr-1" /> Add Category
            </Button>
          </div>
        </div>

        {/* Categories list */}
        <div className="rounded-2xl border border-border/50 overflow-hidden bg-card">
          {cats.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <p className="text-4xl">🍽️</p>
              <p className="text-muted-foreground text-sm">No categories yet.</p>
              <Button onClick={seedDefaults} disabled={seeding} size="sm" variant="outline">
                {seeding ? <Loader2 size={14} className="animate-spin mr-1" /> : null}
                Seed Default Categories
              </Button>
            </div>
          ) : (
            <div className="divide-y divide-border/30">
              {cats.map(cat => (
                <div key={cat.id} className="flex items-center gap-3 px-4 py-3 hover:bg-secondary/20 transition-colors">
                  <GripVertical size={16} className="text-muted-foreground/40 cursor-grab" />
                  <span className="text-2xl">{cat.icon}</span>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm">{cat.name}</p>
                    <p className="text-[10px] text-muted-foreground">Sort #{cat.sortOrder}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={cn(
                      'text-[9px] font-black uppercase px-2 py-0.5 rounded-full',
                      cat.isActive ? 'bg-emerald-500/15 text-emerald-600' : 'bg-secondary text-muted-foreground',
                    )}>{cat.isActive ? 'Active' : 'Hidden'}</span>
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => toggleActive(cat)}>
                      {cat.isActive ? <Eye size={13} /> : <EyeOff size={13} />}
                    </Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => openEdit(cat)}>
                      <Pencil size={13} />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7 text-red-500 hover:text-red-600" onClick={() => remove(cat)}>
                      <Trash2 size={13} />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Add/Edit Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Category' : 'Add Category'}</DialogTitle>
            <DialogDescription>Set a name and emoji icon for this food category.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div>
              <Label>Category Name</Label>
              <Input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Burgers" className="mt-1.5" />
            </div>
            <div>
              <Label>Icon (emoji)</Label>
              <Input value={icon} onChange={e => setIcon(e.target.value)} placeholder="🍔" className="mt-1.5 text-xl" maxLength={4} />
              <p className="text-xs text-muted-foreground mt-1">Paste an emoji or leave as default.</p>
            </div>
            <div className="flex items-center gap-3 pt-1 rounded-xl bg-secondary/40 p-3">
              <span className="text-3xl">{icon}</span>
              <span className="font-bold">{name || 'Category Name'}</span>
            </div>
            <div className="flex gap-2 pt-1">
              <Button variant="outline" onClick={() => setModalOpen(false)} className="flex-1">Cancel</Button>
              <Button onClick={save} disabled={saving || !name.trim()} className="flex-1">
                {saving ? <Loader2 size={14} className="animate-spin mr-1" /> : null}
                {editing ? 'Save Changes' : 'Add Category'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
