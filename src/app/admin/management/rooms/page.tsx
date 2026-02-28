
'use client';

/**
 * @fileOverview Universal Administrative Room Management Terminal.
 * Audits and manages all hospitality asset nodes in the root /rooms collection.
 * Features room creation manifest with hotel hub synchronization and S3 media protocol.
 */

import React, { useState, useEffect, useMemo } from 'react';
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
    Smartphone,
    Plus,
    Camera,
    Loader2,
    X,
    Wifi,
    Wind,
    Tv,
    Coffee,
    Dumbbell,
    CigaretteOff,
    Sparkles,
    Zap,
    Briefcase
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
import { collection, query, orderBy, doc, getDoc, serverTimestamp, addDoc, updateDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { adminUpdateDocument, adminDeleteDocument } from '@/app/admin/admin-actions';
import { cn } from '@/lib/utils';
import Image from 'next/image';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useS3Upload } from '@/hooks/use-s3-upload';

type Room = {
    id: string;
    hotelId: string;
    name: string;
    description: string;
    price1: number;
    price2: number;
    beds: number;
    status: 'available' | 'maintenance' | 'occupied';
    imageUrls: string[];
    updatedAt: any;
};

type HotelNode = {
    id: string;
    name: string;
};

const AMENITY_OPTIONS = [
    { id: 'wifi', label: 'WiFi', icon: Wifi },
    { id: 'ac', label: 'A/C', icon: Wind },
    { id: 'tv', label: 'TV', icon: Tv },
    { id: 'minibar', label: 'Minibar', icon: Coffee },
    { id: 'gym', label: 'Gym', icon: Dumbbell },
    { id: 'nonsmoking', label: 'Non-Smoking', icon: CigaretteOff },
];

const roomSchema = z.object({
  hotelId: z.string().min(1, "Select parent hotel node"),
  name: z.string().min(1, "Room identifier required"),
  description: z.string().min(10, "Brief manifest required"),
  price1: z.coerce.number().min(100, "Min ₣100"),
  price2: z.coerce.number().min(100, "Min ₣100"),
  beds: z.coerce.number().min(1),
  amenities: z.array(z.string()).min(1, "Select at least one amenity"),
});

