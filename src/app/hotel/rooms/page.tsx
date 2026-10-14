'use client';

/**
 * @fileOverview Hospitality Asset Management Hub.
 * High-fidelity terminal for real-time room synchronization.
 * Synchronized with the EataSync S3 media protocol and Firestore core.
 */

import React, { useState, useEffect } from 'react';
import { 
    BedDouble, 
    Plus, 
    Edit, 
    Trash2, 
    Sparkles, 
    Search, 
    Camera, 
    Loader2, 
    Armchair, 
    Zap, 
    Key, 
    CreditCard, 
    QrCode, 
    Lock,
    Wifi,
    Wind,
    Tv,
    Coffee,
    Activity,
    ShieldCheck,
    X,
    ChevronRight,
    Smartphone,
    UploadCloud
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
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
import { collection, query, where, doc, serverTimestamp, arrayUnion, arrayRemove, orderBy, updateDoc, addDoc } from 'firebase/firestore';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import Image from 'next/image';
import LoadingSpinner from '@/components/loading-spinner';
import { cn } from '@/lib/utils';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useS3Upload } from '@/hooks/use-s3-upload';
import { Checkbox } from '@/components/ui/checkbox';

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
}

const AMENITY_OPTIONS = [
    { id: 'wifi', label: 'High-Speed WiFi', icon: Wifi },
    { id: 'ac', label: 'Air Conditioning', icon: Wind },
    { id: 'tv', label: 'Smart TV', icon: Tv },
    { id: 'minibar', label: 'Mini Bar', icon: Coffee },
    { id: 'service', label: 'Room Service', icon: Activity },
    { id: 'view', label: 'City View', icon: Sparkles },
];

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

