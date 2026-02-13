
'use client';

import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { useFirestore, useCollection, useMemoFirebase, useUser } from '@/firebase';
import { collection, query, orderBy, doc, serverTimestamp } from 'firebase/firestore';
import { setDocumentNonBlocking, addDocumentNonBlocking, deleteDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { Plane, Plus, Pencil, Trash, MapPin, DollarSign, Image as ImageIcon, Globe, Camera, Loader2, PlaneTakeoff } from 'lucide-react';
import { DataTable } from '../users/data-table';
import { ColumnDef } from '@tanstack/react-table';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import Image from 'next/image';
import { cn } from '@/lib/utils';
import { useS3Upload } from '@/hooks/use-s3-upload';

type TravelDeal = {
  id: string;
  type: 'flight' | 'hotel';
  title: string;
  description: string;
  city: string;
  originalPrice?: number;
  discountedPrice: number;
  discountTag?: string;
  imageUrl: string;
  isActive: boolean;
  order: number;
};

export default function AdminTravelDealsPage() {
    const firestore = useFirestore();
    const { user } = useUser();
    const { toast } = useToast();
    const { uploadFile, isUploading } = useS3Upload();
    
    const [isAddOpen, setIsAddOpen] = useState(false);
    const [editingDeal, setEditingDeal] = useState<TravelDeal | null>(null);
    const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

    const dealsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'travel_deals'), orderBy('order', 'asc'));
    }, [firestore]);

    const { data: deals, isLoading } = useCollection<TravelDeal>(dealsQuery);

    const handleImageSync = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !user) return;

        const result = await uploadFile(file, 'travel');
        if (result) {
            setPreviewImageUrl(result.publicUrl);
            toast({ title: "Campaign Asset Synced" });
        }
    };

    const handleSaveDeal = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!firestore) return;
        
        const formData = new FormData(e.currentTarget);
        const data = {
            type: formData.get('type') as string,
            title: formData.get('title') as string,
            city: formData.get('city') as string,
            description: formData.get('description') as string,
            originalPrice: Number(formData.get('originalPrice')) || null,
            discountedPrice: Number(formData.get('discountedPrice')),
            discountTag: formData.get('discountTag') as string,
            imageUrl: previewImageUrl || editingDeal?.imageUrl || '',
            order: Number(formData.get('order')) || 0,
            isActive: true,
            updatedAt: serverTimestamp(),
        };

        if (editingDeal) {
            const dealRef = doc(firestore, 'travel_deals', editingDeal.id);
            setDocumentNonBlocking(dealRef, data, { merge: true });
            toast({ title: 'Deal Intelligence Updated' });
        } else {
            const dealCol = collection(firestore, 'travel_deals');
            addDocumentNonBlocking(dealCol, { ...data, createdAt: serverTimestamp() }).then(docRef => {
                if (docRef) setDocumentNonBlocking(docRef, { id: docRef.id }, { merge: true });
            });
            toast({ title: 'Ad Campaign Live' });
        }
        setIsAddOpen(false);
        setEditingDeal(null);
        setPreviewImageUrl(null);
    };

    const toggleStatus = (deal: TravelDeal) => {
        if (!firestore) return;
        const dealRef = doc(firestore, 'travel_deals', deal.id);
        setDocumentNonBlocking(dealRef, { isActive: !deal.isActive }, { merge: true });
        toast({ title: 'Visibility Toggled' });
    };

    const columns: ColumnDef<TravelDeal>[] = [
        { 
            accessorKey: 'imageUrl', 
            header: 'Visual',
            cell: ({ row }) => (
                <div className="size-12 rounded-xl bg-secondary overflow-hidden border border-border/50 relative shadow-inner">
                    {row.original.imageUrl ? (
                        <img src={row.original.imageUrl} alt={row.original.title} className="object-cover w-full h-full" />
                    ) : (
                        <div className="w-full h-full flex items-center justify-center bg-secondary">
                            <PlaneTakeoff className="size-5 text-muted-foreground opacity-20" />
                        </div>
                    )}
                </div>
            )
        },
        { 
            accessorKey: 'title', 
            header: 'Campaign Headline',
            cell: ({ row }) => (
                <div className="flex flex-col">
                    <span className="font-bold text-sm uppercase tracking-tighter">{row.original.title}</span>
                    <span className="text-[10px] text-muted-foreground uppercase tracking-widest font-bold">{row.original.city}</span>
                </div>
            )
        },
        { 
            accessorKey: 'type', 
            header: 'Segment',
            cell: ({ row }) => (
                <Badge variant="outline" className="uppercase text-[9px] font-black h-5 px-2 bg-secondary/50">
                    {row.original.type}
                </Badge>
            )
        },
        { 
            accessorKey: 'price', 
            header: 'Settlement',
            cell: ({ row }) => (
                <div className="flex flex-col items-end">
                    <span className="font-black text-primary text-sm">₣{row.original.discountedPrice.toLocaleString()}</span>
                    {row.original.originalPrice && <span className="text-[9px] text-muted-foreground line-through font-bold">₣{row.original.originalPrice.toLocaleString()}</span>}
                </div>
            )
        },
        { 
            accessorKey: 'isActive', 
            header: 'Live Status',
            cell: ({ row }) => (
                <Switch checked={row.original.isActive} onCheckedChange={() => toggleStatus(row.original)} />
            )
        },
        {
            id: 'actions',
            cell: ({ row }) => (
                <div className="flex justify-end gap-2">
                    <Button variant="ghost" size="icon" className="h-8 w-8 hover:bg-primary/10 hover:text-primary transition-all" onClick={() => { setEditingDeal(row.original); setIsAddOpen(true); }}>
                        <Pencil size={14} />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:bg-destructive/10 transition-all" onClick={() => deleteDocumentNonBlocking(doc(firestore!, 'travel_deals', row.original.id))}>
                        <Trash size={14} />
                    </Button>
                </div>
            )
        }
    ];

    if (isLoading) return <LoadingSpinner />;

    return (
        <div className="space-y-6 lg:space-y-8 animate-in fade-in duration-700">
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-3xl font-black uppercase tracking-tight">Global Corridor Ads</h2>
                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-[0.2em] mt-1">Manage flight and hotel promotions for the Travel Hub</p>
                </div>
                <Button onClick={() => { setEditingDeal(null); setPreviewImageUrl(null); setIsAddOpen(true); }} className="h-11 px-6 font-black uppercase tracking-widest text-xs shadow-lg shadow-primary/20">
                    <Plus className="mr-2" size={16} /> Deploy New Ad
                </Button>
            </div>

            <Card className="border-none shadow-sm overflow-hidden bg-card">
                <CardHeader className="bg-secondary/30 border-b border-border/10">
                    <div className="flex items-center justify-between">
                        <div>
                            <CardTitle className="text-lg font-black uppercase tracking-tight">Campaign Inventory</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Audit of all active travel corridor advertisements</CardDescription>
                        </div>
                        <Badge className="bg-primary text-white font-black text-[9px] px-3 animate-pulse">HUB LINKED: ACTIVE</Badge>
                    </div>
                </CardHeader>
                <CardContent className="pt-6">
                    <DataTable columns={columns} data={deals?.filter(d => d.id !== '_init') || []} filterColumn="title" />
                </CardContent>
            </Card>

            <Dialog open={isAddOpen} onOpenChange={(open) => { setIsAddOpen(open); if(!open) { setEditingDeal(null); setPreviewImageUrl(null); } }}>
                <DialogContent className="max-w-xl rounded-[2.5rem] p-8 border-none shadow-2xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="font-black uppercase tracking-tighter text-xl text-primary">{editingDeal ? 'Refine Campaign' : 'Initialize Ad Vector'}</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={handleSaveDeal} className="space-y-5 pt-4">
                        
                        <div className="flex flex-col items-center py-8 bg-secondary/30 rounded-[2.5rem] border border-border/50 shadow-inner relative group">
                            <div className="w-full aspect-[16/9] rounded-[2rem] overflow-hidden relative border-2 border-primary/20 shadow-2xl bg-background">
                                <Image src={previewImageUrl || editingDeal?.imageUrl || 'https://placehold.co/800x450/f20d0d/white.png?text=DEAL'} alt="" fill className="object-cover" />
                                {isUploading && <div className="absolute inset-0 bg-black/40 flex items-center justify-center"><Loader2 className="animate-spin text-white" /></div>}
                            </div>
                            <input type="file" id="travel-photo" className="sr-only" onChange={handleImageSync} accept="image/*" disabled={isUploading} />
                            <Label htmlFor="travel-photo" className="mt-6 px-6 h-12 rounded-xl bg-primary text-white font-black uppercase text-[10px] tracking-widest cursor-pointer hover:bg-red-600 transition-all shadow-xl active:scale-95 flex items-center gap-2">
                                <Camera size={16} /> {isUploading ? 'SYNCING...' : 'SYNC CAMPAIGN MEDIA'}
                            </Label>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Ad Segment</Label>
                                <Select name="type" defaultValue={editingDeal?.type || 'flight'}>
                                    <SelectTrigger className="h-12 bg-secondary/50 border-none rounded-xl font-bold">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="flight">Flight Deal</SelectItem>
                                        <SelectItem value="hotel">Hotel Stay</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Sort Index</Label>
                                <Input name="order" type="number" defaultValue={editingDeal?.order || 0} className="h-12 bg-secondary/50 border-none rounded-xl font-bold" />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Campaign Headline</Label>
                            <Input name="title" defaultValue={editingDeal?.title} required placeholder="e.g. Neon Tokyo Escape" className="h-12 bg-secondary/50 border-none rounded-xl font-bold" />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Destination City</Label>
                                <div className="relative group">
                                    <Input name="city" defaultValue={editingDeal?.city} required placeholder="Tokyo, Japan" className="h-12 bg-secondary/50 border-none rounded-xl font-bold pl-10" />
                                    <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Promo Badge (Tag)</Label>
                                <Input name="discountTag" defaultValue={editingDeal?.discountTag} placeholder="e.g. 20% OFF" className="h-12 bg-secondary/50 border-none rounded-xl font-black text-primary uppercase" />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Original Price (₣)</Label>
                                <Input name="originalPrice" type="number" defaultValue={editingDeal?.originalPrice} placeholder="1060" className="h-12 bg-secondary/50 border-none rounded-xl font-bold" />
                            </div>
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Offer Price (₣)</Label>
                                <Input name="discountedPrice" type="number" defaultValue={editingDeal?.discountedPrice} required placeholder="850" className="h-12 bg-secondary/50 border-none rounded-xl font-black text-primary" />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Teaser Description</Label>
                            <Input name="description" defaultValue={editingDeal?.description} placeholder="A short hook for the ad..." className="h-12 bg-secondary/50 border-none rounded-xl font-medium" />
                        </div>

                        <DialogFooter className="pt-2">
                            <Button type="submit" className="w-full h-14 font-black uppercase tracking-widest text-sm shadow-xl shadow-primary/20">
                                {editingDeal ? 'Synchronize Intelligence' : 'Deploy Ad Vector'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}
