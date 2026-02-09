'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, ArrowUpDown, Clock, ShoppingBag, ShoppingCart, Receipt, Utensils, User, Activity, BellRing, CheckCircle, Package, Trash2, ShieldAlert, MapPin, Truck } from 'lucide-react';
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

type Agent = {
    id: string;
    firstName: string;
    lastName: string;
};

const ProfileDisplay = ({ id, collectionName }: { id: string, collectionName: string }) => {
    const firestore = useFirestore();
    const [profile, setProfile] = React.useState<{ name: string; avatar: string } | null>(null);

    React.useEffect(() => {
        if (!firestore || !id) return;
        const fetchProfile = async () => {
            const ref = doc(firestore, collectionName, id);
            const snap = await getDoc(ref);
            if (snap.exists()) {
                const data = snap.data();
                setProfile({
                    name: data.firstName ? `${data.firstName} ${data.lastName?.[0] || ''}.` : (data.name || 'Vendor'),
                    avatar: data.photoURL || data.photoUrl || ''
                });
            } else {
                setProfile({ name: 'N/A', avatar: '' });
            }
        };
        fetchProfile();
    }, [firestore, id, collectionName]);

    if (!profile) return <div className="h-4 w-24 bg-muted animate-pulse rounded"></div>;

    return (
        <div className="flex items-center gap-2">
            <Avatar className="h-6 w-6 border border-border/50">
                <AvatarImage src={profile.avatar} />
                <AvatarFallback className="text-[10px] font-black">{profile.name[0]}</AvatarFallback>
            </Avatar>
            <span className="text-xs font-bold text-foreground truncate max-w-[100px]">{profile.name}</span>
        </div>
    );
}

function AssignAgentDialog({ order, onAssign, onOpenChange }: { order: FoodOrder, onAssign: () => void, onOpenChange: (open: boolean) => void }) {
    const { toast } = useToast();
    const [selectedAgent, setSelectedAgent] = React.useState<string | null>(null);
    const firestore = useFirestore();
    const [isAssigning, setIsAssigning] = React.useState(false);

    const agentsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'agents'), where('availability', '==', 'available'));
    }, [firestore]);
    const { data: availableAgents } = useCollection<Agent>(agentsQuery);

    const handleAssign = async () => {
        if (!selectedAgent || !firestore) {
            toast({ title: "Please select an agent.", variant: "destructive" });
            return;
        }

        setIsAssigning(true);
        const orderRef = doc(firestore, 'food_orders', order.id);
        const agentRef = doc(firestore, 'agents', selectedAgent);

        try {
            await runTransaction(firestore, async (tx) => {
                const orderSnap = await tx.get(orderRef);
                const agentSnap = await tx.get(agentRef);

                if (!orderSnap.exists()) {
                    throw new Error("Order not found.");
                }
                if (!agentSnap.exists() || agentSnap.data()?.availability !== 'available') {
                    throw new Error("Selected agent is no longer available.");
                }

                tx.update(orderRef, { 
                    agentId: selectedAgent, 
                    status: 'out_for_delivery',
                    assignedBy: 'dispatch'
                });
                tx.update(agentRef, { 
                    availability: 'busy', 
                    currentJobId: order.id 
                });
            });

            toast({ title: "Success", description: `Courier assigned to culinary delivery.` });
            onAssign();

        } catch (error: any) {
            toast({ title: "Assignment Failed", description: error.message, variant: "destructive" });
        } finally {
            setIsAssigning(false);
            onOpenChange(false);
        }
    };

    return (
        <div className="space-y-4">
            <p className="text-sm text-muted-foreground">Select an available agent to deliver this order from the restaurant.</p>
            <Select onValueChange={setSelectedAgent}>
                <SelectTrigger>
                    <SelectValue placeholder="Choose an agent..." />
                </SelectTrigger>
                <SelectContent>
                    {availableAgents?.filter(a => a.id !== '_init').map(agent => (
                        <SelectItem key={agent.id} value={agent.id}>
                            {agent.firstName} {agent.lastName}
                        </SelectItem>
                    ))}
                    {availableAgents?.filter(a => a.id !== '_init').length === 0 && <p className="p-4 text-sm text-muted-foreground text-center">No online couriers.</p>}
                </SelectContent>
            </Select>
            <Button onClick={handleAssign} disabled={!selectedAgent || isAssigning} className="w-full h-12 font-black uppercase tracking-widest text-xs">
                {isAssigning ? 'Assigning...' : 'Confirm Assignment'}
            </Button>
        </div>
    );
}

