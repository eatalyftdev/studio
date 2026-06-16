'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, Store, Wallet, Edit, Trash, BadgeCheck, UserCheck, UserX, Plus, Camera, MapPin, Phone, Mail, Lock, Sparkles, Map as MapIcon, LocateFixed, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Badge } from '@/components/ui/badge';
import { DataTable } from '../users/data-table';
import { useToast } from '@/hooks/use-toast';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useCollection, useFirestore, useMemoFirebase, useDoc } from '@/firebase';
import { collection, query, doc, updateDoc, writeBatch, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import Link from 'next/link';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { cn } from '@/lib/utils';
import { createShopAction } from './shop-actions';
import { GoogleMap } from '@react-google-maps/api';
import { AdvancedMarker } from '@/components/advanced-marker';
import { useGoogleMaps } from '@/hooks/use-google-maps';
import { InAppPlaceAutocomplete } from '@/components/in-app-place-autocomplete';
import { useS3Upload } from '@/hooks/use-s3-upload';
import Image from 'next/image';

const mapContainerStyle = { width: '100%', height: '200px', borderRadius: '1rem' };
const defaultCenter = { lat: 4.04827, lng: 9.70428 };
const mapOptions = {
  disableDefaultUI: true,
  zoomControl: true,
  styles: [
    { elementType: 'geometry', stylers: [{ color: '#242f3e' }] },
    { elementType: 'labels.text.stroke', stylers: [{ color: '#242f3e' }] },
    { elementType: 'labels.text.fill', stylers: [{ color: '#746855' }] },
    { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#38414e' }] },
  ],
};

type Shop = {
  id: string;
  shopName?: string;
  name?: string;
  ownerName?: string;
  email?: string;
  address?: string;
  city?: string;
  isVerified: boolean;
  status: 'active' | 'pending_approval' | 'suspended';
  logoUrl?: string;
  phoneNumber?: string;
  shop_type?: string;
};

const shopSchema = z.object({
  ownerName:   z.string().min(3, 'Owner name required'),
  shopName:    z.string().min(2, 'Shop name required'),
  email:       z.string().email('Invalid email'),
  password:    z.string().min(8, 'Min 8 characters'),
  phoneNumber: z.string().min(9, 'Valid phone required'),
  shopType:    z.string().min(1, 'Select shop type'),
  address:     z.string().min(5, 'Address required'),
  city:        z.string().min(2, 'City required'),
  latitude:    z.number(),
  longitude:   z.number(),
  description: z.string().optional(),
  logoUrl:     z.string().optional().or(z.literal('')),
  bannerUrl:   z.string().optional().or(z.literal('')),
});

type ShopFormValue = z.infer<typeof shopSchema>;

function AddShopForm({ onFormSubmit }: { onFormSubmit: () => void }) {
  const { toast } = useToast();
  const { uploadFile, isUploading } = useS3Upload();
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [syncedLogoUrl, setSyncedLogoUrl] = React.useState<string | null>(null);

  const form = useForm<ShopFormValue>({
    resolver: zodResolver(shopSchema),
    defaultValues: {
      ownerName: '', shopName: '', email: '', password: '', phoneNumber: '',
      shopType: 'Fashion', address: '', city: 'Douala',
      latitude: defaultCenter.lat, longitude: defaultCenter.lng,
      description: '', logoUrl: '', bannerUrl: '',
    },
  });

  const handleLogoSync = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const result = await uploadFile(file, 'shop-logos');
    if (result) {
      setSyncedLogoUrl(result.publicUrl);
      form.setValue('logoUrl', result.publicUrl);
      toast({ title: 'Logo synced' });
    }
  };

  const onMapClick = React.useCallback((e: google.maps.MapMouseEvent) => {
    if (e.latLng) {
      form.setValue('latitude', e.latLng.lat());
      form.setValue('longitude', e.latLng.lng());
      const geocoder = new window.google.maps.Geocoder();
      geocoder.geocode({ location: e.latLng }, (results, status) => {
        if (status === 'OK' && results?.[0]) form.setValue('address', results[0].formatted_address);
      });
    }
  }, [form]);

  const onSubmit = async (data: ShopFormValue) => {
    setIsSubmitting(true);
    try {
      const result = await createShopAction({ ...data, logoUrl: syncedLogoUrl });
      if ((result as any).success) {
        toast({ title: 'Shop Created', description: `${data.shopName} has been deployed.` });
        onFormSubmit();
      } else {
        throw new Error((result as any).error);
      }
    } catch (error) {
      toast({ title: 'Error', description: (error as Error).message, variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4 max-h-[70vh] overflow-y-auto no-scrollbar px-1">
        {/* Logo upload */}
        <div className="flex flex-col items-center py-6 bg-secondary/30 rounded-[2rem] border border-border/50 shadow-inner">
          <div className="size-28 rounded-2xl overflow-hidden relative border-2 border-primary/20 shadow-xl bg-background flex items-center justify-center">
            {syncedLogoUrl ? (
              <Image src={syncedLogoUrl} alt="Shop logo" fill className="object-cover" unoptimized={syncedLogoUrl.startsWith('blob:')} />
            ) : (
              <Store size={28} className="text-muted-foreground opacity-20" />
            )}
            {isUploading && <div className="absolute inset-0 bg-black/40 flex items-center justify-center z-20"><Loader2 className="animate-spin text-white" /></div>}
          </div>
          <input type="file" id="shop-logo-upload" className="sr-only" onChange={handleLogoSync} accept="image/*" disabled={isUploading} />
          <Label htmlFor="shop-logo-upload" className="mt-4 px-5 h-10 rounded-xl bg-primary text-white font-black uppercase text-[8px] tracking-[0.2em] cursor-pointer hover:bg-red-600 transition-all shadow-lg flex items-center gap-2">
            <Camera size={14} /> {isUploading ? 'Syncing...' : 'Upload Logo'}
          </Label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <FormField control={form.control} name="ownerName" render={({ field }) => (
            <FormItem><FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Owner Name</FormLabel>
              <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="John Doe" {...field} /></FormControl><FormMessage /></FormItem>
          )} />
          <FormField control={form.control} name="shopName" render={({ field }) => (
            <FormItem><FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Shop Name</FormLabel>
              <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="Esse Boutique" {...field} /></FormControl><FormMessage /></FormItem>
          )} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <FormField control={form.control} name="email" render={({ field }) => (
            <FormItem><FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Email</FormLabel>
              <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="shop@esse.cm" {...field} /></FormControl><FormMessage /></FormItem>
          )} />
          <FormField control={form.control} name="password" render={({ field }) => (
            <FormItem><FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Password</FormLabel>
              <FormControl><Input type="password" className="h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="••••••••" {...field} /></FormControl><FormMessage /></FormItem>
          )} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <FormField control={form.control} name="phoneNumber" render={({ field }) => (
            <FormItem><FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Phone</FormLabel>
              <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="+237..." {...field} /></FormControl><FormMessage /></FormItem>
          )} />
          <FormField control={form.control} name="shopType" render={({ field }) => (
            <FormItem><FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Shop Type</FormLabel>
              <FormControl>
                <select {...field} className="w-full h-12 bg-secondary/50 border-none rounded-xl font-bold px-3 text-sm">
                  {['Fashion','Electronics','Grocery','Pharmacy','Beauty','Home Decor','Books','Other'].map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </FormControl><FormMessage /></FormItem>
          )} />
        </div>

        <section className="space-y-4">
          <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary flex items-center gap-2">
            <MapIcon size={14} /> Shop Location
          </h3>
          <div className="bg-secondary/30 rounded-[2rem] p-5 border border-border/50 shadow-inner space-y-4">
            <div className="space-y-2">
              <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Search Address</Label>
              <div className="relative group">
                <LocateFixed className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary z-10" />
                <InAppPlaceAutocomplete
                  showIcon={false}
                  inputClassName="pl-12"
                  placeholder="Search for shop address…"
                  defaultValue={form.watch('address') || ''}
                  onPlaceSelect={(place) => {
                    if (place?.formatted_address) form.setValue('address', place.formatted_address);
                    if (place?.geometry?.location) {
                      form.setValue('latitude', place.geometry.location.lat());
                      form.setValue('longitude', place.geometry.location.lng());
                    }
                  }}
                />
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
                <AdvancedMarker position={{ lat: form.watch('latitude'), lng: form.watch('longitude') }} />
              </GoogleMap>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <FormField control={form.control} name="city" render={({ field }) => (
            <FormItem><FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">City</FormLabel>
              <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="Douala" {...field} /></FormControl><FormMessage /></FormItem>
          )} />
          <FormField control={form.control} name="description" render={({ field }) => (
            <FormItem><FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Description</FormLabel>
              <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="Brief description…" {...field} /></FormControl><FormMessage /></FormItem>
          )} />
        </div>

        <Button type="submit" disabled={isSubmitting || isUploading} className="w-full h-14 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-sm shadow-xl shadow-primary/20">
          {isSubmitting ? 'Creating Shop…' : 'Deploy Shop'}
        </Button>
      </form>
    </Form>
  );
}

const WalletCell = ({ userId }: { userId: string }) => {
  const firestore = useFirestore();
  const walletRef = useMemoFirebase(() => firestore ? doc(firestore, 'wallets', userId) : null, [firestore, userId]);
  const { data: wallet, isLoading } = useDoc(walletRef);
  if (isLoading) return <div className="h-4 w-12 bg-muted animate-pulse rounded ml-auto" />;
  return <span className="font-black text-primary ml-auto">₣{(wallet?.balance || 0).toLocaleString()}</span>;
};

const getColumns = (
  openDeleteDialog: (id: string, name: string) => void,
  toggleVerification: (shop: Shop) => void,
  updateStatus: (shopId: string, status: Shop['status']) => void
): ColumnDef<Shop>[] => [
  {
    accessorKey: 'shopName',
    header: 'Shop',
    cell: ({ row }) => {
      const shop = row.original;
      const name = shop.shopName || shop.name || 'Shop';
      const logo = shop.logoUrl;
      const isValid = logo && logo.startsWith('http');
      return (
        <div className="flex items-center gap-3">
          <Avatar className="h-9 w-9 border border-border/50">
            <AvatarImage src={isValid ? logo : ''} alt={name} className="object-cover" />
            <AvatarFallback className="font-black bg-secondary text-primary uppercase text-xs">{name[0]}</AvatarFallback>
          </Avatar>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-sm">{name}</span>
              {shop.isVerified && <Sparkles size={12} className="text-primary" />}
            </div>
            <span className="text-[10px] text-muted-foreground font-black uppercase tracking-widest">{shop.city || shop.address?.split(',')[0] || 'Cameroon'}</span>
          </div>
        </div>
      );
    },
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => {
      const status = row.original.status || 'pending_approval';
      const colors: Record<string, string> = {
        active: 'bg-green-500/10 text-green-500 border-green-500/20',
        pending_approval: 'bg-orange-500/10 text-orange-500 border-orange-500/20',
        suspended: 'bg-destructive/10 text-destructive border-destructive/20',
      };
      return <Badge variant="outline" className={cn('capitalize h-5 text-[9px] font-black px-2 tracking-widest', colors[status])}>{status.replace('_', ' ')}</Badge>;
    },
  },
  {
    accessorKey: 'email',
    header: 'Identity',
    cell: ({ row }) => (
      <div className="flex flex-col">
        <span className="text-xs font-medium">{row.original.email || 'N/A'}</span>
        <span className="text-[10px] text-muted-foreground font-bold">{row.original.phoneNumber || 'N/A'}</span>
      </div>
    ),
  },
  {
    id: 'wallet',
    header: () => <div className="text-right">Balance</div>,
    cell: ({ row }) => <div className="text-right"><WalletCell userId={row.original.id} /></div>,
  },
  {
    id: 'actions',
    cell: ({ row }) => {
      const shop = row.original;
      const name = shop.shopName || shop.name || 'Shop';
      return (
        <div className="flex justify-end">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="h-8 w-8 p-0 hover:bg-secondary rounded-full"><MoreHorizontal className="h-4 w-4" /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52 rounded-xl">
              <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Actions</DropdownMenuLabel>
              <DropdownMenuItem onSelect={() => toggleVerification(shop)}>
                {shop.isVerified ? 'Revoke Verification' : 'Verify Shop'}
              </DropdownMenuItem>
              {shop.status !== 'active' && (
                <DropdownMenuItem onSelect={() => updateStatus(shop.id, 'active')} className="text-green-500 font-bold">
                  <UserCheck className="size-4 mr-2" /> Approve
                </DropdownMenuItem>
              )}
              {shop.status !== 'suspended' && (
                <DropdownMenuItem onSelect={() => updateStatus(shop.id, 'suspended')} className="text-destructive font-bold">
                  <UserX className="size-4 mr-2" /> Suspend
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href={`/shop/${shop.id}`} className="flex items-center gap-2 cursor-pointer">
                  <Store className="size-4" /> View Shop
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={`/admin/management/users/${shop.id}/wallet`} className="flex items-center gap-2 cursor-pointer">
                  <Wallet className="size-4" /> Manage Wallet
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="text-destructive font-bold gap-2" onSelect={() => openDeleteDialog(shop.id, name)}>
                <Trash className="size-4" /> Delete Shop
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      );
    },
  },
];

export default function ShopsManagementPage() {
  const { toast } = useToast();
  const firestore = useFirestore();
  const [shopToDelete, setShopToDelete] = React.useState<{ id: string; name: string } | null>(null);
  const [isCreateOpen, setIsCreateOpen] = React.useState(false);

  const { isLoaded } = useGoogleMaps();

  const shopsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'shops')) : null, [firestore]);
  const { data: shops, isLoading } = useCollection<Shop>(shopsQuery);

  const toggleVerification = async (shop: Shop) => {
    if (!firestore) return;
    try {
      await updateDoc(doc(firestore, 'shops', shop.id), { isVerified: !shop.isVerified });
      toast({ title: 'Updated', description: `${shop.shopName || shop.name} verification updated.` });
    } catch (e: any) {
      toast({ title: 'Error', description: e.message, variant: 'destructive' });
    }
  };

  const handleUpdateStatus = async (shopId: string, status: Shop['status']) => {
    if (!firestore) return;
    try {
      await updateDoc(doc(firestore, 'shops', shopId), { status });
      toast({ title: 'Status updated', description: `Shop status changed to ${status}.` });
    } catch (e: any) {
      toast({ title: 'Error', description: e.message, variant: 'destructive' });
    }
  };

  const handleDeleteShop = async () => {
    if (!shopToDelete || !firestore) return;
    try {
      const batch = writeBatch(firestore);
      batch.delete(doc(firestore, 'shops', shopToDelete.id));
      await batch.commit();
      toast({ title: 'Shop deleted' });
      setShopToDelete(null);
    } catch (e: any) {
      toast({ title: 'Error', description: e.message, variant: 'destructive' });
    }
  };

  const columns = getColumns(
    (id, name) => setShopToDelete({ id, name }),
    toggleVerification,
    handleUpdateStatus
  );

  if (isLoading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black tracking-tight">Esse Shop</h1>
          <p className="text-sm text-muted-foreground font-medium mt-1">{(shops || []).length} shop{(shops || []).length !== 1 ? 's' : ''} registered</p>
        </div>
        <Button onClick={() => setIsCreateOpen(true)} className="bg-primary hover:bg-red-600 text-white font-black rounded-2xl h-11 px-5 shadow-lg shadow-primary/20">
          <Plus size={16} className="mr-1.5" /> Add Shop
        </Button>
      </div>

      <Card className="border-none shadow-sm rounded-3xl overflow-hidden">
        <CardContent className="p-0">
          <DataTable columns={columns} data={shops || []} filterColumn="shopName" />
        </CardContent>
      </Card>

      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="rounded-3xl max-w-2xl">
          <DialogHeader><DialogTitle className="font-black text-xl">Create New Shop</DialogTitle></DialogHeader>
          {isLoaded && <AddShopForm onFormSubmit={() => setIsCreateOpen(false)} />}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!shopToDelete} onOpenChange={o => !o && setShopToDelete(null)}>
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-black">Delete "{shopToDelete?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>This will permanently delete the shop and all its data.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl font-bold">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteShop} className="rounded-xl font-black bg-destructive hover:bg-red-700">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
