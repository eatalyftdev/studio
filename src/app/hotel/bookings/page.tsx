'use client';

/**
 * @fileOverview Redefined Hospitality Mission Control.
 * High-fidelity terminal for Hotel Managers to audit guest manifests 
 * and synchronize room inventory broadcasting in real-time.
 */

import React, { useState, useMemo, useEffect } from 'react';
import { useUser, useCollection, useFirestore, useMemoFirebase, useDoc } from '@/firebase';
import { collection, query, where, orderBy, doc, getDoc, serverTimestamp, updateDoc, addDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { 
    Calendar, 
    Users, 
    Clock, 
    CheckCircle2, 
    XCircle, 
    Search, 
    ArrowRight,
    Activity,
    ShieldCheck,
    Receipt,
    MoreVertical,
    User,
    BedDouble,
    Plus,
    Zap,
    LayoutGrid,
    Sparkles,
    Edit,
    Trash2,
    Wifi,
    Wind,
    Tv,
    Coffee,
    Dumbbell,
    CigaretteOff,
    Camera,
    Loader2,
    Key,
    Smartphone,
    Lock,
    X
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useToast } from '@/hooks/use-toast';
import { adminUpdateDocument } from '@/app/admin/admin-actions';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Checkbox } from '@/components/ui/checkbox';
import { useS3Upload } from '@/hooks/use-s3-upload';
import Image from 'next/image';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

const AMENITIES = [
    { id: 'wifi', label: 'WiFi', icon: Wifi },
    { id: 'ac', label: 'A/C', icon: Wind },
    { id: 'tv', label: 'Smart TV', icon: Tv },
    { id: 'minibar', label: 'Mini Bar', icon: Coffee },
    { id: 'service', label: 'Service', icon: Activity },
    { id: 'gym', label: 'Gym', icon: Dumbbell },
];

type Booking = {
    id: string;
    userId: string;
    hotelId: string;
    hotelName: string;
    totalAmount: number;
    status: 'booked' | 'checked_in' | 'completed' | 'cancelled';
    checkIn: any;
    checkOut: any;
    createdAt: any;
};

type Room = {
    id: string;
    hotelId: string;
    name: string;
    description: string;
    price1: number;
    price2: number;
    beds: number;
    amenities: string[];
    accessType: 'card' | 'key' | 'digital' | 'code';
    imageUrls: string[];
    status: 'available' | 'maintenance' | 'occupied';
    updatedAt: any;
};

const roomSchema = z.object({
  name: z.string().min(1, "Room identifier is required"),
  description: z.string().min(10, "Provide a brief manifest"),
  price1: z.coerce.number().min(100, "Min settlement ₣100"),
  price2: z.coerce.number().min(100, "Min settlement ₣100"),
  beds: z.coerce.number().min(1),
  accessType: z.enum(['card', 'key', 'digital', 'code']),
  amenities: z.array(z.string()).min(1, "Select at least one amenity node"),
});

type RoomFormValue = z.infer<typeof roomSchema>;

const IdentityNode = ({ userId }: { userId: string }) => {
    const firestore = useFirestore();
    const [profile, setProfile] = React.useState<any>(null);

    useEffect(() => {
        if (!firestore || !userId) return;
        getDoc(doc(firestore, 'users', userId)).then(snap => {
            if (snap.exists()) setProfile(snap.data());
        });
    }, [firestore, userId]);

    if (!profile) return <div className="h-4 w-24 bg-secondary animate-pulse rounded-lg"></div>;

    return (
        <div className="flex items-center gap-3">
            <Avatar className="size-10 border-2 border-border/50 rounded-xl shadow-sm">
                <AvatarImage src={profile.photoURL} className="object-cover" />
                <AvatarFallback className="font-black text-xs bg-secondary text-primary uppercase">
                    {profile.firstName?.[0] || 'U'}
                </AvatarFallback>
            </Avatar>
            <div className="flex flex-col min-w-0">
                <span className="text-sm font-black uppercase tracking-tighter truncate text-foreground leading-none">
                    {profile.firstName} {profile.lastName}
                </span>
                <span className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest mt-1 opacity-60">
                    Verified Guest node
                </span>
            </div>
        </div>
    );
};

