'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, ArrowUpDown, Sparkles, Baby, Plus, Trash, Star, Activity, User, Mail, Phone, ShieldCheck, MapPin, LocateFixed } from 'lucide-react';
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
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query } from 'firebase/firestore';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useForm } from 'react-hook-form';
import { createNannyAction, deleteUserAction, adminUpdateDocument } from '../../admin-actions';
import LoadingSpinner from '@/components/loading-spinner';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { GoogleMap, useLoadScript, Autocomplete, MarkerF } from '@react-google-maps/api';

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
        { featureType: "road", elementType: "geometry", stylers: [{ color: "#38414e" }] },
    ],
};

const nannySchema = z.object({
  firstName: z.string().min(1, 'First name required'),
  lastName: z.string().min(1, 'Last name required'),
  email: z.string().email('Invalid email'),
  phoneNumber: z.string().min(9, 'Valid phone required'),
  serviceType: z.string().min(1, 'Service required'),
  ratePerHour: z.coerce.number().min(500, 'Min ₣500/hr'),
  password: z.string().min(8, 'Min 8 chars'),
  address: z.string().min(5, 'Address required'),
  latitude: z.number(),
  longitude: z.number(),
});

type NannyFormValue = z.infer<typeof nannySchema>;

function AddNannyForm({ onFormSubmit }: { onFormSubmit: () => void }) {
    const { toast } = useToast();
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    const [autocomplete, setAutocomplete] = React.useState<google.maps.places.Autocomplete | null>(null);
    
    const form = useForm<NannyFormValue>({
        resolver: zodResolver(nannySchema),
        defaultValues: { 
            firstName: '', 
            lastName: '', 
            email: '', 
            phoneNumber: '', 
            serviceType: 'nanny', 
            ratePerHour: 2500, 
            password: '',
            address: '',
            latitude: defaultCenter.lat,
            longitude: defaultCenter.lng
        }
    });

    const onPlaceChanged = () => {
        if (autocomplete !== null) {
            const place = autocomplete.getPlace();
            if (place.formatted_address) form.setValue('address', place.formatted_address);
            if (place.geometry?.location) {
                form.setValue('latitude', place.geometry.location.lat());
                form.setValue('longitude', place.geometry.location.lng());
            }
        }
    };

    const onSubmit = async (data: NannyFormValue) => {
        setIsSubmitting(true);
        try {
            const result = await createNannyAction(data);
            if (result.success) {
                toast({ title: "Care Node Deployed", description: "Nanny profile initialized via Admin SDK." });
                onFormSubmit();
            } else throw new Error(result.error);
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Deployment Failure", description: error.message });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4 max-h-[70vh] overflow-y-auto no-scrollbar px-1">
                <div className="grid grid-cols-2 gap-4">
                    <FormField control={form.control} name="firstName" render={({ field }) => (
                        <FormItem><FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">First Name</FormLabel><FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" {...field} /></FormControl><FormMessage /></FormItem>
                    )} />
                    <FormField control={form.control} name="lastName" render={({ field }) => (
                        <FormItem><FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Last Name</FormLabel><FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" {...field} /></FormControl><FormMessage /></FormItem>
                    )} />
                </div>
                <div className="grid grid-cols-2 gap-4">
                    <FormField control={form.control} name="email" render={({ field }) => (
                        <FormItem><FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Terminal Email</FormLabel><FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" {...field} /></FormControl><FormMessage /></FormItem>
                    )} />
                    <FormField control={form.control} name="password" render={({ field }) => (
                        <FormItem><FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Access Key</FormLabel><FormControl><Input type="password" className="h-12 bg-secondary/50 border-none rounded-xl font-bold" {...field} /></FormControl><FormMessage /></FormItem>
                    )} />
                </div>

                <div className="space-y-4 p-5 rounded-[2rem] bg-secondary/30 border border-border/50">
                    <Label className="text-[10px] font-black uppercase tracking-widest text-primary ml-1">Care Node Location</Label>
                    <div className="relative mb-4 group">
                        <LocateFixed className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary" />
                        <Autocomplete onLoad={setAutocomplete} onPlaceChanged={onPlaceChanged} fields={['formatted_address', 'geometry']}>
                            <Input className="h-12 pl-10 rounded-xl bg-background border-border/50 font-bold text-sm" placeholder="Search care address..." {...form.register('address')} />
                        </Autocomplete>
                    </div>
                    <div className="relative overflow-hidden rounded-2xl border border-border/50 h-[200px]">
                        <GoogleMap mapContainerStyle={mapContainerStyle} center={{ lat: form.watch('latitude'), lng: form.watch('longitude') }} zoom={15} options={mapOptions}>
                            <MarkerF position={{ lat: form.watch('latitude'), lng: form.watch('longitude') }} draggable={true} onDragEnd={(e) => { if(e.latLng) { form.setValue('latitude', e.latLng.lat()); form.setValue('longitude', e.latLng.lng()); }}} />
                        </GoogleMap>
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                    <FormField control={form.control} name="serviceType" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Care Segment</FormLabel>
                            <Select onValueChange={field.onChange} defaultValue={field.value}>
                                <FormControl><SelectTrigger className="h-12 bg-secondary/50 border-none rounded-xl font-bold"><SelectValue /></SelectTrigger></FormControl>
                                <SelectContent>
                                    <SelectItem value="nanny">Full Nanny</SelectItem>
                                    <SelectItem value="cleaning">Deep Cleaning</SelectItem>
                                    <SelectItem value="both">Hybrid Care</SelectItem>
                                </SelectContent>
                            </Select>
                        </FormItem>
                    )} />
                    <FormField control={form.control} name="ratePerHour" render={({ field }) => (
                        <FormItem><FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Manifest Rate (₣/hr)</FormLabel><FormControl><Input type="number" className="h-12 bg-secondary/50 border-none rounded-xl font-black" {...field} /></FormControl><FormMessage /></FormItem>
                    )} />
                </div>
                <Button type="submit" disabled={isSubmitting} className="w-full h-14 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-sm shadow-xl shadow-primary/20 transition-all active:scale-[0.98]">
                    {isSubmitting ? 'Syncing Network...' : 'Initialize Caregiver'}
                </Button>
            </form>
        </Form>
    );
}

