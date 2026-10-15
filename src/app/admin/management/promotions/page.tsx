'use client';

import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, doc, serverTimestamp, Timestamp } from 'firebase/firestore';
import { setDocumentNonBlocking, addDocumentNonBlocking, deleteDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import { Tag, Plus, Pencil, Trash, Percent, Calendar, Star } from 'lucide-react';
import { DataTable } from '../users/data-table';
import { ColumnDef } from '@tanstack/react-table';
import { Badge } from '@/components/ui/badge';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AdsTab } from './ads-tab';

type PromoCode = {
  id: string;
  code: string;
  name: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  maxUses?: number;
  usedCount: number;
  isActive: boolean;
  applicableServices: string[];
  validUntil?: any;
  creatorId?: string;
  maximumDiscountAmount?: number;
  maxUsesPerUser?: number;
  minimumOrderAmount?: number;
  showInFeed?: boolean;
  audience?: { roles?: string[]; countries?: string[]; services?: string[]; newUsersOnly?: boolean; newUserDays?: number };
};

type Influencer = {
    id: string;
    name: string;
};

const SERVICES = ['Rides', 'Food', 'Parcels', 'Bus', 'Rentals', 'Subscriptions', 'Top-Ups'];

export default function AdminPromoManager() {
    const firestore = useFirestore();
    const { toast } = useToast();
    const [isAddOpen, setIsAddOpen] = useState(false);
    const [editingPromo, setEditingPromo] = useState<PromoCode | null>(null);

    const promoQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'promo_codes'), orderBy('createdAt', 'desc'));
    }, [firestore]);

    const influencersQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'influencers'));
    }, [firestore]);

    const { data: promos, isLoading } = useCollection<PromoCode>(promoQuery);
    const { data: influencers } = useCollection<Influencer>(influencersQuery);

    const handleSavePromo = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!firestore) return;
        
        const formData = new FormData(e.currentTarget);
        const code = (formData.get('code') as string).toUpperCase();
        
        const selectedServices = SERVICES.filter(s => formData.get(`service-${s}`) === 'on');
        const creatorIdValue = formData.get('creatorId');

        const data = {
            code,
            name: formData.get('name') as string,
            discountType: formData.get('discountType') as string,
            discountValue: Number(formData.get('discountValue')),
            maxUses: Number(formData.get('maxUses')) || null,
            maxUsesPerUser: Number(formData.get('maxUsesPerUser')) || 1,
            isActive: true,
            showInFeed: formData.get('showInFeed') === 'on',
            audience: {
                roles: String(formData.get('audRoles') || '').split(',').map(s => s.trim()).filter(Boolean),
                countries: String(formData.get('audCountries') || '').split(',').map(s => s.trim()).filter(Boolean),
                services: selectedServices,
                newUsersOnly: formData.get('audNewUsers') === 'on',
                newUserDays: Number(formData.get('audNewUserDays')) || 30,
            },
            applicableServices: selectedServices,
            creatorId: (creatorIdValue === 'none' || !creatorIdValue) ? null : creatorIdValue,
            minimumOrderAmount: Number(formData.get('minOrder')) || 0,
            maximumDiscountAmount: Number(formData.get('maxDiscount')) || null,
            validUntil: formData.get('validUntil') ? Timestamp.fromDate(new Date(formData.get('validUntil') as string)) : null,
            updatedAt: serverTimestamp(),
        };

        if (editingPromo) {
            const promoRef = doc(firestore, 'promo_codes', editingPromo.id);
            setDocumentNonBlocking(promoRef, data, { merge: true });
            toast({ title: 'Campaign Updated' });
        } else {
            const promoCol = collection(firestore, 'promo_codes');
            addDocumentNonBlocking(promoCol, { ...data, usedCount: 0, createdAt: serverTimestamp() }).then(docRef => {
                if (docRef) setDocumentNonBlocking(docRef, { id: docRef.id }, { merge: true });
            });
            toast({ title: 'Promo Broadcast Live' });
        }
        setIsAddOpen(false);
        setEditingPromo(null);
    };

    const toggleStatus = (promo: PromoCode) => {
        if (!firestore) return;
        const promoRef = doc(firestore, 'promo_codes', promo.id);
        setDocumentNonBlocking(promoRef, { isActive: !promo.isActive }, { merge: true });
        toast({ title: 'Status Toggled', description: `${promo.code} is now ${!promo.isActive ? 'Active' : 'Inactive'}` });
    };

    const columns: ColumnDef<PromoCode>[] = [
        { 
            accessorKey: 'code', 
            header: 'Promo Code',
            cell: ({ row }) => <span className="font-mono font-black text-primary text-sm">#{row.original.code}</span>
        },
        { 
            accessorKey: 'name', 
            header: 'Campaign',
            cell: ({ row }) => (
                <div className="flex flex-col">
                    <span className="font-bold">{row.original.name}</span>
                    {row.original.creatorId && <span className="text-[8px] font-black text-amber-600 uppercase tracking-widest flex items-center gap-1"><Star size={8} className="fill-current"/> Influencer Code</span>}
                </div>
            )
        },
        { 
            accessorKey: 'discount', 
            header: 'Value',
            cell: ({ row }) => (
                <span className="font-bold">
                    {row.original.discountType === 'percentage' ? `${row.original.discountValue}%` : `₣${row.original.discountValue}`}
                </span>
            )
        },
        { 
            accessorKey: 'usage', 
            header: 'Usage',
            cell: ({ row }) => (
                <div className="flex flex-col">
                    <span className="text-xs font-bold">{row.original.usedCount} / {row.original.maxUses || '∞'}</span>
                    <div className="w-20 h-1 bg-secondary rounded-full mt-1 overflow-hidden">
                        <div className="h-full bg-primary" style={{ width: `${row.original.maxUses ? (row.original.usedCount / row.original.maxUses) * 100 : 0}%` }}></div>
                    </div>
                </div>
            )
        },
        { 
            accessorKey: 'isActive', 
            header: 'Status',
            cell: ({ row }) => (
                <Badge variant={row.original.isActive ? 'default' : 'secondary'} className="uppercase text-[9px] font-black cursor-pointer" onClick={() => toggleStatus(row.original)}>
                    {row.original.isActive ? 'Active' : 'Paused'}
                </Badge>
            )
        },
        {
            id: 'actions',
            cell: ({ row }) => (
                <div className="flex justify-end gap-2">
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => { setEditingPromo(row.original); setIsAddOpen(true); }}>
                        <Pencil size={14} />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => deleteDocumentNonBlocking(doc(firestore!, 'promo_codes', row.original.id))}>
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
                    <h2 className="text-3xl font-black uppercase tracking-tight">Growth Center</h2>
                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-[0.2em] mt-1">Manage ecosystem rewards and discounts</p>
                </div>
                <Button onClick={() => { setEditingPromo(null); setIsAddOpen(true); }} className="h-11 px-6 font-black uppercase tracking-widest text-xs shadow-lg shadow-primary/20">
                    <Plus className="mr-2" size={16} /> New Campaign
                </Button>
            </div>

            <Tabs defaultValue="codes" className="space-y-4">
                <TabsList className="grid w-full max-w-md grid-cols-2">
                    <TabsTrigger value="codes">Promo codes</TabsTrigger>
                    <TabsTrigger value="ads">Ads</TabsTrigger>
                </TabsList>
                <TabsContent value="codes">
                    <Card className="border-none shadow-sm overflow-hidden bg-card">
                        <CardContent className="pt-6">
                            <DataTable columns={columns} data={promos?.filter(p => p.id !== '_init') || []} filterColumn="code" />
                        </CardContent>
                    </Card>
                </TabsContent>
                <TabsContent value="ads">
                    <AdsTab />
                </TabsContent>
            </Tabs>

            <Dialog open={isAddOpen} onOpenChange={(open) => { setIsAddOpen(open); if(!open) setEditingPromo(null); }}>
                <DialogContent className="max-w-2xl rounded-2xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="font-black uppercase tracking-tighter text-xl">{editingPromo ? 'Refine Rewards' : 'Launch New Campaign'}</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={handleSavePromo} className="space-y-5 pt-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Promo Code (Unique)</Label>
                                <Input name="code" defaultValue={editingPromo?.code} required placeholder="E.g. SUMMER50" className="h-12 bg-secondary/50 border-none rounded-xl font-black uppercase" />
                            </div>
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Campaign Name</Label>
                                <Input name="name" defaultValue={editingPromo?.name} required className="h-12 bg-secondary/50 border-none rounded-xl font-bold" />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Influencer Attribution (Optional)</Label>
                            <Select name="creatorId" defaultValue={editingPromo?.creatorId || 'none'}>
                                <SelectTrigger className="h-12 bg-secondary/50 border-none rounded-xl font-bold">
                                    <SelectValue placeholder="No Attribution (System Code)" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="none">System Managed (Global)</SelectItem>
                                    {influencers?.filter(i => i.id !== '_init').map(influencer => (
                                        <SelectItem key={influencer.id} value={influencer.id}>{influencer.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Type</Label>
                                <Select name="discountType" defaultValue={editingPromo?.discountType || 'percentage'}>
                                    <SelectTrigger className="h-12 bg-secondary/50 border-none rounded-xl font-bold">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="percentage">Percentage (%)</SelectItem>
                                        <SelectItem value="fixed">Fixed Amount (₣)</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Value</Label>
                                <Input name="discountValue" type="number" defaultValue={editingPromo?.discountValue} required className="h-12 bg-secondary/50 border-none rounded-xl font-bold" />
                            </div>
                             <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Max Discount (Cap)</Label>
                                <Input name="maxDiscount" type="number" defaultValue={editingPromo?.maximumDiscountAmount || undefined} placeholder="None" className="h-12 bg-secondary/50 border-none rounded-xl font-bold" />
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Global Limit</Label>
                                <Input name="maxUses" type="number" defaultValue={editingPromo?.maxUses} placeholder="Unlimited" className="h-12 bg-secondary/50 border-none rounded-xl font-bold" />
                            </div>
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Per User Limit</Label>
                                <Input name="maxUsesPerUser" type="number" defaultValue={editingPromo?.maxUsesPerUser || 1} required className="h-12 bg-secondary/50 border-none rounded-xl font-bold" />
                            </div>
                             <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Min Order</Label>
                                <Input name="minOrder" type="number" defaultValue={editingPromo?.minimumOrderAmount || 0} className="h-12 bg-secondary/50 border-none rounded-xl font-bold" />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Valid Until (Expiry)</Label>
                            <Input name="validUntil" type="datetime-local" className="h-12 bg-secondary/50 border-none rounded-xl font-bold" />
                        </div>

                        <div className="space-y-3 rounded-2xl border border-border/60 bg-secondary/20 p-4">
                            <label className="flex cursor-pointer items-center gap-3">
                                <Checkbox name="showInFeed" defaultChecked={editingPromo?.showInFeed ?? false} />
                                <span>
                                    <span className="block text-xs font-black uppercase tracking-widest">Show in dashboard feed</span>
                                    <span className="block text-[10px] font-medium normal-case tracking-normal text-muted-foreground">Off by default. Never enable for creator, influencer, staff or personal codes.</span>
                                </span>
                            </label>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Audience roles (comma)</Label>
                                    <Input name="audRoles" defaultValue={editingPromo?.audience?.roles?.join(', ')} placeholder="customer, vendor" className="h-12 bg-secondary/50 border-none rounded-xl font-bold" />
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Audience countries (comma)</Label>
                                    <Input name="audCountries" defaultValue={editingPromo?.audience?.countries?.join(', ')} placeholder="CM" className="h-12 bg-secondary/50 border-none rounded-xl font-bold" />
                                </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-4">
                                <label className="flex cursor-pointer items-center gap-2 text-xs font-bold">
                                    <Checkbox name="audNewUsers" defaultChecked={editingPromo?.audience?.newUsersOnly ?? false} /> New users only
                                </label>
                                <div className="flex items-center gap-2">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Within days</Label>
                                    <Input name="audNewUserDays" type="number" min={1} max={365} defaultValue={editingPromo?.audience?.newUserDays ?? 30} className="h-10 w-24 bg-secondary/50 border-none rounded-xl font-bold" />
                                </div>
                            </div>
                        </div>

                        <div className="space-y-3">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Applicable Services</Label>
                            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                                {SERVICES.map(service => (
                                    <label key={service} className="flex items-center gap-3 p-3 rounded-xl bg-secondary/30 border border-border/10 cursor-pointer hover:bg-secondary/50 transition-colors">
                                        <Checkbox name={`service-${service}`} defaultChecked={editingPromo?.applicableServices.includes(service)} />
                                        <span className="text-xs font-bold uppercase">{service}</span>
                                    </label>
                                ))}
                            </div>
                        </div>

                        <DialogFooter className="pt-4">
                            <Button type="submit" className="w-full h-14 font-black uppercase tracking-widest text-sm shadow-xl shadow-primary/20">
                                {editingPromo ? 'Synchronize Campaign' : 'Deploy Global Discount'}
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