export default function HotelBookingsPage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const { uploadFile, isUploading } = useS3Upload();
    const [searchQuery, setSearchQuery] = useState('');
    const [isRoomFormOpen, setIsRoomFormOpen] = useState(false);
    const [editingRoom, setEditingRoom] = useState<Room | null>(null);
    const [syncedImages, setSyncedImages] = useState<string[]>([]);

    // 1. Fetch Guest Manifests
    const bookingsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(
            collection(firestore, 'hotel_bookings'), 
            where('hotelId', '==', user.uid),
            orderBy('createdAt', 'desc')
        );
    }, [user, firestore]);

    // 2. Fetch Room Assets
    const roomsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(collection(firestore, 'rooms'), where('hotelId', '==', user.uid), orderBy('updatedAt', 'desc'));
    }, [user, firestore]);

    const { data: bookings, isLoading: areBookingsLoading } = useCollection<Booking>(bookingsQuery);
    const { data: rooms, isLoading: areRoomsLoading } = useCollection<Room>(roomsQuery);

    const form = useForm<RoomFormValue>({
        resolver: zodResolver(roomSchema),
        defaultValues: {
            name: '',
            description: '',
            price1: 25000,
            price2: 35000,
            beds: 1,
            accessType: 'card',
            amenities: ['wifi', 'ac'],
        }
    });

    const handleStatusUpdate = async (id: string, status: string) => {
        const result = await adminUpdateDocument('hotel_bookings', id, { status, updatedAt: new Date() });
        if (result.success) {
            toast({ title: "Manifest Synchronized", description: `Stay state updated to ${status.toUpperCase()}.` });
        }
    };

    const handleRoomStatusToggle = async (roomId: string, currentStatus: string) => {
        const newStatus = currentStatus === 'available' ? 'maintenance' : 'available';
        const result = await adminUpdateDocument('rooms', roomId, { status: newStatus, updatedAt: new Date() });
        if (result.success) {
            toast({ 
                title: newStatus === 'available' ? "Broadcasting Active ⚡" : "Terminal Offline", 
                description: `Room is now ${newStatus.toUpperCase()}.` 
            });
        }
    };

    const handleImageSync = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (!files || files.length === 0) return;

        for (let i = 0; i < files.length; i++) {
            const result = await uploadFile(files[i], 'hotels');
            if (result) {
                setSyncedImages(prev => [...prev, result.publicUrl]);
            }
        }
        toast({ title: "Visual Nodes Synchronized" });
    };

    const onSubmitRoom = async (data: RoomFormValue) => {
        if (!user || !firestore) return;
        try {
            const roomData = {
                ...data,
                hotelId: user.uid,
                imageUrls: syncedImages,
                status: editingRoom?.status || 'available',
                updatedAt: serverTimestamp()
            };

            if (editingRoom) {
                await updateDoc(doc(firestore, 'rooms', editingRoom.id), roomData);
                toast({ title: "Node Updated" });
            } else {
                const docRef = await addDoc(collection(firestore, 'rooms'), { ...roomData, createdAt: serverTimestamp() });
                await updateDoc(docRef, { id: docRef.id });
                toast({ title: "Asset Node Deployed" });
            }
            setIsRoomFormOpen(false);
            setEditingRoom(null);
            setSyncedImages([]);
        } catch (e: any) {
            toast({ variant: 'destructive', title: "Sync Failure", description: e.message });
        }
    };

    const filteredBookings = useMemo(() => {
        const valid = bookings?.filter(b => b.id !== '_init') || [];
        if (!searchQuery.trim()) return valid;
        const q = searchQuery.toLowerCase();
        return valid.filter(b => b.id.toLowerCase().includes(q));
    }, [bookings, searchQuery]);

    const activeManifest = filteredBookings.filter(b => ['booked', 'checked_in'].includes(b.status));
    const roomInventory = rooms?.filter(r => r.id !== '_init') || [];

    if (isUserLoading || areBookingsLoading || areRoomsLoading) return <LoadingSpinner />;

    return (
        <div className="flex-1 flex flex-col space-y-10 animate-in fade-in duration-1000 p-6 md:p-10">
            <header className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                <div className="flex items-center gap-4">
                    <div className="size-14 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-xl shadow-primary/5 border border-primary/10">
                        <Calendar size={28} />
                    </div>
                    <div>
                        <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground leading-none">Mission Control</h2>
                        <p className="text-[10px] font-black text-primary uppercase tracking-[0.3em] mt-2">Grid Protocol AM-04-HUB</p>
                    </div>
                </div>
                <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
                    <div className="relative group flex-1 sm:w-64 max-w-xs">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <Input 
                            className="h-12 pl-11 rounded-2xl bg-secondary/50 border-none shadow-inner font-bold text-sm focus-visible:ring-primary/20" 
                            placeholder="Filter Manifest Nodes..." 
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                        />
                    </div>
                    <Badge variant="outline" className="hidden md:flex h-12 px-5 rounded-2xl font-black text-[9px] uppercase tracking-[0.3em] bg-background border-primary/20 text-primary animate-pulse">
                        <Activity size={14} className="mr-2" /> Live Ledger
                    </Badge>
                </div>
            </header>

            {/* Room Broadcasting Grid */}
            <section className="space-y-6">
                <div className="flex items-center justify-between px-1">
                    <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground">Asset Topography</h3>
                    <Badge className="bg-primary/10 text-primary border-primary/20 text-[8px] font-black h-5 uppercase">{roomInventory.length} Nodes</Badge>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
                    <button 
                        onClick={() => { setEditingRoom(null); setSyncedImages([]); setIsRoomFormOpen(true); }}
                        className="aspect-square rounded-[2rem] border-2 border-dashed border-border/50 bg-secondary/20 hover:bg-primary/5 hover:border-primary/30 transition-all duration-500 flex flex-col items-center justify-center gap-3 group"
                    >
                        <div className="size-10 rounded-xl bg-background flex items-center justify-center border border-border/50 group-hover:rotate-90 transition-transform duration-500">
                            <Plus size={20} className="text-primary" />
                        </div>
                        <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Initialize Room</span>
                    </button>

                    {roomInventory.map(room => {
                        const isLive = room.status === 'available';
                        return (
                            <div key={room.id} className="aspect-square rounded-[2.5rem] bg-card border border-border/50 p-5 flex flex-col justify-between group hover:border-primary/30 transition-all duration-500 relative overflow-hidden shadow-sm hover:shadow-xl">
                                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
                                <div className="flex justify-between items-start">
                                    <div className={cn(
                                        "size-10 rounded-xl flex items-center justify-center transition-all duration-500 shadow-sm",
                                        isLive ? "bg-green-500/10 text-green-500" : "bg-secondary text-muted-foreground"
                                    )}>
                                        <BedDouble size={20} className={cn(isLive && "animate-pulse")} />
                                    </div>
                                    <Switch checked={isLive} onCheckedChange={() => handleRoomStatusToggle(room.id, room.status)} />
                                </div>
                                <div className="space-y-1">
                                    <h4 className="text-xs font-black uppercase tracking-tight truncate text-foreground">{room.name}</h4>
                                    <div className="flex items-center gap-1.5">
                                        <div className={cn("size-1.5 rounded-full", isLive ? "bg-green-500 animate-pulse shadow-[0_0_8px_rgba(34,197,94,0.6)]" : "bg-slate-400")}></div>
                                        <span className={cn("text-[8px] font-black uppercase tracking-widest", isLive ? "text-green-500" : "text-muted-foreground opacity-40")}>
                                            {isLive ? 'Broadcasting' : 'Passive'}
                                        </span>
                                    </div>
                                </div>
                                <div className="absolute -right-4 -bottom-4 size-12 bg-primary/5 rounded-full blur-xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                            </div>
                        )
                    })}
                </div>
            </section>

            {/* Guest Manifest Tabs */}
            <Tabs defaultValue="manifest" className="w-full">
                <TabsList className="bg-secondary/30 h-14 p-1.5 rounded-[1.5rem] border border-border/50 inline-flex gap-1 mb-8 shadow-inner">
                    <TabsTrigger value="manifest" className="rounded-xl font-black text-[10px] uppercase tracking-widest px-8 data-[state=active]:bg-card data-[state=active]:shadow-lg h-full transition-all">
                        Guest Manifest ({activeManifest.length})
                    </TabsTrigger>
                    <TabsTrigger value="history" className="rounded-xl font-black text-[10px] uppercase tracking-widest px-8 data-[state=active]:bg-card data-[state=active]:shadow-lg h-full transition-all">
                        Settlement Archive
                    </TabsTrigger>
                </TabsList>

                <TabsContent value="manifest" className="m-0 space-y-4">
                    {activeManifest.length > 0 ? activeManifest.map((booking) => (
                        <div key={booking.id} className="group relative bg-card border border-border/50 hover:border-primary/30 transition-all duration-500 rounded-[2.5rem] p-8 shadow-sm hover:shadow-xl overflow-hidden active:scale-[0.99]">
                            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary to-transparent opacity-20"></div>
                            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-8 relative z-10">
                                <div className="flex items-center gap-6 flex-1 min-w-0">
                                    <IdentityNode userId={booking.userId} />
                                    <div className="h-10 w-px bg-border/50 hidden md:block opacity-40"></div>
                                    <div className="space-y-1">
                                        <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest opacity-60">Cycle Period</p>
                                        <div className="flex items-center gap-3">
                                            <Badge variant="outline" className="bg-primary/5 border-primary/20 text-primary font-black text-[10px] h-6">{format(booking.checkIn?.toDate() || new Date(), 'MMM dd')}</Badge>
                                            <ArrowRight size={12} className="text-muted-foreground opacity-20" />
                                            <Badge variant="outline" className="bg-primary/5 border-primary/20 text-primary font-black text-[10px] h-6">{format(booking.checkOut?.toDate() || new Date(), 'MMM dd')}</Badge>
                                        </div>
                                    </div>
                                </div>

                                <div className="flex items-center gap-10 bg-secondary/30 px-8 py-4 rounded-3xl border border-border/50 shadow-inner shrink-0 group-hover:bg-secondary/50 transition-colors">
                                    <div className="text-right">
                                        <p className="text-2xl font-black text-foreground tracking-tighter leading-none">₣{booking.totalAmount.toLocaleString()}</p>
                                        <p className="text-[8px] font-black text-muted-foreground uppercase tracking-[0.2em] mt-1.5 opacity-60">Settlement</p>
                                    </div>
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button variant="ghost" size="icon" className="rounded-2xl size-12 bg-background border border-border/50 hover:bg-primary hover:text-white transition-all">
                                                <MoreVertical size={20} />
                                            </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end" className="w-64 rounded-[1.5rem] p-3 shadow-2xl border-border/50">
                                            <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-widest px-3 py-2 text-muted-foreground opacity-60">Mission Protocol</DropdownMenuLabel>
                                            <DropdownMenuSeparator className="opacity-50" />
                                            {booking.status === 'booked' && (
                                                <DropdownMenuItem onSelect={() => handleStatusUpdate(booking.id, 'checked_in')} className="gap-4 py-4 rounded-2xl cursor-pointer text-orange-500 font-bold hover:bg-orange transition-all">
                                                    <div className="size-10 rounded-xl bg-orange-500/10 flex items-center justify-center"><Clock size={18} /></div>
                                                    Authorize Arrival
                                                </DropdownMenuItem>
                                            )}
                                            {booking.status === 'checked_in' && (
                                                <DropdownMenuItem onSelect={() => handleStatusUpdate(booking.id, 'completed')} className="gap-4 py-4 rounded-2xl cursor-pointer text-green-500 font-black hover:bg-green transition-all">
                                                    <div className="size-10 rounded-xl bg-green-500/10 flex items-center justify-center"><CheckCircle2 size={18} /></div>
                                                    Commit Settlement
                                                </DropdownMenuItem>
                                            )}
                                            <DropdownMenuItem className="gap-4 py-4 rounded-2xl cursor-pointer hover:bg-primary/5 transition-all">
                                                <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary"><User size={18} /></div>
                                                Guest Dashboard
                                            </DropdownMenuItem>
                                            <DropdownMenuSeparator className="opacity-50" />
                                            <DropdownMenuItem onSelect={() => handleStatusUpdate(booking.id, 'cancelled')} className="gap-4 py-4 rounded-2xl cursor-pointer text-destructive font-bold hover:bg-destructive/5 transition-all">
                                                <div className="size-10 rounded-xl bg-destructive/10 flex items-center justify-center"><XCircle size={18} /></div>
                                                Abort Stay
                                            </DropdownMenuItem>
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                </div>
                            </div>
                            <div className="absolute -right-6 -bottom-6 size-32 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                        </div>
                    )) : (
                        <div className="py-40 text-center flex flex-col items-center justify-center gap-6 opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[3rem] bg-secondary/10">
                            <Activity size={64} className="text-muted-foreground animate-pulse" />
                            <div className="space-y-2">
                                <h3 className="text-2xl font-black uppercase tracking-tighter">Manifest Inactive</h3>
                                <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest max-w-[250px] mx-auto leading-relaxed">
                                    Scanning the national grid for incoming hospitality missions...
                                </p>
                            </div>
                        </div>
                    )}
                </TabsContent>
            </Tabs>

            {/* Platform Integrity Guard */}
            <div className="p-10 rounded-[3.5rem] bg-secondary/30 border border-border/50 text-center space-y-6 shadow-inner mt-10">
                <div className="size-16 rounded-3xl bg-background mx-auto flex items-center justify-center border border-border shadow-sm text-primary transition-transform hover:scale-110 duration-700">
                    <ShieldCheck size={32} />
                </div>
                <div className="space-y-2">
                    <h4 className="text-lg font-black uppercase tracking-tighter">Identity Shield Active</h4>
                    <p className="text-[10px] text-muted-foreground font-medium px-10 leading-relaxed uppercase tracking-widest opacity-60">
                        Every mission node is synchronized with the Eatalyft core. All stay manifests are secured via Protocol AM-04 and EataSync S3 encryption.
                    </p>
                </div>
            </div>

            {/* Room Initialization Dialog */}
            <Dialog open={isRoomFormOpen} onOpenChange={setIsRoomFormOpen}>
                <DialogContent className="max-w-md rounded-[2.5rem] p-0 border-none shadow-2xl max-h-[90dvh] overflow-y-auto overscroll-contain bg-background">
                    <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10">
                        <DialogTitle className="text-2xl font-black uppercase tracking-tighter flex items-center gap-3 text-foreground">
                            <Sparkles className="text-primary size-6 animate-pulse" /> Asset Intelligence
                        </DialogTitle>
                        <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">Deploy a new unit to the global hospitality registry.</DialogDescription>
                    </DialogHeader>
                    <div className="p-8">
                        <RoomManifestForm 
                            editingItem={editingRoom} 
                            onFormSubmit={() => { setIsRoomFormOpen(false); setEditingRoom(null); }}
                            syncedImages={syncedImages}
                            setSyncedImages={setSyncedImages}
                            handleImageSync={handleImageSync}
                            isUploading={isUploading}
                            onSubmitRoom={onSubmitRoom}
                            form={form}
                        />
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}