const getColumns = (
  handleStatusUpdate: (id: string, status: FoodOrder['status']) => void,
  handleViewInvoice: (order: FoodOrder) => void,
  openAssignDialog: (order: FoodOrder) => void,
  openDetailsDialog: (order: FoodOrder) => void
): ColumnDef<FoodOrder>[] => [
  {
    accessorKey: 'id',
    header: 'Order ID',
    cell: ({ row }) => <span className="font-mono text-[10px] font-black uppercase text-muted-foreground">#{row.original.id.substring(0, 8).toUpperCase()}</span>
  },
  {
    accessorKey: 'userId',
    header: 'Customer',
    cell: ({ row }) => <ProfileDisplay id={row.original.userId} collectionName="users" />
  },
  {
    accessorKey: 'vendorId',
    header: 'Restaurant Hub',
    cell: ({ row }) => <ProfileDisplay id={row.original.vendorId} collectionName="vendors" />
  },
  {
    accessorKey: 'orderDate',
    header: 'Sync Date',
    cell: ({ row }) => {
        const { orderDate } = row.original;
        if (!orderDate) return 'N/A';
        const date = orderDate.toDate ? orderDate.toDate() : (orderDate.seconds ? new Date(orderDate.seconds * 1000) : new Date(orderDate));
        
        if (isNaN(date.getTime())) {
            return <span className="text-[10px] font-bold text-muted-foreground uppercase">Invalid</span>;
        }
        
        return <span className="text-[10px] font-bold text-muted-foreground uppercase whitespace-nowrap">{format(date, 'MMM d, p')}</span>;
    }
  },
   {
    accessorKey: 'status',
    header: 'Protocol State',
    cell: ({ row }) => {
        const status = row.original.status;
        const config = {
            pending: 'bg-orange-500/10 text-orange-500 border-orange-500/20',
            preparing: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
            ready: 'bg-purple-500/10 text-purple-500 border-purple-500/20',
            out_for_delivery: 'bg-indigo-500/10 text-indigo-500 border-indigo-500/20',
            delivered: 'bg-green-500/10 text-green-500 border-green-500/20',
            cancelled: 'bg-destructive/10 text-destructive border-destructive/20'
        };
        return <Badge variant="outline" className={cn("capitalize h-5 text-[9px] font-black px-2 tracking-widest", config[status] || 'default')}>{status.replace('_', ' ')}</Badge>
    },
  },
   {
    accessorKey: 'totalAmount',
    header: ({ column }) => (
        <div className="text-right">
             <Button variant="ghost" onClick={() => column.toggleSorting(column.getIsSorted() === "asc")} className="text-[10px] font-bold uppercase tracking-widest">
                Settlement <ArrowUpDown className="ml-2 h-3 w-3" />
            </Button>
        </div>
    ),
    cell: ({ row }) => <div className="text-right font-black text-primary">₣{row.original.totalAmount.toLocaleString()}</div>
  },
  {
    id: 'actions',
    cell: ({ row }) => {
      const order = row.original;
      return (
        <div className="flex justify-end">
            <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="h-9 w-9 p-0 hover:bg-secondary rounded-xl transition-all">
                <MoreHorizontal className="h-5 w-5" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64 rounded-2xl p-2 shadow-2xl border-border/50">
                <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground px-3 py-2.5">Administrative Audit</DropdownMenuLabel>
                <DropdownMenuItem onSelect={() => handleViewInvoice(order)} className="gap-3 py-3 px-3 rounded-xl cursor-pointer">
                    <Receipt size={16} /> View Official Invoice
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => openDetailsDialog(order)} className="gap-3 py-3 px-3 rounded-xl cursor-pointer">
                    <Activity size={16} /> Operational Intel
                </DropdownMenuItem>
                <DropdownMenuSeparator className="opacity-50" />
                <DropdownMenuLabel className="text-[9px] uppercase font-bold text-muted-foreground px-3 py-2">Mission Override</DropdownMenuLabel>
                <DropdownMenuItem onSelect={() => handleStatusUpdate(order.id, 'preparing')} className="gap-3 py-3 px-3 rounded-xl cursor-pointer text-blue-500 font-bold">
                    <BellRing size={16} /> Force Preparing
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => handleStatusUpdate(order.id, 'ready')} className="gap-3 py-3 px-3 rounded-xl cursor-pointer text-purple-500 font-bold">
                    <CheckCircle size={16} /> Mark Culinary Ready
                </DropdownMenuItem>
                <DropdownMenuItem disabled={!!order.agentId} onClick={() => openAssignDialog(order)} className="gap-3 py-3 px-3 rounded-xl cursor-pointer text-primary font-black">
                    <Truck size={16} /> Manual Dispatch
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => handleStatusUpdate(order.id, 'delivered')} className="text-green-500 font-black gap-3 py-3 px-3 rounded-xl cursor-pointer">
                    <Package size={16} /> Mark Delivered
                </DropdownMenuItem>
                <DropdownMenuSeparator className="opacity-50" />
                <DropdownMenuItem onSelect={() => handleStatusUpdate(order.id, 'cancelled')} className="text-destructive font-bold gap-3 py-3 px-3 rounded-xl cursor-pointer">
                    <Trash2 size={16} /> Terminate & Refund
                </DropdownMenuItem>
            </DropdownMenuContent>
            </DropdownMenu>
        </div>
      );
    },
  },
];