function RoomManifestForm({ onFormSubmit, editingItem = null }: { onFormSubmit: () => void, editingItem?: Room | null }) {
    const { user } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const { uploadFile, isUploading } = useS3Upload();
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [syncedImages, setSyncedImages] = useState<string[]>(editingItem?.imageUrls || []);
    
    const form = useForm<RoomFormValue>({
        resolver: zodResolver(roomSchema),
        values: {
            name: editingItem?.name || '',
            description: editingItem?.description || '',
            price1: editingItem?.price1 || 0,
            price2: editingItem?.price2 || 0,
            beds: editingItem?.beds || 1,
            accessType: editingItem?.accessType || 'card',
            amenities: editingItem?.amenities || [],
        }
    });

    const handleImageSync = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (!files || files.length === 0) return;

        for (let i = 0; i < files.length; i++) {
            const result = await uploadFile(files[i], 'hotels');
            if (result) {
                setSyncedImages(prev => [...prev, result.publicUrl]);
            }
        }
        toast({ title: "Asset Nodes Synchronized", description: `${files.length} visual(s) logged.` });
    };

    const handleRemoveImage = (url: string) => {
        setSyncedImages(prev => prev.filter(img => img !== url));
    };

    const onSubmit = async (data: RoomFormValue) => {
        if (!user || !firestore) return;
        setIsSubmitting(true);
        try {
            const roomData = {
                ...data,
                hotelId: user.uid,
                imageUrls: syncedImages,
                status: editingItem?.status || 'available',
                updatedAt: serverTimestamp()
            };

            if (editingItem) {
                const roomRef = doc(firestore, 'rooms', editingItem.id);
                setDocumentNonBlocking(roomRef, roomData, { merge: true });
                toast({ title: "Manifest Updated" });
            } else {
                const roomsCol = collection(firestore, 'rooms');
                const docRef = await addDoc(roomsCol, { ...roomData, createdAt: serverTimestamp() });
                if (docRef) {
                    await updateDoc(docRef, { id: docRef.id });
                }
                toast({ title: "Asset Node Deployed" });
            }
            onFormSubmit();
        } catch (error) {
toast({ title: "Error", description: (error as Error).message, variant: "destructive" });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8 pt-4 max-h-[70vh] overflow-y-auto no-scrollbar px-1">
                <section className="space-y-4">
                    <Label className="text-[10px] font-black uppercase tracking-[0.3em] text-primary ml-1">Asset Visualization</Label>
                    <div className="grid grid-cols-3 gap-4">
                        {syncedImages.map((url, i) => (
                            <div key={i} className="aspect-square rounded-2xl relative overflow-hidden border border-border group">
                                <Image src={url} alt="" fill className="object-cover" unoptimized={url.startsWith('blob:')} />
                                <button type="button" onClick={() => handleRemoveImage(url)} className="absolute top-1 right-1 size-6 rounded-lg bg-destructive text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                    <X size={14} />
                                </button>
                            </div>
                        ))}
                        <Label className="aspect-square rounded-2xl border-2 border-dashed border-border flex flex-col items-center justify-center gap-2 cursor-pointer hover:bg-secondary/50 transition-all">
                            <input type="file" className="sr-only" onChange={handleImageSync} accept="image/*" disabled={isUploading} multiple />
                            {isUploading ? <Loader2 className="animate-spin size-5 text-primary" /> : <Camera size={24} className="text-muted-foreground" />}
                            <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">Add Media</span>
                        </Label>
                    </div>
                </section>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <FormField
                        control={form.control}
                        name="name"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Room Identity</FormLabel>
                                <FormControl>
                                    <Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="e.g. Presidential Suite A1" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <FormField
                        control={form.control}
                        name="beds"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Bed Manifest</FormLabel>
                                <FormControl>
                                    <Input type="number" className="h-12 bg-secondary/50 border-none rounded-xl font-black" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <FormField
                        control={form.control}
                        name="price1"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Price (1 Pax) ₣</FormLabel>
                                <FormControl>
                                    <Input type="number" className="h-12 bg-secondary/50 border-none rounded-xl font-black text-primary" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <FormField
                        control={form.control}
                        name="price2"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Price (2 Pax) ₣</FormLabel>
                                <FormControl>
                                    <Input type="number" className="h-12 bg-secondary/50 border-none rounded-xl font-black text-primary" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                </div>

                <FormField
                    control={form.control}
                    name="accessType"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Access Protocol</FormLabel>
                            <Select onValueChange={field.onChange} defaultValue={field.value}>
                                <FormControl>
                                    <SelectTrigger className="h-12 bg-secondary/50 border-none rounded-xl font-bold uppercase text-[10px] tracking-widest">
                                        <SelectValue />
                                    </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                    <SelectItem value="card">RFID Key Card</SelectItem>
                                    <SelectItem value="key">Traditional Key</SelectItem>
                                    <SelectItem value="digital">Mobile App Sync</SelectItem>
                                    <SelectItem value="code">Digital PIN Pad</SelectItem>
                                </SelectContent>
                            </Select>
                            <FormMessage />
                        </FormItem>
                    )}
                />

                <div className="space-y-4">
                    <Label className="text-[10px] font-black uppercase tracking-[0.3em] text-primary ml-1">Amenity Registry</Label>
                    <div className="grid grid-cols-2 gap-3">
                        {AMENITY_OPTIONS.map(opt => (
                            <label key={opt.id} className="flex items-center gap-3 p-4 rounded-2xl bg-card border border-border/50 cursor-pointer hover:border-primary/30 transition-all group">
                                <Checkbox 
                                    checked={form.watch('amenities').includes(opt.id)}
                                    onCheckedChange={(checked) => {
                                        const curr = form.getValues('amenities');
                                        if (checked) form.setValue('amenities', [...curr, opt.id], { shouldValidate: true });
                                        else form.setValue('amenities', curr.filter((a: string) => a !== opt.id), { shouldValidate: true });
                                    }}
                                />
                                <opt.icon size={14} className="text-primary opacity-40 group-hover:opacity-100" />
                                <span className="text-[10px] font-black uppercase tracking-widest">{opt.label}</span>
                            </label>
                        ))}
                    </div>
                    {form.formState.errors.amenities && <p className="text-destructive text-[9px] font-bold uppercase ml-1">{form.formState.errors.amenities.message}</p>}
                </div>

                <FormField
                    control={form.control}
                    name="description"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Unit Description</FormLabel>
                            <FormControl>
                                <Textarea className="bg-secondary/50 border-none rounded-2xl font-medium p-4 resize-none leading-relaxed" rows={4} placeholder="Describe the room environment..." {...field} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />

                <Button type="submit" disabled={isSubmitting || isUploading} className="w-full h-16 rounded-[1.5rem] bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] text-xs shadow-xl shadow-primary/20">
                    {isSubmitting ? 'Synchronizing Cluster...' : (editingItem ? 'Update Asset Node' : 'Initialize Asset Node')}
                </Button>
            </form>
        </Form>
    )
}

