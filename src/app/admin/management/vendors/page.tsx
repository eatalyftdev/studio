'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, ArrowUpDown, Utensils, ShieldCheck, Wallet, Edit, Trash, Store, User, BadgeCheck, UserCheck, UserX } from 'lucide-react';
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
import { cn } from '@/lib/utils';
import { sendNotification } from '@/ai/flows/send-notification-flow';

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
        const fallbackImage = PlaceHolderImages.find(p => p.id === 'restaurant-1');
        return (
            <div className="flex items-center gap-3">
                 <div className="relative">
                    <Avatar className="h-9 w-9 border border-border/50">
                        <AvatarImage src={vendor.photoUrl || fallbackImage?.imageUrl} alt={vendor.name} />
                        <AvatarFallback>{vendor.name?.[0]}</AvatarFallback>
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
                data: { type: 'vendor_verified' }
            }).catch(console.error);
        }

        toast({ title: 'Partner Synchronized', description: `${vendor.name} verification status updated.` });
    } catch (error: any) {
        toast({ variant: 'destructive', title: 'Update Failed', description: error.message });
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
                    data: { type: 'vendor_suspended' }
                }).catch(console.error);
            } else if (status === 'active') {
                sendNotification({
                    fcmToken: vData.fcmToken,
                    title: 'System Active ✅',
                    body: 'Your business account is fully active. Ready for culinary missions.',
                    data: { type: 'vendor_activated' }
                }).catch(console.error);
            }
        }

        toast({ title: 'Account Synchronized', description: `Business status updated to ${status.replace('_', ' ')}.` });
    } catch (error: any) {
        toast({ variant: 'destructive', title: 'Update Failed', description: error.message });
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
    } catch (error: any) {
        toast({ variant: 'destructive', title: 'Deletion Error', description: error.message });
    } finally {
        setVendorToDelete(null);
    }
  };
  
  const columns = React.useMemo(() => getColumns((id, name) => setVendorToDelete({id, name}), toggleVerification, handleUpdateStatus), [toggleVerification]);
  const filteredVendors = vendors?.filter(v => v.id !== '_init') || [];

  return (
    <div className="w-full space-y-6 animate-in fade-in duration-700">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
                <h2 className="text-3xl font-black uppercase tracking-tight text-foreground">Partner Network</h2>
                <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1">Manage and audit global restaurant partners</p>
            </div>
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

        <AlertDialog open={!!vendorToDelete} onOpenChange={(open) => !open && setVendorToDelete(null)}>
            <AlertDialogContent className="rounded-2xl border-none shadow-2xl">
                <AlertDialogHeader>
                    <AlertDialogTitle className="font-black uppercase tracking-tighter text-xl text-destructive text-center">Execute Nuclear Wipe</AlertDialogTitle>
                    <AlertDialogDescription className="text-center font-medium leading-relaxed">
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