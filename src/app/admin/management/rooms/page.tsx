
'use client';

/**
 * @fileOverview Universal Administrative Room Management Terminal.
 * Audits all hospitality asset nodes in the root /rooms collection.
 * Synchronized with the EataSync high-fidelity identity registry.
 */

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { 
    MoreHorizontal, 
    BedDouble, 
    ShieldCheck, 
    CheckCircle2, 
    XCircle, 
    Activity, 
    Search, 
    Building,
    Trash2,
    Eye,
    ChevronRight,
    MapPin,
    Smartphone
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Badge } from '@/components/ui/badge';
import { DataTable } from '../users/data-table';
import { useToast } from '@/hooks/use-toast';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, doc, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { adminUpdateDocument, adminDeleteDocument } from '@/app/admin/admin-actions';
import { cn } from '@/lib/utils';
import Image from 'next/image';

type Room = {
    id: string;
    hotelId: string;
    name: string;
    description: string;
    price1: number;
    beds: number;
    status: 'available' | 'maintenance' | 'occupied';
    imageUrls: string[];
    updatedAt: any;
};

const HotelIdentityNode = ({ hotelId }: { hotelId: string }) => {
    const firestore = useFirestore();
    const [name, setName] = useState('...');

    useEffect(() => {
        if (!firestore || !hotelId) return;
        getDoc(doc(firestore, 'hotels', hotelId)).then(snap => {
            if (snap.exists()) setName(snap.data().name);
            else setName('Unknown Hub');
        });
    }, [firestore, hotelId]);

    return (
        <div className="flex items-center gap-2">
            <Building size={12} className="text-primary opacity-40" />
            <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground truncate max-w-[150px]">{name}</span>
        </div>
    );
};

