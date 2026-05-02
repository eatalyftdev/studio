
'use client';

/**
 * @fileOverview Redefined Vendor Asset Management Hub.
 * High-fidelity terminal for real-time menu synchronization.
 * Synchronized with the EataSync S3 media protocol and Firestore core.
 */

import React, { useState, useEffect } from 'react';
import { Utensils, Plus, Edit, EyeOff, Sparkles, ChevronRight, Package, Search, Camera, Loader2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { setDocumentNonBlocking, addDocumentNonBlocking, deleteDocumentNonBlocking, updateDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, where, doc, serverTimestamp } from 'firebase/firestore';
import Image from 'next/image';
import LoadingSpinner from '@/components/loading-spinner';
import { cn } from '@/lib/utils';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useS3Upload } from '@/hooks/use-s3-upload';

type MenuItem = {
    id: string;
    name: string;
    category: string;
    price: number;
    inStock: boolean;
    imageUrl?: string;
    description: string;
    vendorId: string;
}

const menuItemSchema = z.object({
  name: z.string().min(1, "Item name is required"),
  price: z.coerce.number().min(0, "Price must be a positive number"),
  category: z.string().min(1, "Category is required"),
  description: z.string().optional(),
  inStock: z.boolean().default(true),
});

type MenuItemFormValue = z.infer<typeof menuItemSchema>;

function MenuItemForm({ 
    onFormSubmit, 
    editingItem = null 
}: { 
    onFormSubmit: () => void, 
    editingItem?: MenuItem | null 
}) {
    const { user } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const { uploadFile, isUploading } = useS3Upload();
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [syncedImageUrl, setSyncedImageUrl] = useState<string | null>(editingItem?.imageUrl || null);
    const [isDark, setIsDark] = useState(true);
    useEffect(() => { const t = localStorage.getItem('theme') || 'dark'; setIsDark(t === 'dark'); }, []);
    
    const form = useForm<MenuItemFormValue>({
        resolver: zodResolver(menuItemSchema),
        values: {
            name: editingItem?.name || '',
            price: editingItem?.price || 0,
            category: editingItem?.category || 'African Delicacies',
            description: editingItem?.description || '',
            inStock: editingItem?.inStock ?? true,
        }
    });

    useEffect(() => {
        if (editingItem) {
            setSyncedImageUrl(editingItem.imageUrl || null);
        }
    }, [editingItem]);

    const handleImageSync = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const result = await uploadFile(file, 'menu');
        if (result) {
            setSyncedImageUrl(result.publicUrl);
            toast({ title: "Asset Visual Synced", description: "Image is now available in the cloud hub." });
        }
    };

    const onSubmit = async (data: MenuItemFormValue) => {
        if (!user || !firestore) return;
        
        setIsSubmitting(true);
        try {
            if (editingItem) {
                // UPDATE PROTOCOL
                const itemRef = doc(firestore, 'menu', editingItem.id);
                updateDocumentNonBlocking(itemRef, {
                    ...data,
                    imageUrl: syncedImageUrl || editingItem.imageUrl,
                    updatedAt: serverTimestamp()
                });
                toast({ title: "Asset Synchronized", description: `${data.name} has been updated.` });
            } else {
                // CREATE PROTOCOL
                if (!syncedImageUrl) {
                    toast({ variant: 'destructive', title: 'Media Required', description: 'Please sync an asset photo before deployment.' });
                    setIsSubmitting(false);
                    return;
                }
                const menuCollectionRef = collection(firestore, `menu`);
                const docRef = await addDocumentNonBlocking(menuCollectionRef, {
                    ...data,
                    imageUrl: syncedImageUrl,
                    vendorId: user.uid,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp()
                });
                if (docRef) {
                    setDocumentNonBlocking(docRef, { id: docRef.id }, { merge: true });
                }
                toast({ title: "Asset Deployed", description: `${data.name} is now live on the platform.` });
            }
            onFormSubmit();
        } catch (error) {
            console.error("Menu Sync Error:", error);
            toast({ title: "Deployment Error", description: "Could not synchronize manifest.", variant: "destructive" });
        } finally {
            setIsSubmitting(false);
        }
    };
    
    return (
       <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4">
            <div className="flex flex-col items-center py-6 bg-secondary/30 rounded-[2rem] border border-border/50 shadow-inner relative group">
                <div className={cn("size-32 rounded-2xl overflow-hidden relative border-2 border-primary/20 shadow-xl", isDark ? "bg-[#1a1a1a]" : "bg-slate-100")}>
                    {syncedImageUrl ? (
                        <Image src={syncedImageUrl} alt="Preview" fill className="object-cover" sizes="128px" />
                    ) : (
                        <div className="w-full h-full flex items-center justify-center opacity-20"><Utensils className="size-12"/></div>
                    )}
                    {isUploading && <div className="absolute inset-0 bg-black/40 flex items-center justify-center z-20"><Loader2 className="animate-spin text-white" /></div>}
                </div>
                <input type="file" id="menu-asset-upload" className="sr-only" onChange={handleImageSync} accept="image/*" disabled={isUploading} />
                <Label htmlFor="menu-asset-upload" className="mt-4 px-5 h-10 rounded-xl bg-primary text-white font-black uppercase text-[8px] tracking-[0.2em] cursor-pointer hover:bg-red-600 transition-all shadow-lg active:scale-95 flex items-center gap-2">
                    <Camera size={14} /> {isUploading ? 'SYNCING...' : 'SYNC ASSET PHOTO'}
                </Label>
                <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest mt-3 opacity-60">Max 5MB • JPG, PNG, WEBP</p>
            </div>

            <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Asset Identity</Label>
                <Input placeholder="e.g. Signature Truffle Pasta" className="h-12 bg-secondary/50 border-none rounded-xl font-bold text-foreground" {...form.register("name")} />
                {form.formState.errors.name && <p className="text-destructive text-[10px] font-bold mt-1 uppercase ml-1">{form.formState.errors.name.message}</p>}
            </div>
             <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Settlement (₣)</Label>
                    <Input placeholder="0.00" type="number" className="h-12 bg-secondary/50 border-none rounded-xl font-black text-foreground" {...form.register("price")} />
                </div>
                <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Classification</Label>
                    <Controller
                        name="category"
                        control={form.control}
                        render={({ field }) => (
                            <Select onValueChange={field.onChange} defaultValue={field.value} value={field.value}>
                                <SelectTrigger className="h-12 bg-secondary/50 border-none rounded-xl font-bold text-xs uppercase tracking-widest text-foreground">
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
                        )}
                    />
                </div>
            </div>
             <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Culinary Description</Label>
                <Textarea placeholder="Describe ingredients and experience..." rows={4} className="bg-secondary/50 border-none rounded-xl font-medium resize-none text-foreground" {...form.register("description")} />
            </div>
            <div className="flex items-center justify-between p-4 rounded-xl bg-secondary/30 border border-border/50">
                <div className="flex items-center gap-3">
                    <Switch id="inStock" checked={form.watch('inStock')} onCheckedChange={(checked) => form.setValue('inStock', checked)} />
                    <Label htmlFor="inStock" className="font-black uppercase tracking-widest text-[10px]">In Stock Status</Label>
                </div>
                <Button type="submit" disabled={isSubmitting || isUploading} className="h-12 px-8 font-black uppercase tracking-widest text-xs shadow-lg shadow-primary/20">
                   {isSubmitting ? 'Syncing...' : (editingItem ? 'Update Asset' : 'Deploy Asset')}
                </Button>
            </div>
        </form>
    )
}

