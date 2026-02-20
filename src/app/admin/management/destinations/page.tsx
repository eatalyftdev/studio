
'use client';

/**
 * @fileOverview Global Destinations Governance Hub.
 * Deploys featured city nodes to the landing page and travel hub.
 */

import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, doc, serverTimestamp } from 'firebase/firestore';
import { setDocumentNonBlocking, addDocumentNonBlocking, deleteDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { MapPin, Plus, Pencil, Trash, Image as ImageIcon, Camera, Loader2, Globe } from 'lucide-react';
import { DataTable } from '../users/data-table';
import { ColumnDef } from '@tanstack/react-table';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { useS3Upload } from '@/hooks/use-s3-upload';
import Image from 'next/image';

type Destination = {
  id: string;
  name: string;
  country: string;
  imageUrl: string;
  order: number;
  isActive: boolean;
};

export default function AdminDestinationsManager() {
    const firestore = useFirestore();
    const { toast } = useToast();
    const { uploadFile, isUploading } = useS3Upload();
    
    const [isAddOpen, setIsAddOpen] = useState(false);
    const [editingDest, setEditingDest] = useState<Destination | null>(null);
    const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

    const destQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'destinations'), orderBy('order', 'asc'));
    }, [firestore]);

    const { data: destinations, isLoading } = useCollection<Destination>(destQuery);

    const handleImageSync = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const result = await uploadFile(file, 'system');
        if (result) {
            setPreviewImageUrl(result.publicUrl);
            toast({ title: "Visual Node Synced" });
        }
    };

    const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!firestore) return;
        
        const formData = new FormData(e.currentTarget);
        const data = {
            name: formData.get('name') as string,
            country: formData.get('country') as string || 'Cameroon',
            imageUrl: previewImageUrl || editingDest?.imageUrl || '',
            order: Number(formData.get('order')),
            isActive: true,
            updatedAt: serverTimestamp(),
        };

        if (editingDest) {
            setDocumentNonBlocking(doc(firestore, 'destinations', editingDest.id), data, { merge: true });
            toast({ title: 'Node Updated' });
        } else {
            addDocumentNonBlocking(collection(firestore, 'destinations'), data).then(docRef => {
                if (docRef) setDocumentNonBlocking(docRef, { id: docRef.id }, { merge: true });
            });
            toast({ title: 'Node Deployed' });
        }
        setIsAddOpen(false);
        setEditingDest(null);
        setPreviewImageUrl(null);
    };

    const toggleStatus = (dest: Destination) => {
        if (!firestore) return;
        setDocumentNonBlocking(doc(firestore, 'destinations', dest.id), { isActive: !dest.isActive }, { merge: true });
        toast({ title: 'Protocol Toggled' });
    };

    const columns: ColumnDef<Destination>[] = [
        { 
            accessorKey: 'imageUrl', 
            header: 'Visual',
            cell: ({ row }) => {
                const src = row.original.imageUrl;
                const isValid = src && src.startsWith('http') && !src.includes('https://.s3');
                const finalSrc = isValid ? src : `https://picsum.photos/seed/${row.original.id}/48/48`;

                return (
                    <div className="size-12 rounded-xl bg-secondary overflow-hidden border border-border relative">
                        <Image src={finalSrc} alt="" fill className="object-cover" sizes="48px" unoptimized={!isValid} />
                    </div>
                );
            }
        },
        { accessorKey: 'name', header: 'City Name', cell: ({ row }) => <span className="font-black uppercase tracking-tighter">{row.original.name}</span> },
        { accessorKey: 'country', header: 'Jurisdiction' },
        { accessorKey: 'order', header: 'Rank' },
        { 
            accessorKey: 'isActive', 
            header: 'Live',
            cell: ({ row }) => <Switch checked={row.original.isActive} onCheckedChange={() => toggleStatus(row.original)} />
        },
        {
            id: 'actions',
            cell: ({ row }) => (
                <div className="flex justify-end gap-2">
                    <Button variant="ghost" size="icon" className="h-8 w-8 hover:bg-primary/10 hover:text-primary transition-all" onClick={() => { setEditingDest(row.original); setIsAddOpen(true); }}>
                        <Pencil size={14} />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:bg-destructive/10" onClick={() => deleteDocumentNonBlocking(doc(firestore!, 'destinations', row.original.id))}>
                        <Trash size={14} />
                    </Button>
                </div>
            )
        }
    ];

    if (isLoading) return <LoadingSpinner />;

    const currentHero = previewImageUrl || editingDest?.imageUrl;
    const isValidHero = currentHero && currentHero.startsWith('http') && !currentHero.includes('https://.s3');
    const heroSrc = isValidHero ? currentHero : `https://picsum.photos/seed/hero/800/450`;

    return (
        <div className="space-y-6 animate-in fade-in duration-700">
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-3xl font-black uppercase tracking-tight">Top Cities Hub</h2>
                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-[0.2em] mt-1">Manage featured destinations for the global grid</p>
                </div>
                <Button onClick={() => { setEditingDest(null); setPreviewImageUrl(null); setIsAddOpen(true); }} className="h-11 px-6 font-black uppercase tracking-widest text-xs shadow-lg shadow-primary/20">
                    <Plus className="mr-2" size={16} /> Deploy New City
                </Button>
            </div>

            <Card className="border-none shadow-sm overflow-hidden bg-card">
                <CardContent className="pt-6">
                    <DataTable columns={columns} data={destinations?.filter(d => d.id !== '_init') || []} filterColumn="name" />
                </CardContent>
            </Card>

            <Dialog open={isAddOpen} onOpenChange={(open) => { setIsAddOpen(open); if(!open) setEditingDest(null); }}>
                <DialogContent className="max-w-md rounded-[2.5rem] p-8 border-none shadow-2xl">
                    <DialogHeader>
                        <DialogTitle className="font-black uppercase tracking-tighter text-xl flex items-center gap-3">
                            <MapPin className="text-primary" /> {editingDest ? 'Refine Node' : 'Deploy City'}
                        </DialogTitle>
                    </DialogHeader>
                    <form onSubmit={handleSave} className="space-y-5 pt-4">
                        <div className="flex flex-col items-center py-6 bg-secondary/30 rounded-2xl border border-border/50 relative overflow-hidden">
                            <div className="size-32 rounded-2xl overflow-hidden relative border-2 border-primary/20 shadow-xl bg-background">
                                <Image src={heroSrc} alt="" fill className="object-cover" unoptimized={!isValidHero} />
                                {isUploading && <div className="absolute inset-0 bg-black/40 flex items-center justify-center z-20"><Loader2 className="animate-spin text-white" /></div>}
                            </div>
                            <input type="file" id="city-photo" className="sr-only" onChange={handleImageSync} accept="image/*" disabled={isUploading} />
                            <Label htmlFor="city-photo" className="mt-4 px-5 h-10 rounded-xl bg-primary text-white font-black uppercase text-[8px] tracking-[0.2em] cursor-pointer hover:bg-red-600 transition-all shadow-lg active:scale-95 flex items-center gap-2">
                                <Camera size={14} /> {isUploading ? 'SYNCING...' : 'SYNC ASSET'}
                            </Label>
                        </div>

                        <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">City Hub Name</Label>
                            <Input name="name" defaultValue={editingDest?.name} required className="h-12 bg-secondary/50 border-none rounded-xl font-black uppercase tracking-tighter text-lg" />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Country</Label>
                                <Input name="country" defaultValue={editingDest?.country || 'Cameroon'} className="h-12 bg-secondary/50 border-none rounded-xl font-bold" />
                            </div>
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Display Rank</Label>
                                <Input name="order" type="number" defaultValue={editingDest?.order || 0} className="h-12 bg-secondary/50 border-none rounded-xl font-black" />
                            </div>
                        </div>
                        <DialogFooter className="pt-2">
                            <Button type="submit" disabled={isUploading} className="w-full h-14 font-black uppercase tracking-widest text-sm shadow-xl shadow-primary/20">
                                {editingDest ? 'Synchronize Protocol' : 'Initialize Node'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}