export default function FoodOrdersManagementPage() {
    const firestore = useFirestore();
    const { toast } = useToast();
    const [selectedInvoice, setSelectedInvoice] = React.useState<InvoiceData | null>(null);
    const [assigningOrder, setAssigningOrder] = React.useState<FoodOrder | null>(null);
    const [detailsOrder, setDetailsOrder] = React.useState<FoodOrder | null>(null);

    const ordersQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'food_orders'), orderBy('orderDate', 'desc'));
    }, [firestore]);

    const { data: orders, isLoading } = useCollection<FoodOrder>(ordersQuery);

    const handleStatusUpdate = async (orderId: string, status: FoodOrder['status']) => {
        if (!firestore) return;
        
        if (status === 'cancelled') {
            try {
                const result = await cancelMissionAndRefund({
                    missionId: orderId,
                    missionType: 'Food',
                    reason: 'Administrative termination'
                });
                if (result.success) {
                    toast({ title: "Order Cancelled", description: "Payment has been returned to the customer's wallet." });
                } else {
                    throw new Error(result.error);
                }
            } catch (error: any) {
                toast({ variant: 'destructive', title: "Cancellation Failed", description: error.message });
            }
            return;
        }

        const orderRef = doc(firestore, 'food_orders', orderId);
        try {
            await updateDoc(orderRef, { status });
            toast({ title: "Kitchen Synchronized", description: `Order protocol changed to ${status.replace('_', ' ')}.` });
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Update Failed", description: error.message });
        }
    };

    const handleViewInvoice = async (order: FoodOrder) => {
        if (!firestore) return;
        
        const userRef = doc(firestore, 'users', order.userId);
        const vendorRef = doc(firestore, 'vendors', order.vendorId);
        
        const [userSnap, vendorSnap] = await Promise.all([
            getDoc(userRef),
            getDoc(vendorRef)
        ]);

        const userData = userSnap.exists() ? userSnap.data() : null;
        const vendorData = vendorSnap.exists() ? vendorSnap.data() : null;

        const orderDate = order.orderDate?.toDate ? order.orderDate.toDate() : (order.orderDate?.seconds ? new Date(order.orderDate.seconds * 1000) : new Date());

        const invoiceData: InvoiceData = {
            id: order.id,
            date: orderDate,
            status: order.status,
            type: 'Food Order',
            customer: {
                name: userData ? `${userData.firstName} ${userData.lastName}` : 'Guest Customer',
                email: userData?.email,
                phone: userData?.phoneNumber,
                address: order.deliveryAddress,
            },
            provider: {
                name: vendorData?.name || 'Eatz Partner Hub',
                details: 'Verified Culinary Node Node-AM-04',
            },
            items: order.items?.map(i => ({
                description: i.name,
                quantity: i.quantity,
                price: i.price || (order.totalAmount / (order.items?.length || 1)),
            })) || [
                { description: 'Integrated Culinary Service', quantity: 1, price: order.totalAmount * 0.9 }
            ],
            subtotal: order.totalAmount * 0.9,
            tax: order.totalAmount * 0.05,
            fees: order.totalAmount * 0.05,
            total: order.totalAmount,
            notes: `Official Eatz culinary receipt. Prepared with care by ${vendorData?.name || 'a verified partner'}. This order is subject to Eatalyft food quality standards.`,
        };

        setSelectedInvoice(invoiceData);
    };
    
    const columns = React.useMemo(() => getColumns(handleStatusUpdate, handleViewInvoice, setAssigningOrder, setDetailsOrder), []);
    const filteredOrders = orders?.filter(p => p.id !== '_init') || [];

  return (
    <div className="w-full space-y-6 lg:space-y-8 animate-in fade-in duration-700">
        <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2.5rem]">
            <CardHeader className="bg-secondary/30 border-b border-border/10 pb-8 p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                <div className="flex items-center gap-4">
                    <div className="size-14 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-xl shadow-primary/5 border border-primary/10">
                        <ShoppingCart size={28} />
                    </div>
                    <div>
                        <CardTitle className="text-3xl font-black uppercase tracking-tighter">Culinary Audit</CardTitle>
                        <CardDescription className="text-xs font-bold uppercase tracking-widest mt-1 opacity-60">Global Eatz order monitoring & manual dispatch</CardDescription>
                    </div>
                </div>
                <Badge variant="outline" className="h-10 px-5 rounded-xl font-black text-[10px] uppercase tracking-[0.3em] bg-background/50 border-primary/20 text-primary">
                    <Activity className="size-3.5 mr-2 animate-pulse" /> Live Kitchen Sync
                </Badge>
            </CardHeader>
            <CardContent className="p-0">
                {isLoading ? <div className="p-20 flex justify-center"><LoadingSpinner /></div> : (
                    <div className="overflow-x-auto no-scrollbar">
                        <DataTable columns={columns} data={filteredOrders} filterColumn="id" />
                    </div>
                )}
            </CardContent>
        </Card>

        <Dialog open={!!assigningOrder} onOpenChange={(open) => !open && setAssigningOrder(null)}>
            <DialogContent className="max-w-md rounded-[2.5rem] p-0 overflow-hidden border-none shadow-2xl">
                <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10">
                    <DialogTitle className="font-black text-2xl uppercase tracking-tighter flex items-center gap-3">
                        <Truck className="text-primary size-6" /> Manual Dispatch
                    </DialogTitle>
                    <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">Order Audit #{assigningOrder?.id.substring(0,8).toUpperCase()}</DialogDescription>
                </DialogHeader>
                <div className="p-8">
                    {assigningOrder && (
                        <AssignAgentDialog 
                            order={assigningOrder} 
                            onAssign={() => setAssigningOrder(null)}
                            onOpenChange={(open) => !open && setAssigningOrder(null)}
                        />
                    )}
                </div>
            </DialogContent>
        </Dialog>

        <Dialog open={!!detailsOrder} onOpenChange={(open) => !open && setDetailsOrder(null)}>
            <DialogContent className="max-w-xl rounded-[2.5rem] p-0 overflow-hidden border-none shadow-2xl">
                <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10">
                    <DialogTitle className="font-black text-2xl uppercase tracking-tighter">Mission Intelligence</DialogTitle>
                    <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">Culinary segment technical overview</DialogDescription>
                </DialogHeader>
                <div className="p-8 space-y-8">
                    {detailsOrder && (
                        <>
                            <div className="space-y-4">
                                <p className="text-[10px] font-black uppercase tracking-[0.3em] text-primary ml-1">Basket Manifest</p>
                                <div className="bg-secondary/30 rounded-[1.5rem] p-6 border border-border/50 shadow-inner">
                                    {detailsOrder.items?.map((item, i) => (
                                        <div key={i} className="flex justify-between items-center py-3 border-b last:border-b-0 border-border/20">
                                            <span className="text-sm font-bold uppercase tracking-tight">{item.quantity}x {item.name}</span>
                                            <span className="text-sm font-black text-primary">₣{item.price?.toLocaleString()}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-8 pt-4">
                                <div className="space-y-2">
                                    <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">Delivery Terminal</p>
                                    <div className="flex items-start gap-3">
                                        <MapPin className="size-4 text-primary shrink-0 mt-0.5" />
                                        <p className="text-sm font-bold leading-relaxed">{detailsOrder.deliveryAddress || 'Verified Eatalyft Hub'}</p>
                                    </div>
                                </div>
                                <div className="space-y-2 text-right">
                                    <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">Agent Assignment</p>
                                    <Badge variant="outline" className={cn("uppercase text-[10px] h-6 font-black tracking-widest px-3", detailsOrder.agentId ? 'text-green-500 border-green-500/20' : 'text-orange-500 border-orange-500/20')}>
                                        {detailsOrder.agentId ? 'Active Courier' : 'Hub Searching...'}
                                    </Badge>
                                </div>
                            </div>
                        </>
                    )}
                </div>
                <div className="p-6 bg-secondary/10 flex justify-end border-t border-border/50">
                    <Button variant="ghost" onClick={() => setDetailsOrder(null)} className="font-black text-[10px] uppercase tracking-widest rounded-xl h-10 px-6">Close Audit</Button>
                </div>
            </DialogContent>
        </Dialog>

        <InvoiceDialog 
            isOpen={!!selectedInvoice} 
            onOpenChange={(open) => !open && setSelectedInvoice(null)} 
            data={selectedInvoice} 
        />
    </div>
  );
}