function RoomManifestForm({ editingItem, syncedImages, setSyncedImages, handleImageSync, isUploading, onSubmitRoom, form }: any) {
    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmitRoom)} className="space-y-8 max-h-[70vh] overflow-y-auto no-scrollbar px-1">
                <section className="space-y-4">
                    <Label className="text-[10px] font-black uppercase tracking-[0.3em] text-primary ml-1">Asset Visualization</Label>
                    <div className="grid grid-cols-3 gap-4">
                        {syncedImages.map((url: string, i: number) => (
                            <div key={i} className="aspect-square rounded-2xl relative overflow-hidden border border-border group shadow-sm">
                                <Image src={url} alt="" fill className="object-cover" unoptimized={url.startsWith('blob:')} />
                                <button type="button" onClick={() => setSyncedImages((prev: string[]) => prev.filter(img => img !== url))} className="absolute top-1 right-1 size-6 rounded-lg bg-destructive text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                    <X size={14} />
                                </button>
                            </div>
                        ))}
                        <Label className="aspect-square rounded-2xl border-2 border-dashed border-border flex flex-col items-center justify-center gap-2 cursor-pointer hover:bg-secondary/50 transition-all">
                            <input type="file" className="sr-only" onChange={handleImageSync} accept="image/*" disabled={isUploading} multiple />
                            {isUploading ? <Loader2 className="animate-spin size-5 text-primary" /> : <Camera size={24} className="text-muted-foreground opacity-40" />}
                            <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">Add Media</span>
                        </Label>
                    </div>
                </section>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <FormField control={form.control} name="name" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase opacity-60 ml-1">Room ID</FormLabel>
                            <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold shadow-inner" placeholder="Suite A1" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                    <FormField control={form.control} name="beds" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase opacity-60 ml-1">Beds</FormLabel>
                            <FormControl><Input type="number" className="h-12 bg-secondary/50 border-none rounded-xl font-black shadow-inner" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <FormField control={form.control} name="price1" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase opacity-60 ml-1">Base Fare (₣)</FormLabel>
                            <FormControl><Input type="number" className="h-12 bg-secondary/50 border-none rounded-xl font-black text-primary shadow-inner" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                    <FormField control={form.control} name="accessType" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase opacity-60 ml-1">Access Protocol</FormLabel>
                            <Select onValueChange={field.onChange} defaultValue={field.value}>
                                <FormControl><SelectTrigger className="h-12 bg-secondary/50 border-none rounded-xl font-bold uppercase text-[9px] tracking-widest shadow-inner"><SelectValue /></SelectTrigger></FormControl>
                                <SelectContent className="rounded-2xl border-border/50 shadow-2xl">
                                    <SelectItem value="card">RFID Card</SelectItem>
                                    <SelectItem value="key">Physical Key</SelectItem>
                                    <SelectItem value="digital">Mobile Sync</SelectItem>
                                    <SelectItem value="code">PIN Pad</SelectItem>
                                </SelectContent>
                            </Select>
                        </FormItem>
                    )} />
                </div>

                <div className="space-y-4">
                    <Label className="text-[10px] font-black uppercase tracking-[0.3em] text-primary ml-1">Amenity Nodes</Label>
                    <div className="grid grid-cols-2 gap-3">
                        {AMENITIES.map(opt => (
                            <label key={opt.id} className="flex items-center gap-3 p-4 rounded-2xl bg-card border border-border/50 cursor-pointer hover:border-primary/30 transition-all group shadow-sm">
                                <Checkbox 
                                    checked={form.watch('amenities').includes(opt.id)}
                                    onCheckedChange={(checked) => {
                                        const curr = form.getValues('amenities');
                                        if (checked) form.setValue('amenities', [...curr, opt.id]);
                                        else form.setValue('amenities', curr.filter((id: string) => id !== opt.id));
                                    }}
                                />
                                <opt.icon size={14} className="text-primary opacity-40 group-hover:opacity-100 transition-opacity" />
                                <span className="text-[10px] font-black uppercase tracking-widest truncate">{opt.label}</span>
                            </label>
                        ))}
                    </div>
                </div>

                <Button type="submit" disabled={isUploading} className="w-full h-16 rounded-[1.5rem] bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] text-xs shadow-xl transition-all active:scale-95 group">
                    <Zap size={16} className="mr-2 group-hover:scale-110 transition-transform" />
                    Commit Asset Deployment
                </Button>
            </form>
        </Form>
    );
}
