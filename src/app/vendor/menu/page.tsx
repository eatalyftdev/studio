
'use client';

import React, { useState } from 'react';
import { Utensils, Plus, Edit, EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { setDocumentNonBlocking, addDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query } from 'firebase/firestore';
import Image from 'next/image';
import LoadingSpinner from '@/components/loading-spinner';
import { cn } from '@/lib/utils';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';

type MenuItem = {
    id: string;
    name: string;
    category: string;
    price: number;
    inStock: boolean;
    imageUrl?: string;
    description: string;
}

const menuItemSchema = z.object({
  name: z.string().min(1, "Item name is required"),
  price: z.coerce.number().min(0, "Price must be a positive number"),
  category: z.string().min(1, "Category is required"),
  description: z.string().optional(),
  inStock: z.boolean().default(true),
});

type MenuItemFormValue = z.infer<typeof menuItemSchema>;

function AddMenuItemForm({ onFormSubmit }: { onFormSubmit: () => void }) {
    const { user } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const [isSubmitting, setIsSubmitting] = useState(false);
    
    const form = useForm<MenuItemFormValue>({
        resolver: zodResolver(menuItemSchema),
        defaultValues: {
            name: '',
            price: 0,
            category: 'Main Course',
            description: '',
            inStock: true,
        }
    });

    const onSubmit = async (data: MenuItemFormValue) => {
        if (!user || !firestore) return;
        setIsSubmitting(true);
        try {
            const menuCollectionRef = collection(firestore, `vendors/${user.uid}/menu`);
            addDocumentNonBlocking(menuCollectionRef, data).then(docRef => {
                 setDocumentNonBlocking(docRef, { id: docRef.id }, { merge: true });
            });
            toast({ title: "Menu Item Added", description: `${data.name} has been added to your menu.` });
            form.reset();
            onFormSubmit();
        } catch (error) {
            console.error("Error adding menu item:", error);
            toast({ title: "Error", description: "Could not add menu item.", variant: "destructive" });
        } finally {
            setIsSubmitting(false);
        }
    };
    
    return (
       <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1">
                <Label>Item Name</Label>
                <Input placeholder="e.g. Truffle Pasta" {...form.register("name")} />
                {form.formState.errors.name && <p className="text-destructive text-xs mt-1">{form.formState.errors.name.message}</p>}
            </div>
             <div className="space-y-1">
                <Label>Price</Label>
                <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-sans">₣</span>
                    <Input placeholder="0.00" type="number" step="0.01" {...form.register("price")} className="pl-7" />
                </div>
                {form.formState.errors.price && <p className="text-destructive text-xs mt-1">{form.formState.errors.price.message}</p>}
            </div>
            <div className="space-y-1">
                <Label>Category</Label>
                <Controller
                    name="category"
                    control={form.control}
                    render={({ field }) => (
                         <Select onValueChange={field.onChange} defaultValue={field.value}>
                            <SelectTrigger>
                                <SelectValue placeholder="Select a category" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="Main Course">Main Course</SelectItem>
                                <SelectItem value="Starters">Starters</SelectItem>
                                <SelectItem value="Dessert">Dessert</SelectItem>
                                <SelectItem value="Beverages">Beverages</SelectItem>
                            </SelectContent>
                        </Select>
                    )}
                />
                 {form.formState.errors.category && <p className="text-destructive text-xs mt-1">{form.formState.errors.category.message}</p>}
            </div>
             <div className="space-y-1">
                <Label>Description</Label>
                <Textarea placeholder="Describe ingredients and taste..." rows={3} {...form.register("description")} />
            </div>
            <div className="flex items-center justify-between pt-2">
                <div className="flex items-center gap-3">
                    <Switch id="inStock" checked={form.watch('inStock')} onCheckedChange={(checked) => form.setValue('inStock', checked)} />
                    <Label htmlFor="inStock">In Stock</Label>
                </div>
                <Button type="submit" disabled={isSubmitting}>
                   {isSubmitting ? 'Saving...' : 'Save Item'}
                </Button>
            </div>
        </form>
    )
}

export default function VendorMenuPage() {
    const { user } = useUser();
    const firestore = useFirestore();
    const [isAddMenuOpen, setIsAddMenuOpen] = useState(false);

    const menuQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(collection(firestore, 'vendors', user.uid, 'menu'));
    }, [user, firestore]);

    const { data: menuItems, isLoading: areMenuItemsLoading } = useCollection<MenuItem>(menuQuery);
    
    const filteredMenuItems = menuItems?.filter(i => i.id !== '_init') || [];

    return (
        <Dialog open={isAddMenuOpen} onOpenChange={setIsAddMenuOpen}>
            <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
                <div className="flex items-center justify-between">
                    <h2 className="text-3xl font-bold tracking-tight">Menu Management</h2>
                    <DialogTrigger asChild>
                        <Button>
                            <Plus className="mr-2 h-4 w-4" /> Add New Item
                        </Button>
                    </DialogTrigger>
                </div>

                {areMenuItemsLoading ? (
                    <LoadingSpinner />
                ) : filteredMenuItems.length > 0 ? (
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                        {filteredMenuItems.map(item => (
                            <Card key={item.id} className="p-4 flex gap-4">
                                {item.imageUrl ? 
                                    <Image alt={item.name} src={item.imageUrl} width={80} height={80} className="rounded-md object-cover" />
                                    : <div className="w-20 h-20 shrink-0 rounded-md bg-secondary flex items-center justify-center"><Utensils className="text-muted-foreground"/></div>
                                }
                                <div className="flex-1 min-w-0">
                                    <div className="flex justify-between items-start mb-1">
                                        <h4 className="font-bold truncate pr-2">{item.name}</h4>
                                        <p className="text-primary font-bold text-sm">₣{item.price ? item.price.toFixed(2) : '0.00'}</p>
                                    </div>
                                    <p className="text-muted-foreground text-xs line-clamp-1 mb-2">{item.description}</p>
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <span className={cn("w-2 h-2 rounded-full", item.inStock ? "bg-green-500" : "bg-yellow-500")}></span>
                                            <span className={cn("text-[10px] font-medium uppercase tracking-wider", item.inStock ? "text-muted-foreground" : "text-yellow-500")}>
                                                {item.inStock ? 'In Stock' : 'Low Stock'}
                                            </span>
                                        </div>
                                        <div className="flex gap-1">
                                            <Button size="icon" variant="ghost" className="w-7 h-7">
                                                <EyeOff className="h-4 w-4" />
                                            </Button>
                                            <Button size="icon" variant="ghost" className="w-7 h-7">
                                                <Edit className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    </div>
                                </div>
                            </Card>
                        ))}
                    </div>
                ) : (
                    <Card className="flex flex-col items-center justify-center p-12 border-dashed">
                        <CardHeader>
                            <CardTitle>No Menu Items Yet</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <p className="text-muted-foreground">Click "Add New Item" to build your menu.</p>
                        </CardContent>
                    </Card>
                )}
            </div>
             <DialogContent>
                <DialogHeader>
                    <DialogTitle>Add New Menu Item</DialogTitle>
                </DialogHeader>
                 <AddMenuItemForm onFormSubmit={() => setIsAddMenuOpen(false)} />
            </DialogContent>
        </Dialog>
    );
}