export default function HotelRoomsPage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [editingItem, setEditingItem] = useState<Room | null>(null);

    const roomsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(collection(firestore, 'rooms'), where('hotelId', '==', user.uid), orderBy('updatedAt', 'desc'));
    }, [user, firestore]);

    const { data: rooms, isLoading: areRoomsLoading } = useCollection<Room>(roomsQuery);

    const handleEditClick = (item: Room) => {
        setEditingItem(item);
        setIsFormOpen(true);
    };

    const handleDelete = (item: Room) => {
        if (!firestore) return;
        if (confirm(`Execute nuclear deletion for ${item.name}?`)) {
            deleteDocumentNonBlocking(doc(firestore, 'rooms', item.id));
            toast({ title: "Asset Scrubbed", description: "Node erased from global registry." });
        }
    };

    if (isUserLoading) return <LoadingSpinner />;

    return (
        <div className="flex-1 flex flex-col space-y-10 animate-in fade-in duration-1000 p-6 md:p-10">
            <header className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                <div className="flex items-center gap-4">
                    <div className="size-14 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-xl border border-primary/10">
                        <BedDouble size={28} />
                    </div>
                    <div>
                        <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground">Room Architecture</h2>
                        <p className="text-xs font-bold uppercase tracking-widest mt-1 opacity-60">Inventory manifest management</p>
                    </div>
                </div>
                <Button onClick={() => { setEditingItem(null); setIsFormOpen(true); }} className="h-12 px-8 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-xs shadow-xl shadow-primary/20 gap-3 group transition-all active:scale-[0.98]">
                    <Plus size={18} className="group-hover:rotate-90 transition-transform duration-500" />
                    Deploy New Node
                </Button>
            </header>

            {areRoomsLoading ? (
                <div className="p-20 flex justify-center"><LoadingSpinner /></div>
            ) : rooms && rooms.filter(r => r.id !== '_init').length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 pb-32">
                    {rooms.filter(r => r.id !== '_init').map((room) => (
                        <div key={room.id} className="group relative bg-card border border-border/50 hover:border-primary/30 transition-all duration-700 rounded-[2.5rem] shadow-sm hover:shadow-2xl overflow-hidden active:scale-[0.99]">
                            <div className="aspect-[16/10] relative overflow-hidden">
                                <Image src={room.imageUrls?.[0] || '/images/services/hotel-stay.jpg'} alt={room.name} fill sizes="(max-width: 768px) 100vw, 33vw" className="object-cover transition-transform [transition-duration:2000ms] group-hover:scale-110" unoptimized={Boolean(room.imageUrls?.[0])} />
                                <div className="absolute inset-0 bg-gradient-to-t from-background via-transparent to-transparent opacity-60"></div>
                                <div className="absolute top-4 left-4 flex gap-2">
                                    <Badge variant="outline" className="bg-background/80 backdrop-blur-md border-border/50 text-foreground font-black text-[8px] uppercase tracking-widest h-6 px-3">
                                        {room.beds} BEDS
                                    </Badge>
                                    <Badge variant="outline" className="bg-primary/90 text-white border-none font-black text-[8px] uppercase tracking-widest h-6 px-3 shadow-lg">
                                        {room.status}
                                    </Badge>
                                </div>
                            </div>
                            
                            <div className="p-8 space-y-6">
                                <div className="flex justify-between items-start">
                                    <div>
                                        <h3 className="text-xl font-black uppercase tracking-tighter text-foreground leading-none group-hover:text-primary transition-colors">{room.name}</h3>
                                        <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-2 flex items-center gap-2">
                                            {room.accessType === 'card' && <CreditCard size={10} />}
                                            {room.accessType === 'key' && <Key size={10} />}
                                            {room.accessType === 'digital' && <Smartphone size={10} />}
                                            {room.accessType === 'code' && <Lock size={10} />}
                                            Access Type: {room.accessType}
                                        </p>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-xl font-black text-primary leading-none">₣{room.price1.toLocaleString()}</p>
                                        <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest mt-1 opacity-60">Base Rate</p>
                                    </div>
                                </div>

                                <div className="flex flex-wrap gap-2">
                                    {room.amenities?.slice(0, 4).map(a => (
                                        <Badge key={a} variant="secondary" className="bg-secondary/50 text-muted-foreground font-black text-[7px] uppercase h-4 px-1.5">{a}</Badge>
                                    ))}
                                </div>

                                <div className="pt-6 border-t border-border/10 flex items-center justify-between gap-3">
                                    <Button variant="ghost" size="icon" className="size-10 rounded-xl hover:bg-secondary" onClick={() => handleEditClick(room)}><Edit size={16} /></Button>
                                    <Button variant="ghost" size="icon" className="size-10 rounded-xl text-destructive hover:bg-destructive/5" onClick={() => handleDelete(room)}><Trash2 size={16} /></Button>
                                    <Button className="flex-1 h-10 rounded-xl font-black text-[9px] uppercase tracking-widest gap-2">
                                        Audit Node <ChevronRight size={12} />
                                    </Button>
                                </div>
                            </div>
                            <div className="absolute -right-6 -bottom-6 size-32 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                        </div>
                    ))}
                </div>
            ) : (
                <div className="py-40 text-center opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[3rem] bg-secondary/10 flex flex-col items-center justify-center gap-6">
                    <Activity size={64} className="text-muted-foreground" />
                    <div className="space-y-2">
                        <h3 className="text-2xl font-black uppercase tracking-tighter">Inventory Quiescent</h3>
                        <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest max-w-[250px] mx-auto leading-relaxed">
                            No room assets currently synchronized. Initialize a new unit node to begin manifest collection.
                        </p>
                    </div>
                </div>
            )}

            <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
                <DialogContent className="max-w-md rounded-[2.5rem] p-0 border-none shadow-2xl max-h-[90dvh] overflow-y-auto overscroll-contain bg-background">
                    <DialogHeader className="p-8 bg-secondary/30 border-b">
                        <DialogTitle className="text-2xl font-black uppercase tracking-tighter flex items-center gap-3">
                            <Sparkles className="text-primary size-6 animate-pulse" /> Asset Intelligence
                        </DialogTitle>
                        <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">
                            Synchronize a new room unit with the global hospitality registry.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="p-8">
                        <RoomManifestForm 
                            editingItem={editingItem}
                            onFormSubmit={() => {
                                setIsFormOpen(false);
                                setEditingItem(null);
                            }} 
                        />
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
