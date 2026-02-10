'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, ArrowUpDown, Clock, ShoppingBag, ShoppingCart, Receipt, Utensils, User, Activity, BellRing, CheckCircle, Package, Trash2, ShieldAlert, MapPin, Truck, Banknote } from 'lucide-react';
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
import { format } from 'date-fns';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, doc, getDoc, updateDoc, where, runTransaction } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import InvoiceDialog, { type InvoiceData } from '@/components/admin/invoice-dialog';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { cancelMissionAndRefund } from '@/ai/flows/payment-flow';
import { updateMissionStatusAction } from '../../admin-actions';

type FoodOrder = {
  id: string;
  userId: string;
  vendorId: string;
  agentId?: string;
  totalAmount: number;
  status: 'pending' | 'preparing' | 'ready' | 'out_for_delivery' | 'delivered' | 'cancelled';
  orderDate: any;
  items?: { name: string; quantity: number; price: number }[];
  deliveryAddress?: string;
  paymentStatus?: string;
};

const ProfileDisplay = ({ id, collectionName }: { id: string, collectionName: string }) => {
    const firestore = useFirestore();
    const [profile, setProfile] = React.useState<{ name: string; avatar: string } | null>(null);

    React.useEffect(() => {
        if (!firestore || !id) return;
        getDoc(doc(firestore, collectionName, id)).then(snap => {
            if (snap.exists()) {
                const data = snap.data();
                setProfile({ name: data.firstName ? `${data.firstName} ${data.lastName?.[0]}.` : (data.name || 'Vendor'), avatar: data.photoURL || data.photoUrl || '' });
            }
        });
    }, [firestore, id, collectionName]);

    if (!profile) return <div className="h-4 w-24 bg-muted animate-pulse rounded"></div>;
    return (
        <div className="flex items-center gap-2">
            <Avatar className="h-6 w-6 border border-border/50"><AvatarImage src={profile.avatar} /><AvatarFallback>{profile.name[0]}</AvatarFallback></Avatar>
            <span className="text-xs font-bold text-foreground truncate max-w-[100px]">{profile.name}</span>
        </div>
    );
}

