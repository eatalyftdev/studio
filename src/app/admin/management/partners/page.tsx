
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
import { useToast } from '@/hooks/use-toast';
import { Handshake, Plus, Pencil, Trash, Link as LinkIcon, Image as ImageIcon, Camera, Loader2 } from 'lucide-react';
import { DataTable } from '../users/data-table';
import { ColumnDef } from '@tanstack/react-table';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import Image from 'next/image';
import { useS3Upload } from '@/hooks/use-s3-upload';

type Partner = {
  id: string;
  name: string;
  logoUrl: string;
  websiteUrl: string;
  order: number;
  isActive: boolean;
};

export default function AdminPartnerManager() {
    const firestore = useFirestore();
    const { user } = useUser();
    const { toast } = useToast();
    const { uploadFile, isUploading } = useS3Upload();
    
    const [isAddOpen, setIsAddOpen] = useState(false);
    const [editingPartner, setEditingPartner] = useState<Partner | null>(null);
    const [previewLogoUrl, setPreviewLogoUrl] = useState<string | null>(null);

    const partnersQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'partners'), orderBy('order', 'asc'));
    }, [firestore]);

    const { data: partners, isLoading } = useCollection<Partner>(partnersQuery);

    const handleLogoSync = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !user) return;

        const result = await uploadFile(file, 'partners');
        if (result) {
            setPreviewLogoUrl(result.publicUrl);
            toast({ title: "Brand Asset Synced" });
        }
    };

    const handleSavePartner = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!firestore) return;
        
        const formData = new FormData(e.currentTarget);
        const data = {
            name: formData.get('name') as string,
            logoUrl: previewLogoUrl || editingPartner?.logoUrl || '',
            websiteUrl: formData.get('websiteUrl') as string || '',
            order: Number(formData.get('order')),
            isActive: true,
            updatedAt: serverTimestamp(),
        };

        if (editingPartner) {
            const partnerRef = doc(firestore, 'partners', editingPartner.id);
            setDocumentNonBlocking(partnerRef, data, { merge: true });
            toast({ title: 'Partner Updated' });
        } else {
            const partnerCol = collection(firestore, 'partners');
            addDocumentNonBlocking(partnerCol, { ...data, createdAt: serverTimestamp() }).then(docRef => {
                if (docRef) setDocumentNonBlocking(docRef, { id: docRef.id }, { merge: true });
            });
            toast({ title: 'Partner Added' });
        }
        setIsAddOpen(false);
        setEditingPartner(null);
        setPreviewLogoUrl(null);
    };

    const toggleStatus = (partner: Partner) => {
        if (!firestore) return;
        const partnerRef = doc(firestore, 'partners', partner.id);
        setDocumentNonBlocking(partnerRef, { isActive: !partner.isActive }, { merge: true });
        toast({ title: 'Status Toggled', description: `${partner.name} visibility updated.` });
    };

    const columns: ColumnDef<Partner>[] = [
        { 
            accessorKey: 'logoUrl', 
            header: 'Identity',
            cell: ({ row }) => (
                <div className="size-10 rounded-lg bg-secondary flex items-center justify-center p-1 border border-border/50 overflow-hidden">
                    {row.original.logoUrl ? (
                        <img src={row.original.logoUrl} alt={row.original.name} className="object-contain max-h-full max-w-full grayscale opacity-60" />
                    ) : (
                        <Handshake className="size-5 text-muted-foreground opacity-20" />
                    )}
                </div>
            )
        },
        { accessorKey: 'name', header: 'Brand Name', cell: ({ row }) => <span className="font-bold">{row.original.name}</span> },
        { accessorKey: 'order', header: 'Sort Rank' },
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
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => { setEditingPartner(row.original); setPreviewLogoUrl(null); setIsAddOpen(true); }}>
                        <Pencil size={14} />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => deleteDocumentNonBlocking(doc(firestore!, 'partners', row.original.id))}>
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
                    <h2 className="text-3xl font-black uppercase tracking-tight">Ecosystem Partners</h2>
                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-[0.2em] mt-1">Manage brand visibility on the homepage</p>
                </div>
                <Button onClick={() => { setEditingPartner(null); setPreviewLogoUrl(null); setIsAddOpen(true); }} className="h-11 px-6 font-black uppercase tracking-widest text-xs shadow-lg shadow-primary/20">
                    <Plus className="mr-2" size={16} /> Register Partner
                </Button>
            </div>

            <Card className="border-none shadow-sm overflow-hidden bg-card">
                <CardContent className="pt-6">
                    <DataTable columns={columns} data={partners?.filter(p => p.id !== '_init') || []} filterColumn="name" />
                </CardContent>
            </Card>

            <Dialog open={isAddOpen} onOpenChange={(open) => { setIsAddOpen(open); if(!open) { setEditingPartner(null); setPreviewLogoUrl(null); } }}>
                <DialogContent className="max-w-md rounded-[2.5rem] p-8 border-none shadow-2xl">
                    <DialogHeader>
                        <DialogTitle className="font-black uppercase tracking-tighter text-xl">{editingPartner ? 'Refine Partner' : 'Onboard Partner'}</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={handleSavePartner} className="space-y-5 pt-4">
                        
                        <div className="flex flex-col items-center py-6 bg-secondary/30 rounded-2xl border border-border/50 shadow-inner relative group">
                            <div className="size-20 rounded-xl overflow-hidden relative border-2 border-primary/20 bg-background p-2">
                                <img src={previewLogoUrl || editingPartner?.logoUrl || ''} alt="" className="w-full h-full object-contain grayscale opacity-60" />
                                {isUploading && <div className="absolute inset-0 bg-black/40 flex items-center justify-center"><Loader2 className="animate-spin text-white" /></div>}
                            </div>
                            <input type="file" id="partner-logo" className="sr-only" onChange={handleLogoSync} accept="image/*" disabled={isUploading} />
                            <Label htmlFor="partner-logo" className="mt-4 px-4 py-2 rounded-xl bg-primary text-white font-black uppercase text-[8px] tracking-widest cursor-pointer hover:bg-red-600 transition-all shadow-lg active:scale-95 flex items-center gap-2">
                                <Camera size={12} /> {isUploading ? 'SYNCING...' : 'SYNC BRAND LOGO'}
                            </Label>
                        </div>

                        <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Brand Name</Label>
                            <Input name="name" defaultValue={editingPartner?.name} required placeholder="e.g. MTN Momo" className="h-12 bg-secondary/50 border-none rounded-xl font-bold" />
                        </div>
                        <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Website Anchor</Label>
                            <div className="relative group">
                                <Input name="websiteUrl" defaultValue={editingPartner?.websiteUrl} placeholder="https://..." className="h-12 bg-secondary/50 border-none rounded-xl font-mono text-xs pl-10" />
                                <LinkIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Sort Index</Label>
                            <Input name="order" type="number" defaultValue={editingPartner?.order || 0} required className="h-12 bg-secondary/50 border-none rounded-xl font-bold" />
                        </div>
                        <DialogFooter className="pt-2">
                            <Button type="submit" className="w-full h-12 font-black uppercase tracking-widest text-xs shadow-lg shadow-primary/20">
                                {editingPartner ? 'Synchronize Identity' : 'Authorize Brand'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}