type RoomFormValue = z.infer<typeof roomSchema>;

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
    const { uploadFile, isUploading } = useS3Upload();
    
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [syncedImages, setSyncedImages] = useState<string[]>([]);

    // 1. Fetch Master Registries
    const roomsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'rooms'), orderBy('updatedAt', 'desc'));
    }, [firestore]);

    const hotelsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'hotels'), orderBy('name', 'asc'));
    }, [firestore]);

    const { data: rooms, isLoading } = useCollection<Room>(roomsQuery);
    const { data: hotels } = useCollection<HotelNode>(hotelsQuery);

    const form = useForm<RoomFormValue>({
        resolver: zodResolver(roomSchema),
        defaultValues: {
            hotelId: '',
            name: '',
            description: '',
            price1: 25000,
            price2: 35000,
            beds: 1,
            amenities: ['wifi'],
        }
    });

    const handleImageSync = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (!files || files.length === 0) return;
        for (let i = 0; i < files.length; i++) {
            const result = await uploadFile(files[i], 'hotels');
            if (result) setSyncedImages(prev => [...prev, result.publicUrl]);
        }
        toast({ title: "Visual Nodes Synced" });
    };

    const onSubmit = async (data: RoomFormValue) => {
        if (!firestore) return;
        if (syncedImages.length === 0) {
            toast({ variant: 'destructive', title: "Media Required", description: "Upload at least one visual node for this asset." });
            return;
        }
        setIsSubmitting(true);
        try {
            const roomData = {
                ...data,
                imageUrls: syncedImages,
                status: 'available',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp()
            };
            const docRef = await addDoc(collection(firestore, 'rooms'), roomData);
            await updateDoc(docRef, { id: docRef.id });
            toast({ title: "Asset Node Deployed", description: `${data.name} is now live in the hospitality grid.` });
            setIsCreateOpen(false);
            setSyncedImages([]);
            form.reset();
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Sync Failure", description: error.message });
        } finally {
            setIsSubmitting(false);
        }
    };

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
                <div className="flex items-center gap-3">
                    <Badge variant="outline" className="hidden md:flex h-12 px-5 rounded-2xl font-black text-[9px] uppercase tracking-[0.3em] bg-background border-primary/20 text-primary">
                        <ShieldCheck size={14} className="mr-2 animate-pulse" /> ADMIN SDK ACTIVE
                    </Badge>
                    <Button onClick={() => setIsCreateOpen(true)} className="h-12 px-8 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/20 gap-3 active:scale-95 transition-all">
                        <Plus size={18} />
                        Register New Asset
                    </Button>
                </div>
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

            {/* Asset Node Initialization Dialog */}
            <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
                <DialogContent className="max-w-md rounded-[3rem] p-0 overflow-hidden border-none shadow-2xl bg-background">
                    <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10">
                        <DialogTitle className="text-2xl font-black uppercase tracking-tighter flex items-center gap-3 text-foreground">
                            <Sparkles className="text-primary size-6 animate-pulse" /> Asset Initialization
                        </DialogTitle>
                        <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">Deploy a new unit to the global hospitality registry.</DialogDescription>
                    </DialogHeader>
                    
                    <div className="p-8">
                        <Form {...form}>
                            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8 max-h-[70vh] overflow-y-auto no-scrollbar px-1">
                                <section className="space-y-4">
                                    <Label className="text-[10px] font-black uppercase tracking-[0.3em] text-primary ml-1">Asset Visualization</Label>
                                    <div className="grid grid-cols-3 gap-4">
                                        {syncedImages.map((url, i) => (
                                            <div key={i} className="aspect-square rounded-2xl relative overflow-hidden border border-border shadow-sm group">
                                                <Image src={url} alt="" fill className="object-cover" unoptimized={url.startsWith('blob:')} />
                                                <button type="button" onClick={() => setSyncedImages(prev => prev.filter(img => img !== url))} className="absolute top-1 right-1 size-6 rounded-lg bg-destructive text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                                    <X size={14} />
                                                </button>
                                            </div>
                                        ))}
                                        <Label className="aspect-square rounded-2xl border-2 border-dashed border-border flex flex-col items-center justify-center gap-2 cursor-pointer hover:bg-secondary transition-all">
                                            <input type="file" className="sr-only" onChange={handleImageSync} accept="image/*" disabled={isUploading} multiple />
                                            {isUploading ? <Loader2 className="animate-spin size-5 text-primary" /> : <Camera size={24} className="text-muted-foreground opacity-40" />}
                                            <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground text-center">Add Node</span>
                                        </Label>
                                    </div>
                                </section>

                                <FormField control={form.control} name="hotelId" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[10px] font-black uppercase opacity-60 ml-1">Parent Hotel Hub</FormLabel>
                                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                                            <FormControl>
                                                <SelectTrigger className="h-14 bg-secondary/50 border-none rounded-2xl font-bold px-6 shadow-inner text-xs uppercase tracking-widest">
                                                    <SelectValue placeholder="Identify Hospitality Node" />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent className="rounded-2xl border-border/50 shadow-2xl">
                                                {hotels?.filter(h => h.id !== '_init').map(h => (
                                                    <SelectItem key={h.id} value={h.id} className="py-3 font-bold uppercase text-[10px] tracking-widest">{h.name}</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                        <FormMessage />
                                    </FormItem>
                                )} />

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <FormField control={form.control} name="name" render={({ field }) => (
                                        <FormItem>
                                            <FormLabel className="text-[10px] font-black uppercase opacity-60 ml-1">Room identifier</FormLabel>
                                            <FormControl><Input className="h-14 bg-secondary/50 border-none rounded-2xl font-bold px-6 shadow-inner" placeholder="Suite A1" {...field} /></FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )} />
                                    <FormField control={form.control} name="beds" render={({ field }) => (
                                        <FormItem>
                                            <FormLabel className="text-[10px] font-black uppercase opacity-60 ml-1">Bed Manifest</FormLabel>
                                            <FormControl><Input type="number" className="h-14 bg-secondary/50 border-none rounded-2xl font-black px-6 shadow-inner" {...field} /></FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )} />
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <FormField control={form.control} name="price1" render={({ field }) => (
                                        <FormItem>
                                            <FormLabel className="text-[10px] font-black uppercase opacity-60 ml-1">Fare (1 Pax) ₣</FormLabel>
                                            <FormControl><Input type="number" className="h-14 bg-secondary/50 border-none rounded-2xl font-black text-primary px-6 shadow-inner" {...field} /></FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )} />
                                    <FormField control={form.control} name="price2" render={({ field }) => (
                                        <FormItem>
                                            <FormLabel className="text-[10px] font-black uppercase opacity-60 ml-1">Fare (2 Pax) ₣</FormLabel>
                                            <FormControl><Input type="number" className="h-14 bg-secondary/50 border-none rounded-2xl font-black text-primary px-6 shadow-inner" {...field} /></FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )} />
                                </div>

                                <div className="space-y-4">
                                    <Label className="text-[10px] font-black uppercase tracking-[0.3em] text-primary ml-1">Amenity Registry</Label>
                                    <div className="grid grid-cols-2 gap-3">
                                        {AMENITY_OPTIONS.map(opt => (
                                            <label key={opt.id} className="flex items-center gap-3 p-4 rounded-2xl bg-card border border-border/50 cursor-pointer hover:border-primary/30 transition-all group">
                                                <Checkbox 
                                                    checked={form.watch('amenities').includes(opt.id)}
                                                    onCheckedChange={(checked) => {
                                                        const curr = form.getValues('amenities');
                                                        if (checked) form.setValue('amenities', [...curr, opt.id]);
                                                        else form.setValue('amenities', curr.filter((id: string) => id !== opt.id));
                                                    }}
                                                />
                                                <opt.icon size={14} className="text-primary opacity-40 group-hover:opacity-100" />
                                                <span className="text-[9px] font-black uppercase tracking-widest">{opt.label}</span>
                                            </label>
                                        ))}
                                    </div>
                                </div>

                                <FormField control={form.control} name="description" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[10px] font-black uppercase opacity-60 ml-1">Unit Description</FormLabel>
                                        <FormControl><Textarea className="bg-secondary/50 border-none rounded-2xl font-medium p-6 shadow-inner resize-none leading-relaxed" rows={4} placeholder="Describe the room environment..." {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />

                                <Button type="submit" disabled={isSubmitting || isUploading} className="w-full h-16 rounded-[1.5rem] bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] text-[11px] shadow-xl shadow-primary/20 transition-all group">
                                    {isSubmitting ? <Loader2 className="animate-spin mr-2" /> : <Zap size={16} className="mr-2 group-hover:scale-110 transition-transform" />}
                                    Commit Asset Deployment
                                </Button>
                            </form>
                        </Form>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
