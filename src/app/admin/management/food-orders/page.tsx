
'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, ArrowUpDown, Clock, ShoppingBag, ShoppingCart, Receipt, Utensils, User, Activity } from 'lucide-react';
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
import { collection, collectionGroup, query, orderBy, doc, getDoc, updateDoc, where, runTransaction } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import InvoiceDialog, { type InvoiceData } from '@/components/admin/invoice-dialog';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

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
        if (!selectedPartner || !firestore) {
            toast({ title: "Please select an agent.", variant: "destructive" });
            return;
        }

        setIsAssigning(true);
        const orderRef = doc(firestore, 'vendors', order.vendorId, 'food_orders', order.id);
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
  handleStatusUpdate: (id: string, vendorId: string, status: FoodOrder['status']) => void,
  handleViewInvoice: (order: FoodOrder) => void,
  openAssignDialog: (order: FoodOrder) => void,
  openDetailsDialog: (order: FoodOrder) => void
): ColumnDef<FoodOrder>[] => [
  {
    accessorKey: 'id',
    header: 'Order ID',
    cell: ({ row }) => <span className="font-mono text-[10px] font-black uppercase text-muted-foreground">#{row.original.id.substring(0, 8)}</span>
  },
  {
    accessorKey: 'userId',
    header: 'Customer',
    cell: ({ row }) => <ProfileDisplay id={row.original.userId} collectionName="users" />
  },
  {
    accessorKey: 'vendorId',
    header: 'Restaurant',
    cell: ({ row }) => <ProfileDisplay id={row.original.vendorId} collectionName="vendors" />
  },
  {
    accessorKey: 'orderDate',
    header: 'Date',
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
    header: 'Status',
    cell: ({ row }) => {
        const status = row.original.status;
        const variant = status === 'delivered' ? 'default' : (status === 'cancelled' ? 'destructive' : 'secondary');
        return <Badge variant={variant} className="capitalize h-5 text-[9px] font-black px-2 tracking-tighter">{status.replace('_', ' ')}</Badge>
    },
  },
   {
    accessorKey: 'totalAmount',
    header: ({ column }) => (
        <div className="text-right">
             <Button variant="ghost" onClick={() => column.toggleSorting(column.getIsSorted() === "asc")} className="text-[10px] font-bold uppercase tracking-widest">
                Amount <ArrowUpDown className="ml-2 h-3 w-3" />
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
                <Button variant="ghost" className="h-8 w-8 p-0 hover:bg-secondary rounded-full">
                <span className="sr-only">Open menu</span>
                <MoreHorizontal className="h-4 w-4" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 rounded-xl">
                <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Kitchen Context</DropdownMenuLabel>
                <DropdownMenuItem onSelect={() => handleViewInvoice(order)}>
                <Receipt className="mr-2 h-4 w-4" /> View Invoice
                </DropdownMenuItem>
                <DropdownMenuItem disabled={!!order.agentId} onClick={() => openAssignDialog(order)}>
                    Assign to Courier
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => openDetailsDialog(order)}>View Details</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-[9px] uppercase font-bold text-muted-foreground">Manual Override</DropdownMenuLabel>
                <DropdownMenuItem onSelect={() => handleStatusUpdate(order.id, order.vendorId, 'preparing')}>Set Preparing</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => handleStatusUpdate(order.id, order.vendorId, 'ready')}>Set Ready</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => handleStatusUpdate(order.id, order.vendorId, 'delivered')} className="text-green-500">Force Delivered</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => handleStatusUpdate(order.id, order.vendorId, 'cancelled')} className="text-destructive">Void Order</DropdownMenuItem>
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
        return query(collectionGroup(firestore, 'food_orders'), orderBy('orderDate', 'desc'));
    }, [firestore]);

    const { data: orders, isLoading } = useCollection<FoodOrder>(ordersQuery);

    const handleStatusUpdate = async (orderId: string, vendorId: string, status: FoodOrder['status']) => {
        if (!firestore) return;
        const orderRef = doc(firestore, 'vendors', vendorId, 'food_orders', orderId);
        try {
            await updateDoc(orderRef, { status });
            toast({ title: "Kitchen Updated", description: `Order status changed to ${status.replace('_', ' ')}.` });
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
                name: 'Eatz Culinary Partner',
                details: vendorData?.name || 'Restaurant Partner',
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
        <Card className="border-none shadow-sm bg-card overflow-hidden">
            <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                        <ShoppingCart size={20} />
                    </div>
                    <div>
                        <CardTitle className="text-xl font-black uppercase tracking-tight">Culinary Audit</CardTitle>
                        <CardDescription className="text-xs font-bold uppercase tracking-widest mt-1">Real-time monitoring of all Eatz orders</CardDescription>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" className="h-9 rounded-lg font-bold text-xs uppercase tracking-widest">
                        <Utensils className="size-3 mr-2" /> Live Kitchens
                    </Button>
                </div>
            </CardHeader>
            <CardContent className="p-0">
                {isLoading ? <div className="p-12"><LoadingSpinner /></div> : (
                    <div className="overflow-x-auto">
                        <DataTable columns={columns} data={filteredOrders} filterColumn="id" />
                    </div>
                )}
            </CardContent>
        </Card>

        <Dialog open={!!assigningOrder} onOpenChange={(open) => !open && setAssigningOrder(null)}>
            <DialogContent className="max-w-md rounded-2xl p-6">
                <DialogHeader className="mb-4">
                    <DialogTitle className="font-black text-xl uppercase tracking-tighter flex items-center gap-2">
                        <Activity className="text-primary size-5" /> Culinary Dispatch
                    </DialogTitle>
                    <DialogDescription className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">ORDER AUDIT #{assigningOrder?.id.substring(0,8).toUpperCase()}</DialogDescription>
                </DialogHeader>
                {assigningOrder && (
                    <AssignAgentDialog 
                        order={assigningOrder} 
                        onAssign={() => setAssigningOrder(null)}
                        onOpenChange={(open) => !open && setAssigningOrder(null)}
                    />
                )}
            </DialogContent>
        </Dialog>

        <Dialog open={!!detailsOrder} onOpenChange={(open) => !open && setDetailsOrder(null)}>
            <DialogContent className="max-w-xl rounded-2xl p-0 overflow-hidden border-none shadow-2xl">
                <DialogHeader className="p-6 bg-secondary/30 border-b">
                    <DialogTitle className="font-black text-xl uppercase tracking-tighter">Order Intelligence</DialogTitle>
                    <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest">Culinary segment overview</DialogDescription>
                </DialogHeader>
                <div className="p-6 pt-4 space-y-6">
                    {detailsOrder && (
                        <>
                            <div className="space-y-3">
                                <p className="text-[10px] font-black uppercase tracking-widest text-primary">Basket Contents</p>
                                <div className="bg-secondary/30 rounded-xl p-4 border border-border/50">
                                    {detailsOrder.items?.map((item, i) => (
                                        <div key={i} className="flex justify-between items-center py-2 border-b last:border-b-0 border-border/20">
                                            <span className="text-sm font-bold">{item.quantity}x {item.name}</span>
                                            <span className="text-sm font-black text-primary">₣{item.price?.toLocaleString()}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4 border-t border-border/50 pt-4">
                                <div className="space-y-1">
                                    <p className="text-[10px] font-bold text-muted-foreground uppercase">Delivery Terminal</p>
                                    <p className="text-sm font-medium">{detailsOrder.deliveryAddress || 'Default Location'}</p>
                                </div>
                                <div className="space-y-1 text-right">
                                    <p className="text-[10px] font-bold text-muted-foreground uppercase">Agent Assignment</p>
                                    <p className="text-sm font-black">{detailsOrder.agentId ? 'Active Courier' : 'Searching...'}</p>
                                </div>
                            </div>
                        </>
                    )}
                </div>
                <div className="p-4 bg-secondary/10 flex justify-end border-t">
                    <Button variant="ghost" onClick={() => setDetailsOrder(null)} className="font-bold text-xs uppercase tracking-widest">Close Record</Button>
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