export default function VendorMenuPage() {
    const { user } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
    const [isDark, setIsDark] = useState(true);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'dark';
        setIsDark(theme === 'dark');
    }, []);

    const menuQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(collection(firestore, 'menu'), where('vendorId', '==', user.uid));
    }, [user, firestore]);

    const { data: menuItems, isLoading: areMenuItemsLoading } = useCollection<MenuItem>(menuQuery);
    
    const filteredMenuItems = menuItems?.filter(i => i.id !== '_init') || [];

    const handleEditClick = (item: MenuItem) => {
        setEditingItem(item);
        setIsFormOpen(true);
    };

    const handleAddClick = () => {
        setEditingItem(null);
        setIsFormOpen(true);
    };

    const handleDeleteItem = (item: MenuItem) => {
        if (!firestore) return;
        if (confirm(`Are you sure you want to scrub ${item.name} from the registry?`)) {
            deleteDocumentNonBlocking(doc(firestore, 'menu', item.id));
            toast({ title: "Asset Purged", description: "Node has been erased from the ecosystem." });
        }
    };

    return (
        <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
            <div className={cn("flex-1 space-y-6 p-4 pt-6 md:p-8 animate-in fade-in duration-700 min-h-screen", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div>
                        <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground leading-none">Menu Architecture</h2>
                        <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em] mt-3">Manage your culinary inventory nodes</p>
                    </div>
                    <Button onClick={handleAddClick} className="h-12 px-8 rounded-xl font-black uppercase tracking-widest text-xs shadow-xl shadow-primary/20 gap-2 group">
                        <Plus className="size-4 group-hover:rotate-90 transition-transform duration-500" />
                        Register New Asset
                    </Button>
                </div>

                <div className="relative group max-w-md">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                    <Input className="h-12 bg-secondary/50 border-none rounded-xl pl-10 pr-4 font-bold uppercase tracking-widest text-[10px] focus-visible:ring-primary/20 shadow-inner" placeholder="Search Inventory..." />
                </div>

                {areMenuItemsLoading ? (
                    <div className="p-20 flex justify-center"><LoadingSpinner /></div>
                ) : filteredMenuItems.length > 0 ? (
                    <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                        {filteredMenuItems.map(item => (
                            <Card key={item.id} className="group relative overflow-hidden bg-card border-border/50 hover:border-primary/30 transition-all duration-700 rounded-[2.5rem] shadow-sm hover:shadow-2xl">
                                <CardContent className="p-6">
                                    <div className="flex gap-5 mb-6">
                                        <div className="size-24 shrink-0 rounded-2xl bg-secondary/50 border border-border/50 overflow-hidden relative shadow-inner">
                                            {item.imageUrl ? 
                                                <Image 
                                                    alt={item.name} 
                                                    src={item.imageUrl} 
                                                    fill 
                                                    className="object-cover group-hover:scale-110 transition-transform duration-700" 
                                                    sizes="96px"
                                                />
                                                : <div className="w-full h-full flex items-center justify-center opacity-20"><Utensils className="size-10"/></div>
                                            }
                                            <div className="absolute inset-0 bg-black/5 mix-blend-multiply"></div>
                                        </div>
                                        <div className="flex-1 min-w-0 py-1 flex flex-col justify-between">
                                            <div>
                                                <h4 className="font-black text-base uppercase tracking-tighter truncate group-hover:text-primary transition-colors">{item.name}</h4>
                                                <Badge variant="outline" className="text-[8px] h-4 uppercase font-black px-1.5 mt-1 border-primary/20 text-primary">{item.category}</Badge>
                                            </div>
                                            <p className="text-xl font-black text-foreground tracking-tighter">₣{item.price.toLocaleString()}</p>
                                        </div>
                                    </div>
                                    
                                    <p className="text-xs font-medium text-muted-foreground line-clamp-2 leading-relaxed opacity-80 mb-6">{item.description}</p>
                                    
                                    <div className="flex items-center justify-between pt-6 border-t border-border/10">
                                        <div className="flex items-center gap-2">
                                            <span className={cn("size-2 rounded-full", item.inStock ? "bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.6)]" : "bg-destructive")}></span>
                                            <span className={cn("text-[9px] font-black uppercase tracking-widest", item.inStock ? "text-green-500" : "text-destructive")}>
                                                {item.inStock ? 'In Stock' : 'Out of Stock'}
                                            </span>
                                        </div>
                                        <div className="flex gap-2">
                                            <Button size="icon" variant="ghost" className="size-9 rounded-xl hover:bg-secondary" onClick={() => handleEditClick(item)}><Edit size={16} /></Button>
                                            <Button size="icon" variant="ghost" className="size-9 rounded-xl hover:bg-destructive/10 text-destructive" onClick={() => handleDeleteItem(item)}><Trash2 size={16} /></Button>
                                        </div>
                                    </div>
                                </CardContent>
                                <div className="absolute -right-4 -bottom-4 size-16 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                            </Card>
                        ))}
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center p-32 border-2 border-dashed border-border/50 rounded-[3rem] bg-secondary/10">
                         <div className="size-20 rounded-[2rem] bg-secondary flex items-center justify-center mb-6 opacity-30 grayscale">
                            <Package size={40} />
                         </div>
                         <h3 className="text-xl font-black uppercase tracking-tighter">Inventory Empty</h3>
                         <p className="mt-2 text-xs font-bold text-muted-foreground uppercase tracking-widest text-center max-w-[250px] opacity-60">Initialize your menu by registering your first dish asset.</p>
                    </div>
                )}
            </div>
             <DialogContent className={cn("max-w-md rounded-[2.5rem] p-8 border-none shadow-2xl", isDark ? "bg-[#0f0f0f]" : "bg-white")}>
                <DialogHeader className="mb-4">
                    <DialogTitle className="text-2xl font-black uppercase tracking-tighter flex items-center gap-3">
                        <Sparkles className="text-primary size-6 animate-pulse" /> Asset {editingItem ? 'Intelligence' : 'Registration'}
                    </DialogTitle>
                </DialogHeader>
                 <MenuItemForm 
                    editingItem={editingItem}
                    onFormSubmit={() => {
                        setIsFormOpen(false);
                        setEditingItem(null);
                    }} 
                />
            </DialogContent>
        </Dialog>
    );
}