export default function FoodOrdersManagementPage() {
    const firestore = useFirestore();
    const { toast } = useToast();
    const [selectedInvoice, setSelectedInvoice] = React.useState<InvoiceData | null>(null);
    const [assigningOrder, setAssigningOrder] = React.useState<FoodOrder | null>(null);
    const [detailsOrder, setDetailsOrder] = React.useState<FoodOrder | null>(null);

    const ordersQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'food_orders'), orderBy('orderDate', 'desc')) : null, [firestore]);
    const { data: orders, isLoading } = useCollection<FoodOrder>(ordersQuery);

    const handleStatusUpdate = async (orderId: string, status: FoodOrder['status']) => {
        if (status === 'cancelled') {
            try {
                const result = await cancelMissionAndRefund({ missionId: orderId, missionType: 'Food', reason: 'Admin cancellation' });
                if (result.success) toast({ title: "Order Terminated", description: "Funds returned to customer wallet." });
            } catch (e: any) { toast({ variant: 'destructive', title: "Error", description: e.message }); }
            return;
        }

        try {
            const result = await updateMissionStatusAction('food', orderId, status);
            if (result.success) toast({ title: "Kitchen Synchronized", description: `Order protocol updated.` });
        } catch (e: any) { toast({ variant: 'destructive', title: "Sync Failed", description: e.message }); }
    };

    const columns: ColumnDef<FoodOrder>[] = [
      { accessorKey: 'id', header: 'Order ID', cell: ({ row }) => <span className="font-mono text-[10px] font-black uppercase text-muted-foreground">#{row.original.id.substring(0, 8).toUpperCase()}</span> },
      { accessorKey: 'userId', header: 'Customer', cell: ({ row }) => <ProfileDisplay id={row.original.userId} collectionName="users" /> },
      { accessorKey: 'vendorId', header: 'Hub', cell: ({ row }) => <ProfileDisplay id={row.original.vendorId} collectionName="vendors" /> },
      { accessorKey: 'status', header: 'Status', cell: ({ row }) => <Badge variant="outline" className="capitalize h-5 text-[9px] font-black px-2">{row.original.status}</Badge> },
      { accessorKey: 'totalAmount', header: () => <div className="text-right">Total</div>, cell: ({ row }) => <div className="text-right font-black text-primary">₣{row.original.totalAmount.toLocaleString()}</div> },
      { id: 'actions', cell: ({ row }) => (
        <div className="flex justify-end">
            <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="rounded-full"><MoreHorizontal className="h-4" /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64 rounded-2xl p-2 shadow-2xl">
                <DropdownMenuLabel className="text-[10px] font-black uppercase opacity-60">Admin SDK Override</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => setDetailsOrder(row.original)} className="gap-2 py-3"><Activity size={16} /> Technical Intel</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => handleStatusUpdate(row.original.id, 'preparing')} className="text-blue-500 font-bold">Force Preparing</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => handleStatusUpdate(row.original.id, 'ready')} className="text-purple-500 font-bold">Set Ready</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => handleStatusUpdate(row.original.id, 'delivered')} className="text-green-500 font-black">Mark Delivered</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => handleStatusUpdate(row.original.id, 'cancelled')} className="text-destructive font-bold">Terminate Mission</DropdownMenuItem>
            </DropdownMenuContent>
            </DropdownMenu>
        </div>
      )},
    ];

  return (
    <div className="w-full space-y-6 lg:space-y-8 animate-in fade-in duration-700">
        <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2.5rem]">
            <CardHeader className="bg-secondary/30 border-b border-border/10 pb-8 p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                <div className="flex items-center gap-4">
                    <div className="size-14 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-xl shadow-primary/5 border border-primary/10"><ShoppingCart size={28} /></div>
                    <div>
                        <CardTitle className="text-3xl font-black uppercase tracking-tighter">Kitchen Pulse</CardTitle>
                        <CardDescription className="text-xs font-bold uppercase tracking-widest mt-1 opacity-60">Global Eatz monitoring via privileged Admin SDK</CardDescription>
                    </div>
                </div>
                <Badge variant="outline" className="h-10 px-5 rounded-xl font-black text-[10px] bg-background/50 border-primary/20 text-primary uppercase tracking-widest"><Activity className="size-3.5 mr-2 animate-pulse" /> SDK Command Active</Badge>
            </CardHeader>
            <CardContent className="p-0">
                {isLoading ? <div className="p-20 flex justify-center"><LoadingSpinner /></div> : <DataTable columns={columns} data={orders?.filter(p => p.id !== '_init') || []} filterColumn="id" />}
            </CardContent>
        </Card>

        <Dialog open={!!detailsOrder} onOpenChange={(open) => !open && setDetailsOrder(null)}>
            <DialogContent className="max-w-xl rounded-[2.5rem] p-8 border-none shadow-2xl">
                <DialogHeader className="mb-6"><DialogTitle className="text-2xl font-black uppercase tracking-tighter">Mission Intelligence</DialogTitle></DialogHeader>
                {detailsOrder && (
                    <div className="space-y-6">
                        <div className="bg-secondary/30 rounded-[1.5rem] p-6 border border-border/50">
                            <p className="text-[10px] font-black uppercase tracking-widest text-primary mb-4">Basket Node</p>
                            {detailsOrder.items?.map((item, i) => (
                                <div key={i} className="flex justify-between py-2 border-b last:border-0 border-border/10">
                                    <span className="text-sm font-bold">{item.quantity}x {item.name}</span>
                                    <span className="text-sm font-black text-primary">₣{item.price?.toLocaleString()}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
                <div className="pt-6 flex justify-end"><Button variant="ghost" onClick={() => setDetailsOrder(null)} className="font-black uppercase tracking-widest text-[10px]">Close Audit</Button></div>
            </DialogContent>
        </Dialog>

        <InvoiceDialog isOpen={!!selectedInvoice} onOpenChange={(open) => !open && setSelectedInvoice(null)} data={selectedInvoice} />
    </div>
  );
}