export default function AdminRoomManagementPage() {
    const firestore = useFirestore();
    const { toast } = useToast();

    // Fetch all rooms globally from the root collection
    const roomsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'rooms'), orderBy('updatedAt', 'desc'));
    }, [firestore]);

    const { data: rooms, isLoading } = useCollection<Room>(roomsQuery);

    const handleStatusUpdate = async (roomId: string, status: string) => {
        const result = await adminUpdateDocument('rooms', roomId, { status, updatedAt: new Date() });
        if (result.success) {
            toast({ title: "Node Synchronized", description: `Room status updated to ${status.toUpperCase()}.` });
        }
    };

    const handleDelete = async (room: Room) => {
        if (!confirm(`Execute terminal purge for ${room.name}? This action is immutable.`)) return;
        const result = await adminDeleteDocument('rooms', room.id);
        if (result.success) {
            toast({ title: "Asset Node Erased", description: "Manifest successfully purged from the grid." });
        }
    };

    const columns: ColumnDef<Room>[] = [
        {
            accessorKey: 'visual',
            header: 'Visual Node',
            cell: ({ row }) => (
                <div className="size-12 rounded-xl bg-secondary overflow-hidden border border-border/50 relative shadow-inner">
                    {row.original.imageUrls?.[0] ? (
                        <Image src={row.original.imageUrls[0]} alt="" fill className="object-cover" sizes="48px" unoptimized />
                    ) : (
                        <div className="w-full h-full flex items-center justify-center text-muted-foreground opacity-20"><BedDouble size={20} /></div>
                    )}
                </div>
            )
        },
        {
            accessorKey: 'name',
            header: 'Room Manifest',
            cell: ({ row }) => (
                <div className="flex flex-col">
                    <span className="font-black text-sm uppercase tracking-tighter text-foreground">{row.original.name}</span>
                    <HotelIdentityNode hotelId={row.original.hotelId} />
                </div>
            )
        },
        {
            accessorKey: 'price1',
            header: 'Settlement',
            cell: ({ row }) => (
                <div className="flex flex-col">
                    <span className="font-black text-primary">₣{row.original.price1.toLocaleString()}</span>
                    <span className="text-[8px] font-bold text-muted-foreground uppercase opacity-60">Base Fare</span>
                </div>
            )
        },
        {
            accessorKey: 'beds',
            header: 'Capacity',
            cell: ({ row }) => <Badge variant="secondary" className="text-[8px] h-4 font-black uppercase px-1.5">{row.original.beds} BEDS</Badge>
        },
        {
            accessorKey: 'status',
            header: 'Audit State',
            cell: ({ row }) => {
                const s = row.original.status || 'available';
                const colors: Record<string, string> = {
                    available: 'bg-green-500/10 text-green-500 border-green-500/20',
                    maintenance: 'bg-destructive/10 text-destructive border-destructive/20',
                    occupied: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
                };
                return (
                    <Badge variant="outline" className={cn("capitalize h-5 text-[8px] font-black px-2 tracking-widest", colors[s])}>
                        {s}
                    </Badge>
                );
            }
        },
        {
            id: 'actions',
            cell: ({ row }) => (
                <div className="flex justify-end">
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="rounded-xl hover:bg-secondary"><MoreHorizontal size={18} /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56 rounded-xl p-2 shadow-2xl">
                            <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-widest opacity-60">Audit Override</DropdownMenuLabel>
                            <DropdownMenuItem onSelect={() => handleStatusUpdate(row.original.id, 'available')} className="text-green-500 font-bold gap-3 py-3 rounded-xl cursor-pointer">
                                <CheckCircle2 size={16} /> Mark Available
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => handleStatusUpdate(row.original.id, 'maintenance')} className="text-destructive font-bold gap-3 py-3 rounded-xl cursor-pointer">
                                <XCircle size={16} /> Lock Unit
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onSelect={() => handleDelete(row.original)} className="text-muted-foreground opacity-40 gap-3 py-3 rounded-xl cursor-pointer">
                                <Trash2 size={16} /> Execute Purge
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            )
        }
    ];

    const filteredRooms = rooms?.filter(r => r.id !== '_init') || [];

    return (
        <div className="w-full space-y-10 animate-in fade-in duration-1000">
            <header className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                <div className="flex items-center gap-4">
                    <div className="size-14 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-xl border border-primary/10">
                        <BedDouble size={28} />
                    </div>
                    <div>
                        <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground">Room Registry</h2>
                        <p className="text-xs font-bold uppercase tracking-widest mt-1 opacity-60">Global Hospitality Asset Governance</p>
                    </div>
                </div>
                <Badge variant="outline" className="h-12 px-5 rounded-2xl font-black text-[9px] uppercase tracking-[0.3em] bg-background border-primary/20 text-primary">
                    <ShieldCheck size={14} className="mr-2 animate-pulse" /> ADMIN SDK ACTIVE
                </Badge>
            </header>

            <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2.5rem]">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6 px-8 flex flex-row items-center justify-between">
                    <div>
                        <CardTitle className="text-xl font-black uppercase tracking-tight">Active Inventory</CardTitle>
                        <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Audit across all hospitality hubs</CardDescription>
                    </div>
                    <div className="size-10 rounded-xl bg-background flex items-center justify-center border border-border/50 shadow-inner">
                        <Activity className="size-5 text-primary animate-pulse" />
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    {isLoading ? <div className="p-20 flex justify-center"><LoadingSpinner /></div> : (
                        <div className="overflow-x-auto no-scrollbar">
                            <DataTable columns={columns} data={filteredRooms} filterColumn="name" />
                        </div>
                    )}
                </CardContent>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 flex flex-col gap-4">
                    <div className="size-12 rounded-2xl bg-secondary flex items-center justify-center text-foreground shadow-sm border border-border/50"><Smartphone size={24}/></div>
                    <h4 className="font-black text-sm uppercase tracking-tighter text-foreground">Mobile Handshake</h4>
                    <p className="text-[10px] font-medium text-muted-foreground leading-relaxed uppercase tracking-widest opacity-60">
                        Room availability is synchronized instantly with the user discovery hub. Ensure maintenance nodes are correctly flagged.
                    </p>
                </div>
                <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 flex flex-col gap-4">
                    <div className="size-12 rounded-2xl bg-secondary flex items-center justify-center text-foreground shadow-sm border border-border/50"><MapPin size={24}/></div>
                    <h4 className="font-black text-sm uppercase tracking-tighter text-foreground">Geospatial Mapping</h4>
                    <p className="text-[10px] font-medium text-muted-foreground leading-relaxed uppercase tracking-widest opacity-60">
                        Assets are automatically mapped to their parent hotel's verified GPS node. Proximity searches rely on this relationship.
                    </p>
                </div>
                <div className="p-8 rounded-[2.5rem] bg-primary/5 border border-primary/10 flex flex-col gap-4">
                    <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shadow-sm border border-primary/10"><ShieldCheck size={24}/></div>
                    <h4 className="font-black text-sm uppercase tracking-tighter text-primary">Registry Guard</h4>
                    <p className="text-[10px] font-black text-primary leading-relaxed uppercase tracking-widest opacity-60">
                        Admin Protocol Node AM-04 is monitoring all room nodes for data integrity and high-fidelity media synchronization.
                    </p>
                </div>
            </div>
        </div>
    );
}
