
'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, ArrowUpDown, Utensils, ShieldCheck, Wallet, Edit, Trash, Store, User, BadgeCheck, UserCheck, UserX, Plus, Camera, MapPin, Phone, Mail, Lock, Clock, Sparkles, Map as MapIcon, LocateFixed, Loader2 } from 'lucide-react';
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
import { VerifiedBadge } from '@/components/ui/verified-badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { useCollection, useFirestore, useMemoFirebase, useDoc } from '@/firebase';
import { collection, query, doc, writeBatch, updateDoc, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import Link from 'next/link';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { cn } from '@/lib/utils';
import { createVendorAction } from './vendor-actions';
import { sendNotification } from '@/ai/flows/send-notification-flow';
import { GoogleMap, useLoadScript, Autocomplete, MarkerF } from '@react-google-maps/api';
import { useS3Upload } from '@/hooks/use-s3-upload';
import Image from 'next/image';

const libraries: ("places")[] = ["places"];

const mapContainerStyle = {
  width: '100%',
  height: '200px',
  borderRadius: '1rem',
};

const defaultCenter = {
  lat: 4.04827,
  lng: 9.70428,
};

const mapOptions = {
    disableDefaultUI: true,
    zoomControl: true,
    styles: [
        { elementType: "geometry", stylers: [{ color: "#242f3e" }] },
        { elementType: "labels.text.stroke", stylers: [{ color: "#242f3e" }] },
        { elementType: "labels.text.fill", stylers: [{ color: "#746855" }] },
        { featureType: "road", elementType: "geometry", stylers: [{ color: "#38414e" }] },
    ],
};

type Vendor = {
  id: string;
  name: string;
  email?: string;
  address: string;
  isVerified: boolean;
  status: 'active' | 'pending_approval' | 'suspended';
  photoUrl?: string;
  phoneNumber?: string;
  fcmToken?: string;
};

const vendorSchema = z.object({
  name: z.string().min(2, "Business name required"),
  email: z.string().email("Invalid email"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  phoneNumber: z.string().min(9, "Valid phone required"),
  address: z.string().min(5, "Address required"),
  latitude: z.number(),
  longitude: z.number(),
  photoUrl: z.string().optional().or(z.literal('')),
  slogan: z.string().optional(),
  estimatedPrepTime: z.coerce.number().min(1).default(25),
  cuisine: z.string().optional(),
});

type VendorFormValue = z.infer<typeof vendorSchema>;

function AddVendorForm({ onFormSubmit }: { onFormSubmit: () => void }) {
    const { toast } = useToast();
    const { uploadFile, isUploading } = useS3Upload();
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    const [autocomplete, setAutocomplete] = React.useState<google.maps.places.Autocomplete | null>(null);
    const [syncedPhotoUrl, setSyncedPhotoUrl] = React.useState<string | null>(null);
    
    const form = useForm<VendorFormValue>({
        resolver: zodResolver(vendorSchema),
        defaultValues: {
            name: '',
            email: '',
            password: '',
            phoneNumber: '',
            address: '',
            latitude: defaultCenter.lat,
            longitude: defaultCenter.lng,
            photoUrl: '',
            slogan: '',
            estimatedPrepTime: 25,
            cuisine: 'African, Gourmet',
        }
    });

    const handlePhotoSync = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const result = await uploadFile(file, 'vendors');
        if (result) {
            setSyncedPhotoUrl(result.publicUrl);
            form.setValue('photoUrl', result.publicUrl);
            toast({ title: "Visual Node Synced" });
        }
    };

    const onPlaceChanged = () => {
        if (autocomplete !== null) {
            const place = autocomplete.getPlace();
            if (place.formatted_address) {
                form.setValue('address', place.formatted_address);
            }
            if (place.geometry?.location) {
                form.setValue('latitude', place.geometry.location.lat());
                form.setValue('longitude', place.geometry.location.lng());
            }
        }
    };

    const onMapClick = React.useCallback((e: google.maps.MapMouseEvent) => {
        if (e.latLng) {
            form.setValue('latitude', e.latLng.lat());
            form.setValue('longitude', e.latLng.lng());
            
            const geocoder = new window.google.maps.Geocoder();
            geocoder.geocode({ location: e.latLng }, (results, status) => {
                if (status === 'OK' && results?.[0]) {
                    form.setValue('address', results[0].formatted_address);
                }
            });
        }
    }, [form]);

    const onSubmit = async (data: VendorFormValue) => {
        setIsSubmitting(true);
        try {
            const result = await createVendorAction({
                ...data,
                photoUrl: syncedPhotoUrl,
                cuisine: data.cuisine ? data.cuisine.split(',').map(c => c.trim()) : []
            });

            if (result.success) {
                toast({ title: "Partner Hub Initialized", description: `${data.name} has been deployed to the network.` });
                onFormSubmit();
            } else {
                throw new Error((result as { error?: string }).error);
            }
        } catch (error) {
toast({ title: "Error", description: (error as Error).message, variant: "destructive" });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4 max-h-[70vh] overflow-y-auto no-scrollbar px-1">
                
                <div className="flex flex-col items-center py-6 bg-secondary/30 rounded-[2rem] border border-border/50 shadow-inner relative group">
                    <div className="size-32 rounded-2xl overflow-hidden relative border-2 border-primary/20 shadow-xl bg-background flex items-center justify-center">
                        {syncedPhotoUrl ? (
                            <Image 
                                src={syncedPhotoUrl} 
                                alt="Vendor" 
                                fill 
                                className="object-cover" 
                                unoptimized={syncedPhotoUrl.startsWith('blob:')}
                            />
                        ) : (
                            <Store size={32} className="text-muted-foreground opacity-20" />
                        )}
                        {isUploading && <div className="absolute inset-0 bg-black/40 flex items-center justify-center z-20"><Loader2 className="animate-spin text-white" /></div>}
                    </div>
                    <input type="file" id="vendor-photo-upload" className="sr-only" onChange={handlePhotoSync} accept="image/*" disabled={isUploading} />
                    <Label htmlFor="vendor-photo-upload" className="mt-4 px-5 h-10 rounded-xl bg-primary text-white font-black uppercase text-[8px] tracking-[0.2em] cursor-pointer hover:bg-red-600 transition-all shadow-lg active:scale-95 flex items-center gap-2">
                        <Camera size={14} /> {isUploading ? 'SYNCING...' : 'SYNC PHOTO'}
                    </Label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <FormField control={form.control} name="name" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Business Identity</FormLabel>
                            <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="Eatz Hub Alpha" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                    <FormField control={form.control} name="phoneNumber" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Direct Proxy (Phone)</FormLabel>
                            <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="+237..." {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <FormField control={form.control} name="email" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Corporate Terminal (Email)</FormLabel>
                            <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="partner@eatz.cm" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                    <FormField control={form.control} name="password" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Initial Access Key</FormLabel>
                            <FormControl><Input type="password" className="h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="••••••••" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                </div>

                <section className="space-y-4">
                    <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary ml-1 flex items-center gap-2">
                        <MapIcon size={14} /> Kitchen Node Location
                    </h3>
                    <div className="bg-secondary/30 rounded-[2rem] p-5 border border-border/50 shadow-inner space-y-6">
                        <div className="space-y-2">
                            <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground ml-1">Search Address</Label>
                            <div className="relative group">
                                <LocateFixed className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary" />
                                <Autocomplete 
                                    onLoad={setAutocomplete} 
                                    onPlaceChanged={onPlaceChanged}
                                    fields={['formatted_address', 'geometry']}
                                >
                                    <Input 
                                        className="h-14 pl-12 rounded-2xl bg-background border-border/50 font-bold text-sm shadow-sm" 
                                        placeholder="Search for your kitchen address..." 
                                        {...form.register('address')}
                                    />
                                </Autocomplete>
                            </div>
                        </div>

                        <div className="relative overflow-hidden rounded-[1.5rem] border border-border/50 shadow-lg">
                            <GoogleMap
                                mapContainerStyle={mapContainerStyle}
                                center={{ lat: form.watch('latitude'), lng: form.watch('longitude') }}
                                zoom={15}
                                options={mapOptions}
                                onClick={onMapClick}
                            >
                                <MarkerF 
                                    position={{ lat: form.watch('latitude'), lng: form.watch('longitude') }}
                                />
                            </GoogleMap>
                        </div>
                    </div>
                </section>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <FormField control={form.control} name="estimatedPrepTime" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Prep Velocity (Mins)</FormLabel>
                            <FormControl><Input type="number" className="h-12 bg-secondary/50 border-none rounded-xl font-black" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                    <FormField control={form.control} name="cuisine" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Cuisine Taxonomy (CSV)</FormLabel>
                            <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="African, Gourmet, BBQ" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                </div>

                <Button type="submit" disabled={isSubmitting || isUploading} className="w-full h-14 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-sm shadow-xl shadow-primary/20 transition-all active:scale-[0.98]">
                    {isSubmitting ? 'Synchronizing Cluster...' : 'Deploy Vendor Node'}
                </Button>
            </form>
        </Form>
    );
}

const WalletCell = ({ userId }: { userId: string }) => {
    const firestore = useFirestore();
    const walletRef = useMemoFirebase(() => firestore ? doc(firestore, 'wallets', userId) : null, [firestore, userId]);
    const { data: wallet, isLoading } = useDoc(walletRef);

    if (isLoading) return <div className="h-4 w-12 bg-muted animate-pulse rounded ml-auto"></div>;
    return <span className="font-black text-primary ml-auto">₣{(wallet?.balance || 0).toLocaleString()}</span>;
};

const getColumns = (
  openDeleteDialog: (id: string, name: string) => void,
  toggleVerification: (vendor: Vendor) => void,
  updateStatus: (vendorId: string, status: Vendor['status']) => void
): ColumnDef<Vendor>[] => [
  {
    accessorKey: 'name',
    header: 'Culinary Partner',
    cell: ({ row }) => {
        const vendor = row.original;
        const logo = vendor.photoUrl;
        const isUrlMalformed = !logo || logo.includes('https://.s3') || !logo.startsWith('http');
        const finalLogo = isUrlMalformed ? null : logo;
        
        return (
            <div className="flex items-center gap-3">
                 <div className="relative">
                    <Avatar className="h-9 w-9 border border-border/50">
                        <AvatarImage src={finalLogo || ""} alt={vendor.name} className="object-cover" />
                        <AvatarFallback className="font-black bg-secondary text-primary uppercase text-xs">{vendor.name?.[0]}</AvatarFallback>
                    </Avatar>
                    {vendor.isVerified && <VerifiedBadge className="absolute -bottom-1 -right-1 h-4 w-4"/>}
                </div>
                <div className="flex flex-col">
                    <span className="font-bold text-sm text-foreground">{vendor.name}</span>
                    <span className="text-[9px] text-muted-foreground font-black uppercase tracking-widest">{vendor.address?.split(',')[0] || 'Cameroon'}</span>
                </div>
            </div>
        )
    }
  },
  {
    accessorKey: 'status',
    header: 'Approval',
    cell: ({ row }) => {
        const status = row.original.status || 'pending_approval';
        const colors = {
            active: 'bg-green-500/10 text-green-500 border-green-500/20',
            pending_approval: 'bg-orange-500/10 text-orange-500 border-orange-500/20',
            suspended: 'bg-destructive/10 text-destructive border-destructive/20'
        };
        return (
            <Badge variant="outline" className={cn("capitalize h-5 text-[9px] font-black px-2 tracking-widest", colors[status])}>
                {status.replace('_', ' ')}
            </Badge>
        );
    },
  },
  {
    accessorKey: 'email',
    header: 'Identity',
    cell: ({ row }) => (
        <div className="flex flex-col">
            <span className="text-xs font-medium text-foreground">{row.original.email || 'N/A'}</span>
            <span className="text-[10px] text-muted-foreground font-bold">{row.original.phoneNumber || 'N/A'}</span>
        </div>
    )
  },
  {
    id: 'wallet',
    header: () => <div className="text-right">Settlement</div>,
    cell: ({ row }) => <div className="text-right"><WalletCell userId={row.original.id} /></div>
  },
  {
    id: 'actions',
    cell: ({ row }) => {
      const vendor = row.original;
      return (
        <div className="flex justify-end">
            <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="h-8 w-8 p-0 hover:bg-secondary rounded-full">
                <MoreHorizontal className="h-4 w-4" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 rounded-xl">
                <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Governance</DropdownMenuLabel>
                <DropdownMenuItem onSelect={() => toggleVerification(vendor)}>
                    {vendor.isVerified ? 'Revoke Verification' : 'Verify Vendor'}
                </DropdownMenuItem>

                {vendor.status !== 'active' && (
                    <DropdownMenuItem onSelect={() => updateStatus(vendor.id, 'active')} className="text-green-500 font-bold">
                        <UserCheck className="size-4 mr-2" /> Approve Business
                    </DropdownMenuItem>
                )}
                {vendor.status !== 'suspended' && (
                    <DropdownMenuItem onSelect={() => updateStatus(vendor.id, 'suspended')} className="text-destructive font-bold">
                        <UserX className="size-4 mr-2" /> Suspend Business
                    </DropdownMenuItem>
                )}

                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                    <Link href={`/admin/management/users/${vendor.id}/edit`} className="flex items-center gap-2 cursor-pointer">
                        <Edit className="size-4" /> Edit Profile
                    </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                    <Link href={`/admin/management/users/${vendor.id}/wallet`} className="flex items-center gap-2 cursor-pointer">
                        <Wallet className="size-4" /> Management Wallet
                    </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => navigator.clipboard.writeText(vendor.id)} className="gap-2">
                    <User className="size-4" /> Copy Owner ID
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-destructive font-bold gap-2" onSelect={() => openDeleteDialog(vendor.id, vendor.name)}>
                    <Trash className="size-4" /> Nuclear Wipe
                </DropdownMenuItem>
            </DropdownMenuContent>
            </DropdownMenu>
        </div>
      );
    },
  },
];

export default function VendorsPage() {
  const { toast } = useToast();
  const firestore = useFirestore();
  const [vendorToDelete, setVendorToDelete] = React.useState<{id: string, name: string} | null>(null);
  const [isCreateOpen, setIsCreateOpen] = React.useState(false);

  const { isLoaded } = useLoadScript({
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '',
    libraries,
  });

  const vendorsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'vendors'));
  }, [firestore]);

  const { data: vendors, isLoading } = useCollection<Vendor>(vendorsQuery);

  const toggleVerification = async (vendor: Vendor) => {
    if (!firestore) return;
    try {
        const vendorRef = doc(firestore, 'vendors', vendor.id);
        await updateDoc(vendorRef, { isVerified: !vendor.isVerified });
        
        if (!vendor.isVerified && vendor.fcmToken) {
            sendNotification({
                fcmToken: vendor.fcmToken,
                title: 'Business Verified! 🎖️',
                body: 'Congratulations! Your kitchen is now a verified Eatz Partner.',
                sound: 'default',
                data: { type: 'vendor_verified' }
            }).catch(console.error);
        }

        toast({ title: 'Partner Synchronized', description: `${vendor.name} verification status updated.` });
    } catch (error) {
toast({ title: "Error", description: (error as Error).message, variant: "destructive" });
    }
  };

  const handleUpdateStatus = async (vendorId: string, status: Vendor['status']) => {
    if (!firestore) return;
    try {
        const vendorRef = doc(firestore, 'vendors', vendorId);
        await updateDoc(vendorRef, { status });
        
        const vendorSnap = await getDoc(vendorRef);
        const vData = vendorSnap.data();
        
        if (vData?.fcmToken) {
            if (status === 'suspended') {
                sendNotification({
                    fcmToken: vData.fcmToken,
                    title: 'Operational Lock ⚠️',
                    body: 'Your business account has been suspended. Please contact support.',
                    sound: 'default',
                    data: { type: 'vendor_suspended' }
                }).catch(console.error);
            } else if (status === 'active') {
                sendNotification({
                    fcmToken: vData.fcmToken,
                    title: 'System Active ✅',
                    body: 'Your business account is fully active. Ready for culinary missions.',
                    sound: 'default',
                    data: { type: 'vendor_activated' }
                }).catch(console.error);
            }
        }

        toast({ title: 'Account Synchronized', description: `Business status updated to ${status.replace('_', ' ')}.` });
    } catch (error) {
toast({ title: "Error", description: (error as Error).message, variant: "destructive" });
    }
  }

  const handleDeleteVendor = async () => {
    if (!vendorToDelete || !firestore) return;
    const batch = writeBatch(firestore);
    
    batch.delete(doc(firestore, 'vendors', vendorToDelete.id));
    batch.delete(doc(firestore, 'users', vendorToDelete.id));
    batch.delete(doc(firestore, 'wallets', vendorToDelete.id));

    try {
        await batch.commit();
        toast({ title: 'Vendor Nuclear Wipe Complete', description: `${vendorToDelete.name} has been scrubbed from the partner core.` });
    } catch (error) {
toast({ title: "Error", description: (error as Error).message, variant: "destructive" });
    } finally {
        setVendorToDelete(null);
    }
  };
  
  const columns = React.useMemo(() => getColumns((id, name) => setVendorToDelete({id, name}), toggleVerification, handleUpdateStatus), [toggleVerification]);
  const filteredVendors = vendors?.filter(v => v.id !== '_init') || [];

  if (!isLoaded) return <LoadingSpinner />;

  return (
    <div className="w-full space-y-6 animate-in fade-in duration-700">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
                <h2 className="text-3xl font-black uppercase tracking-tight text-foreground">Partner Network</h2>
                <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1">Manage and audit global restaurant partners</p>
            </div>
            <Button onClick={() => setIsCreateOpen(true)} className="h-12 px-8 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-xs shadow-xl shadow-primary/20 gap-3">
                <Plus size={18} />
                Register New Hub
            </Button>
        </div>

        <Card className="border-none shadow-sm bg-card overflow-hidden">
            <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
                <div className="flex items-center gap-3">
                    <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                        <Utensils size={20} />
                    </div>
                    <div>
                        <CardTitle className="text-xl font-black uppercase tracking-tight">Vendor Registry</CardTitle>
                        <CardDescription className="text-xs font-bold uppercase tracking-widest mt-1">Verified culinary businesses</CardDescription>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="p-0">
                {isLoading ? <div className="p-12 text-center"><LoadingSpinner /></div> : (
                    <DataTable columns={columns} data={filteredVendors} filterColumn="name" />
                )}
            </CardContent>
        </Card>

        <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
            <DialogContent className="max-w-2xl rounded-[2.5rem] p-0 overflow-hidden border-none shadow-2xl">
                <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10">
                    <DialogTitle className="text-2xl font-black uppercase tracking-tighter flex items-center gap-3">
                        <Sparkles className="text-primary size-6 animate-pulse" /> Partner Onboarding
                    </DialogTitle>
                    <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">Initialize a new culinary node in the ecosystem.</DialogDescription>
                </DialogHeader>
                <div className="p-8">
                    <AddVendorForm onFormSubmit={() => setIsCreateOpen(false)} />
                </div>
            </DialogContent>
        </Dialog>

        <AlertDialog open={!!vendorToDelete} onOpenChange={(open) => !open && setVendorToDelete(null)}>
            <AlertDialogContent className="rounded-2xl border-none shadow-2xl">
                <AlertDialogHeader>
                    <AlertDialogTitle className="font-black uppercase tracking-tighter text-xl text-destructive text-center">Execute Nuclear Wipe</AlertDialogTitle>
                    <AlertDialogDescription className="text-center font-medium leading-relaxed mt-2">
                        This will permanently erase <strong>{vendorToDelete?.name}</strong> and all associated partner records. This action is terminal.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter className="gap-2 sm:gap-0">
                    <AlertDialogCancel className="rounded-xl h-12 font-bold uppercase tracking-widest text-xs">Abort</AlertDialogCancel>
                    <AlertDialogAction onClick={handleDeleteVendor} className="bg-destructive hover:bg-destructive/90 rounded-xl h-12 font-black uppercase tracking-widest text-xs shadow-lg shadow-destructive/20">Execute Wipe</AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    </div>
  );
}
