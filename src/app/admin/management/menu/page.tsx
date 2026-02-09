'use client';

import React, { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, doc, serverTimestamp, getDoc } from 'firebase/firestore';
import { setDocumentNonBlocking, addDocumentNonBlocking, deleteDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { Utensils, Plus, Pencil, Trash, Store, Search, Image as ImageIcon } from 'lucide-react';
import { DataTable } from '../users/data-table';
import { ColumnDef } from '@tanstack/react-table';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import Image from 'next/image';

type MenuItem = {
  id: string;
  name: string;
  price: number;
  category: string;
  description: string;
  vendorId: string;
  imageUrl?: string;
  inStock: boolean;
};

type Vendor = {
    id: string;
    name: string;
};

const VendorNameCell = ({ vendorId }: { vendorId: string }) => {
    const firestore = useFirestore();
    const [name, setName] = useState('...');

    React.useEffect(() => {
        if (!firestore || !vendorId) return;
        getDoc(doc(firestore, 'vendors', vendorId)).then(snap => {
            if (snap.exists()) setName(snap.data().name);
            else setName('Unknown Vendor');
        });
    }, [firestore, vendorId]);

    return <Badge variant="outline" className="font-bold text-[9px] uppercase tracking-tighter border-primary/20 text-primary">{name}</Badge>;
};

export default function AdminMenuManagement() {
    const firestore = useFirestore();
    const { toast } = useToast();
    const [isAddOpen, setIsAddOpen] = useState(false);
    const [editingItem, setEditingItem] = useState<MenuItem | null>(null);

    const menuQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'menu'), orderBy('name', 'asc'));
    }, [firestore]);

    const vendorsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'vendors'));
    }, [firestore]);

    const { data: menuItems, isLoading: areItemsLoading } = useCollection<MenuItem>(menuQuery);
    const { data: vendors } = useCollection<Vendor>(vendorsQuery);

    const handleSaveItem = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!firestore) return;
        
        const formData = new FormData(e.currentTarget);
        const name = formData.get('name') as string;
        const data = {
            name,
            price: Number(formData.get('price')),
            category: formData.get('category') as string,
            description: formData.get('description') as string,
            vendorId: formData.get('vendorId') as string,
            imageUrl: (formData.get('imageUrl') as string) || `https://placehold.co/600x400/f20d0d/white.png?text=${encodeURIComponent(name)}`,
            inStock: true,
            updatedAt: serverTimestamp(),
        };

        if (editingItem) {
            const itemRef = doc(firestore, 'menu', editingItem.id);
            setDocumentNonBlocking(itemRef, data, { merge: true });
            toast({ title: 'Asset Synchronized' });
        } else {
            const menuCol = collection(firestore, 'menu');
            addDocumentNonBlocking(menuCol, data).then(docRef => {
                if (docRef) setDocumentNonBlocking(docRef, { id: docRef.id }, { merge: true });
            });
            toast({ title: 'Culinary Asset Deployed' });
        }
        setIsAddOpen(false);
        setEditingItem(null);
    };

    const handleDelete = (id: string) => {
        if (!firestore) return;
        deleteDocumentNonBlocking(doc(firestore, 'menu', id));
        toast({ title: 'Asset Scrubbed' });
    }

    const columns: ColumnDef<MenuItem>[] = [
        {
            accessorKey: 'imageUrl',
            header: 'Visual',
            cell: ({ row }) => (
                <div className="size-10 rounded-lg bg-secondary overflow-hidden border border-border relative">
                    <Image src={row.original.imageUrl || `https://placehold.co/100x100/f20d0d/white.png?text=${encodeURIComponent(row.original.name[0])}`} alt="" fill className="object-cover" />
                </div>
            )
        },
        { 
            accessorKey: 'name', 
            header: 'Dish Asset',
            cell: ({ row }) => (
                <div className="flex flex-col">
                    <span className="font-bold text-sm uppercase tracking-tighter">{row.original.name}</span>
                    <span className="text-[10px] text-muted-foreground uppercase font-black tracking-widest">₣{row.original.price.toLocaleString()}</span>
                </div>
            )
        },
        { 
            accessorKey: 'vendorId', 
            header: 'Origin Hub',
            cell: ({ row }) => <VendorNameCell vendorId={row.original.vendorId} />
        },
        { 
            accessorKey: 'category', 
            header: 'Segment',
            cell: ({ row }) => <Badge variant="secondary" className="text-[8px] h-4 uppercase font-black">{row.original.category}</Badge>
        },
        {
            id: 'actions',
            cell: ({ row }) => (
                <div className="flex justify-end gap-2">
                    <Button variant="ghost" size="icon" className="h-8 w-8 hover:bg-primary/10 hover:text-primary" onClick={() => { setEditingItem(row.original); setIsAddOpen(true); }}>
                        <Pencil size={14} />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:bg-destructive/10" onClick={() => handleDelete(row.original.id)}>
                        <Trash size={14} />
                    </Button>
                </div>
            )
        }
    ];

    if (areItemsLoading) return <LoadingSpinner />;

    return (
        <div className="space-y-6 lg:space-y-8 animate-in fade-in duration-700">
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-3xl font-black uppercase tracking-tight">Global Menu Registry</h2>
                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-[0.2em] mt-1">Cross-vendor culinary asset management</p>
                </div>
                <Button onClick={() => { setEditingItem(null); setIsAddOpen(true); }} className="h-11 px-6 font-black uppercase tracking-widest text-xs shadow-lg shadow-primary/20">
                    <Plus className="mr-2" size={16} /> Register New Dish
                </Button>
            </div>

            <Card className="border-none shadow-sm overflow-hidden bg-card">
                <CardHeader className="bg-secondary/30 border-b border-border/10">
                    <div className="relative group max-w-md">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary" />
                        <Input className="h-10 bg-background border-border/50 rounded-xl pl-10 text-[10px] font-black uppercase tracking-widest" placeholder="Search Global Assets..." />
                    </div>
                </CardHeader>
                <CardContent className="pt-6">
                    <DataTable columns={columns} data={menuItems?.filter(i => i.id !== '_init') || []} filterColumn="name" />
                </CardContent>
            </Card>

            <Dialog open={isAddOpen} onOpenChange={(open) => { setIsAddOpen(open); if(!open) setEditingItem(null); }}>
                <DialogContent className="max-w-md rounded-[2.5rem] p-8 border-none shadow-2xl">
                    <DialogHeader>
                        <DialogTitle className="font-black uppercase tracking-tighter text-xl text-primary">{editingItem ? 'Refine Asset' : 'Deploy New Asset'}</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={handleSaveItem} className="space-y-5 pt-4">
                        <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Parent Vendor</Label>
                            <Select name="vendorId" defaultValue={editingItem?.vendorId} required>
                                <SelectTrigger className="h-12 bg-secondary/50 border-none rounded-xl font-bold">
                                    <SelectValue placeholder="Select Hub Node" />
                                </SelectTrigger>
                                <SelectContent>
                                    {vendors?.filter(v => v.id !== '_init').map(vendor => (
                                        <SelectItem key={vendor.id} value={vendor.id}>{vendor.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Asset Name</Label>
                            <Input name="name" defaultValue={editingItem?.name} required className="h-12 bg-secondary/50 border-none rounded-xl font-bold" />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Settlement (₣)</Label>
                                <Input name="price" type="number" defaultValue={editingItem?.price} required className="h-12 bg-secondary/50 border-none rounded-xl font-black" />
                            </div>
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Category</Label>
                                <Select name="category" defaultValue={editingItem?.category || 'African Delicacies'}>
                                    <SelectTrigger className="h-12 bg-secondary/50 border-none rounded-xl font-bold text-[10px] uppercase tracking-widest">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="African Delicacies">African Delicacies</SelectItem>
                                        <SelectItem value="Western Delicacies">Western Delicacies</SelectItem>
                                        <SelectItem value="Pizza">Pizza</SelectItem>
                                        <SelectItem value="Burgers">Burgers</SelectItem>
                                        <SelectItem value="Beverages">Beverages</SelectItem>
                                        <SelectItem value="Drinks">Drinks</SelectItem>
                                        <SelectItem value="Packs">Packs</SelectItem>
                                        <SelectItem value="Starters">Starters</SelectItem>
                                        <SelectItem value="Dessert">Dessert</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                        <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Visual node (PNG URL)</Label>
                            <div className="relative group">
                                <ImageIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                                <Input name="imageUrl" defaultValue={editingItem?.imageUrl} placeholder="Leave empty for auto-gen" className="h-12 bg-secondary/50 border-none rounded-xl font-mono text-xs pl-10" />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Intelligence Data</Label>
                            <Textarea name="description" defaultValue={editingItem?.description} rows={3} className="bg-secondary/50 border-none rounded-xl font-medium resize-none leading-relaxed" />
                        </div>
                        <DialogFooter className="pt-2">
                            <Button type="submit" className="w-full h-14 font-black uppercase tracking-widest text-sm shadow-xl shadow-primary/20 transition-all active:scale-[0.98]">
                                {editingItem ? 'Synchronize Intelligence' : 'Deploy to Ecosystem'}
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