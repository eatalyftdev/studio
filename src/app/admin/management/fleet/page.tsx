
'use client';

/**
 * @fileOverview High-Authority Fleet Audit Terminal.
 * Administrator-level oversight for all transport agency assets.
 * Synchronizes with the /fleet root collection via Admin SDK.
 * Utilizes collectionGroup('assets') for global searching.
 */

import React, { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collectionGroup, query, orderBy, doc, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { DataTable } from '../users/data-table';
import { ColumnDef } from '@tanstack/react-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { 
    Bus, 
    ShieldCheck, 
    CheckCircle2, 
    XCircle, 
    Activity, 
    Clock, 
    Building2,
    Eye,
    ChevronRight,
    Search,
    Filter,
    ShieldAlert
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { adminUpdateDocument, adminDeleteDocument } from '../../admin-actions';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import Image from 'next/image';

type FleetAsset = {
    id: string;
    firstName: string; // Model
    agencyId: string;
    photoUrl?: string;
    status: string;
    vehicleDetails: {
        model: string;
        licensePlate: string;
        type: string;
        seater: number;
        year?: string;
    };
    createdAt: any;
};

const AgencyDisplay = ({ agencyId }: { agencyId: string }) => {
    const firestore = useFirestore();
    const [name, setName] = useState('...');

    React.useEffect(() => {
        if (!firestore || !agencyId) return;
        getDoc(doc(firestore, 'agencies', agencyId)).then(snap => {
            if (snap.exists()) setName(snap.data().name);
            else setName('Unknown Hub');
        });
    }, [firestore, agencyId]);

    return (
        <div className="flex items-center gap-2">
            <Building2 size={12} className="text-primary opacity-40" />
            <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground truncate max-w-[120px]">{name}</span>
        </div>
    );
};

export default function AdminFleetAuditPage() {
    const firestore = useFirestore();
    const { toast } = useToast();
    const [selectedAsset, setSelectedAsset] = useState<FleetAsset | null>(null);
    const [isAuditOpen, setIsAuditOpen] = useState(false);

    // Fetch all assets across all agencies via CollectionGroup
    const fleetQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collectionGroup(firestore, 'assets'), orderBy('createdAt', 'desc'));
    }, [firestore]);

    const { data: assets, isLoading } = useCollection<FleetAsset>(fleetQuery);

    const handleAction = async (asset: FleetAsset, status: string) => {
        if (!firestore) return;
        try {
            // Path structure: fleet/{agencyId}/assets/{assetId}
            const assetRefPath = `fleet/${asset.agencyId}/assets/${asset.id}`;
            await adminUpdateDocument(assetRefPath.split('/')[0], asset.id, { status, updatedAt: new Date() });
            toast({ title: "Node Protocol Updated", description: `Asset set to ${status.toUpperCase()}.` });
            setIsAuditOpen(false);
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Sync failure", description: error.message });
        }
    };

    const columns: ColumnDef<FleetAsset>[] = [
        {
            accessorKey: 'photoUrl',
            header: 'Visual Node',
            cell: ({ row }) => (
                <div className="size-12 rounded-xl bg-secondary overflow-hidden border border-border/50 relative shadow-inner">
                    {row.original.photoUrl ? (
                        <Image src={row.original.photoUrl} alt="" fill className="object-cover" sizes="48px" unoptimized />
                    ) : (
                        <div className="w-full h-full flex items-center justify-center text-muted-foreground opacity-20"><Bus size={20} /></div>
                    )}
                </div>
            )
        },
        {
            accessorKey: 'vehicleDetails.licensePlate',
            header: 'Plate ID',
            cell: ({ row }) => (
                <span className="font-mono text-[10px] font-black uppercase text-primary tracking-widest">
                    {row.original.vehicleDetails.licensePlate}
                </span>
            )
        },
        {
            accessorKey: 'vehicleDetails.model',
            header: 'Model manifest',
            cell: ({ row }) => (
                <div className="flex flex-col">
                    <span className="font-black text-sm uppercase tracking-tighter text-foreground">{row.original.vehicleDetails.model}</span>
                    <AgencyDisplay agencyId={row.original.agencyId} />
                </div>
            )
        },
        {
            accessorKey: 'status',
            header: 'Audit State',
            cell: ({ row }) => {
                const s = row.original.status || 'pending_verification';
                const colors: Record<string, string> = {
                    available: 'bg-green-500/10 text-green-500 border-green-500/20',
                    pending_verification: 'bg-orange-500/10 text-orange-500 border-orange-500/20',
                    maintenance: 'bg-destructive/10 text-destructive border-destructive/20',
                    occupied: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
                };
                return (
                    <Badge variant="outline" className={cn("capitalize h-5 text-[8px] font-black px-2 tracking-widest", colors[s])}>
                        {s.replace('_', ' ')}
                    </Badge>
                );
            }
        },
        {
            id: 'actions',
            cell: ({ row }) => (
                <div className="flex justify-end">
                    <Button variant="ghost" size="icon" className="rounded-xl hover:bg-secondary" onClick={() => { setSelectedAsset(row.original); setIsAuditOpen(true); }}>
                        <ChevronRight size={18} />
                    </Button>
                </div>
            )
        }
    ];

    const filteredAssets = assets?.filter(a => a.id !== '_init') || [];

    return (
        <div className="w-full space-y-10 animate-in fade-in duration-1000">
            <header className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                <div className="flex items-center gap-4">
                    <div className="size-14 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-xl border border-primary/10">
                        <Bus size={28} />
                    </div>
                    <div>
                        <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground">Fleet Audit</h2>
                        <p className="text-xs font-bold uppercase tracking-widest mt-1 opacity-60">Global Transport Registry Oversight</p>
                    </div>
                </div>
                <Badge variant="outline" className="h-12 px-5 rounded-2xl font-black text-[9px] uppercase tracking-[0.3em] bg-background border-primary/20 text-primary">
                    <ShieldCheck size={14} className="mr-2 animate-pulse" /> ADMIN SDK ACTIVE
                </Badge>
            </header>

            <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2.5rem]">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6 px-8 flex flex-row items-center justify-between">
                    <div>
                        <CardTitle className="text-xl font-black uppercase tracking-tight">Vehicle Registry</CardTitle>
                        <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Audit across all synchronized agencies</CardDescription>
                    </div>
                    <div className="size-10 rounded-xl bg-background flex items-center justify-center border border-border/50 shadow-inner">
                        <Activity className="size-5 text-primary animate-pulse" />
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    {isLoading ? <div className="p-20 flex justify-center"><LoadingSpinner /></div> : (
                        <div className="overflow-x-auto no-scrollbar">
                            <DataTable columns={columns} data={filteredAssets} filterColumn="vehicleDetails_licensePlate" />
                        </div>
                    )}
                </CardContent>
            </Card>

            <Dialog open={isAuditOpen} onOpenChange={setIsAuditOpen}>
                <DialogContent className="max-w-2xl rounded-[3rem] p-0 overflow-hidden border-none shadow-2xl bg-background">
                    <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10">
                        <DialogTitle className="text-2xl font-black uppercase tracking-tighter flex items-center gap-3 text-foreground">
                            <ShieldAlert className="text-primary size-6 animate-pulse" /> Asset Audit manifest
                        </DialogTitle>
                        <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">Verify technical parameters before grid activation.</DialogDescription>
                    </DialogHeader>
                    
                    <div className="p-8 space-y-10">
                        {selectedAsset && (
                            <>
                                <div className="aspect-video relative rounded-[2rem] overflow-hidden border border-border/50 shadow-inner group">
                                    <Image src={selectedAsset.photoUrl || "https://picsum.photos/seed/bus/800/450"} alt="" fill className="object-cover transition-transform duration-[3000ms] group-hover:scale-110" />
                                    <div className="absolute bottom-6 left-6 right-6">
                                        <Badge className="bg-background/90 backdrop-blur-md text-foreground border-none font-black text-[10px] uppercase tracking-widest px-4 h-8 shadow-2xl">
                                            PLATE: {selectedAsset.vehicleDetails.licensePlate}
                                        </Badge>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                                    <div className="flex flex-col gap-1">
                                        <span className="text-[8px] font-black uppercase text-muted-foreground tracking-widest">Model node</span>
                                        <p className="text-sm font-black uppercase truncate">{selectedAsset.vehicleDetails.model}</p>
                                    </div>
                                    <div className="flex flex-col gap-1">
                                        <span className="text-[8px] font-black uppercase text-muted-foreground tracking-widest">Capacity</span>
                                        <p className="text-sm font-black uppercase">{selectedAsset.vehicleDetails.seater} Seats</p>
                                    </div>
                                    <div className="flex flex-col gap-1">
                                        <span className="text-[8px] font-black uppercase text-muted-foreground tracking-widest">Vector Year</span>
                                        <p className="text-sm font-black uppercase">{selectedAsset.vehicleDetails.year || 'N/A'}</p>
                                    </div>
                                    <div className="flex flex-col gap-1">
                                        <span className="text-[8px] font-black uppercase text-muted-foreground tracking-widest">Audit State</span>
                                        <Badge variant="outline" className="w-fit h-5 text-[8px] font-black uppercase">{selectedAsset.status}</Badge>
                                    </div>
                                </div>

                                <div className="flex gap-4">
                                    <Button 
                                        variant="outline" 
                                        className="flex-1 h-16 rounded-2xl border-destructive/20 bg-destructive/5 text-destructive font-black uppercase tracking-widest text-[10px] hover:bg-destructive hover:text-white transition-all shadow-sm"
                                        onClick={() => handleAction(selectedAsset, 'maintenance')}
                                    >
                                        Mark Inactive
                                    </Button>
                                    <Button 
                                        className="flex-[2] h-16 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/20 gap-3 transition-all active:scale-[0.98]"
                                        onClick={() => handleAction(selectedAsset, 'available')}
                                    >
                                        <CheckCircle2 size={18} /> Synchronize Authorization
                                    </Button>
                                </div>
                            </>
                        )}
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