export default function NanniesManagementPage() {
  const { toast } = useToast();
  const firestore = useFirestore();
  const [isCreateOpen, setIsCreateOpen] = React.useState(false);
  const [nannyToDelete, setNannyToDelete] = React.useState<{id: string, name: string} | null>(null);

  const { isLoaded } = useLoadScript({
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '',
    libraries,
  });

  const nanniesQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'nannies'));
  }, [firestore]);

  const { data: nannies, isLoading } = useCollection<any>(nanniesQuery);

  const toggleVerification = async (id: string, current: boolean) => {
      const result = await adminUpdateDocument('nannies', id, { isVerified: !current });
      if (result.success) toast({ title: "Trust Score Synchronized" });
  };

  const handleDelete = async () => {
    if (!nannyToDelete) return;
    const result = await deleteUserAction(nannyToDelete.id);
    if (result.success) toast({ title: "Node Erased" });
    setNannyToDelete(null);
  };
  
  const columns: ColumnDef<any>[] = [
    {
      accessorKey: 'name',
      header: 'Elite Caregiver',
      cell: ({ row }) => (
          <div className="flex items-center gap-3">
              <Avatar className="size-9 border-2 border-primary/20 p-0.5 shadow-sm">
                  <AvatarImage src={row.original.profileImageUrl} />
                  <AvatarFallback className="font-black bg-secondary text-primary">{row.original.firstName[0]}</AvatarFallback>
              </Avatar>
              <div className="flex flex-col">
                  <span className="font-bold text-sm uppercase tracking-tighter">{row.original.firstName} {row.original.lastName}</span>
                  <span className="text-[9px] text-muted-foreground font-black uppercase tracking-widest">{row.original.serviceType}</span>
              </div>
          </div>
      )
    },
    {
      accessorKey: 'ratePerHour',
      header: 'Rate Node',
      cell: ({ row }) => <span className="font-black text-primary">₣{row.original.ratePerHour?.toLocaleString()}/hr</span>
    },
    {
      accessorKey: 'address',
      header: 'Location',
      cell: ({ row }) => <div className="flex items-center gap-1.5 text-[10px] font-bold text-muted-foreground truncate max-w-[150px]"><MapPin size={12}/>{row.original.address?.split(',')[0]}</div>
    },
    {
      id: 'actions',
      cell: ({ row }) => (
        <div className="flex justify-end">
            <DropdownMenu>
                <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="rounded-full"><MoreHorizontal className="h-4" /></Button></DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56 rounded-xl p-2 shadow-2xl">
                    <DropdownMenuLabel className="text-[10px] font-black uppercase opacity-60">Admin SDK Override</DropdownMenuLabel>
                    <DropdownMenuItem onSelect={() => toggleVerification(row.original.id, row.original.isVerified)}>
                        {row.original.isVerified ? 'Revoke Verification' : 'Verify Caregiver'}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem className="text-destructive font-bold gap-2" onSelect={() => setNannyToDelete({ id: row.original.id, name: row.original.firstName })}>
                        <Trash className="size-4" /> Nuclear Wipe
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        </div>
      )
    }
  ];

  if (!isLoaded) return <LoadingSpinner />;

  return (
    <div className="w-full space-y-6 animate-in fade-in duration-700">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
                <h2 className="text-3xl font-black uppercase tracking-tight">CareHub Fleet</h2>
                <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1">Manage professional care assets</p>
            </div>
            <div className="flex items-center gap-3">
                <Badge variant="outline" className="h-9 px-4 rounded-xl border-primary/20 text-primary font-black text-[9px] uppercase tracking-widest bg-primary/5">
                    <Activity className="size-3 mr-2 animate-pulse" /> SDK Master Active
                </Badge>
                <Button onClick={() => setIsCreateOpen(true)} className="h-9 px-4 rounded-xl font-black text-[10px] uppercase tracking-widest gap-2">
                    <Plus size={14} /> Deploy Caregiver
                </Button>
            </div>
        </div>

        <Card className="border-none shadow-sm bg-card overflow-hidden">
            <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
                <div className="flex items-center gap-3">
                    <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm"><Baby size={20} /></div>
                    <CardTitle className="text-xl font-black uppercase tracking-tight">Care Roster</CardTitle>
                </div>
            </CardHeader>
            <CardContent className="p-0">
                {isLoading ? <div className="p-12 text-center"><LoadingSpinner /></div> : <DataTable columns={columns} data={nannies?.filter(n => n.id !== '_init') || []} filterColumn="firstName" />}
            </CardContent>
        </Card>

        <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
            <DialogContent className="max-w-2xl rounded-[2rem] p-0 overflow-hidden border-none shadow-2xl">
                <DialogHeader className="p-8 bg-secondary/30 border-b">
                    <DialogTitle className="text-xl font-black uppercase tracking-tighter flex items-center gap-2"><Plus className="text-primary size-5" /> Node Initialization</DialogTitle>
                </DialogHeader>
                <div className="p-8"><AddNannyForm onFormSubmit={() => setIsCreateOpen(false)} /></div>
            </DialogContent>
        </Dialog>

        <AlertDialog open={!!nannyToDelete} onOpenChange={(open) => !open && setNannyToDelete(null)}>
            <AlertDialogContent className="rounded-2xl border-none shadow-2xl"><AlertDialogHeader><AlertDialogTitle className="font-black text-xl text-destructive text-center">Execute Wipe</AlertDialogTitle><AlertDialogDescription className="text-center font-medium leading-relaxed">Scrub <strong>{nannyToDelete?.name}</strong> from the care core via Admin SDK.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter className="flex-col gap-2"><AlertDialogAction onClick={handleDelete} className="w-full h-14 rounded-2xl bg-destructive hover:bg-red-700 font-black uppercase tracking-widest text-xs shadow-xl shadow-destructive/20">Execute Wipe</AlertDialogAction><AlertDialogCancel className="w-full h-14 rounded-2xl font-bold uppercase tracking-widest text-xs">Abort</AlertDialogCancel></AlertDialogFooter></AlertDialogContent>
        </AlertDialog>
    </div>
  );
}
