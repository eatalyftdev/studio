'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, ArrowUpDown, Clock, ShoppingBag, ShoppingCart } from 'lucide-react';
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
import { collection, collectionGroup, query, orderBy, doc, getDoc, updateDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';

type FoodOrder = {
  id: string;
  userId: string;
  vendorId: string;
  totalAmount: number;
  status: 'pending' | 'preparing' | 'ready' | 'out_for_delivery' | 'delivered' | 'cancelled';
  orderDate: any;
  items?: { name: string; quantity: number }[];
};

const NameDisplay = ({ id, collectionName }: { id: string, collectionName: string }) => {
    const firestore = useFirestore();
    const [name, setName] = React.useState('Loading...');

    React.useEffect(() => {
        if (!firestore || !id) return;
        const fetchName = async () => {
            const ref = doc(firestore, collectionName, id);
            const snap = await getDoc(ref);
            if (snap.exists()) {
                const data = snap.data();
                setName(data.firstName ? `${data.firstName} ${data.lastName?.[0] || ''}.` : (data.name || 'Unknown'));
            } else {
                setName('Not Found');
            }
        };
        fetchName();
    }, [firestore, id, collectionName]);

    return <span>{name}</span>;
}

const getColumns = (handleStatusUpdate: (id: string, status: FoodOrder['status']) => void): ColumnDef<FoodOrder>[] => [
  {
    accessorKey: 'id',
    header: 'Order ID',
    cell: ({ row }) => <span className="font-mono text-xs uppercase">#{row.original.id.substring(0, 8)}</span>
  },
  {
    accessorKey: 'userId',
    header: 'Customer',
    cell: ({ row }) => <NameDisplay id={row.original.userId} collectionName="users" />
  },
  {
    accessorKey: 'vendorId',
    header: 'Vendor',
    cell: ({ row }) => <NameDisplay id={row.original.vendorId} collectionName="vendors" />
  },
  {
    accessorKey: 'orderDate',
    header: 'Date',
    cell: ({ row }) => {
        const { orderDate } = row.original;
        if (!orderDate) return 'N/A';
        const date = orderDate.toDate ? orderDate.toDate() : new Date(orderDate);
        return format(date, 'MMM d, p');
    }
  },
   {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => {
        const status = row.original.status;
        const variant = status === 'delivered' ? 'default' : (status === 'cancelled' ? 'destructive' : 'secondary');
        return <Badge variant={variant} className="capitalize">{status.replace('_', ' ')}</Badge>
    },
  },
   {
    accessorKey: 'totalAmount',
    header: ({ column }) => (
        <div className="text-right">
             <Button variant="ghost" onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}>
                Amount <ArrowUpDown className="ml-2 h-4 w-4" />
            </Button>
        </div>
    ),
    cell: ({ row }) => <div className="text-right font-bold text-primary">₣{row.original.totalAmount.toFixed(2)}</div>
  },
  {
    id: 'actions',
    cell: ({ row }) => {
      const order = row.original;
      return (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="h-8 w-8 p-0">
              <span className="sr-only">Open menu</span>
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Actions</DropdownMenuLabel>
            <DropdownMenuItem disabled>View Order Items</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-[10px] uppercase font-bold text-muted-foreground">Update Status</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => handleStatusUpdate(order.id, 'preparing')}>Mark Preparing</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => handleStatusUpdate(order.id, 'delivered')}>Mark Delivered</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => handleStatusUpdate(order.id, 'cancelled')} className="text-destructive">Cancel Order</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      );
    },
  },
];

export default function FoodOrdersManagementPage() {
    const firestore = useFirestore();
    const { toast } = useToast();

    const ordersQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        // Using collectionGroup to aggregate orders from all vendors
        return query(collectionGroup(firestore, 'food_orders'), orderBy('orderDate', 'desc'));
    }, [firestore]);

    const { data: orders, isLoading } = useCollection<FoodOrder>(ordersQuery);

    const handleStatusUpdate = async (orderId: string, status: FoodOrder['status']) => {
        if (!firestore) return;
        
        // Note: For collectionGroup updates, we need to find the full path. 
        // In this architecture, orders are under /vendors/{vendorId}/food_orders/{orderId}
        const order = orders?.find(o => o.id === orderId);
        if (!order) return;

        const orderRef = doc(firestore, 'vendors', order.vendorId, 'food_orders', orderId);
        try {
            await updateDoc(orderRef, { status });
            toast({ title: "Order Updated", description: `Status changed to ${status}.` });
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Update Failed", description: error.message });
        }
    };
    
    const columns = React.useMemo(() => getColumns(handleStatusUpdate), [orders]);
    const filteredOrders = orders?.filter(p => p.id !== '_init') || [];

  return (
    <div className="flex-1 space-y-4">
        <Card className="border-none shadow-sm bg-card">
            <CardHeader className="pb-4">
                <div className="flex items-center gap-3 mb-2">
                    <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                        <ShoppingCart size={20} />
                    </div>
                    <div>
                        <CardTitle className="text-2xl font-black uppercase tracking-tight">Food Orders</CardTitle>
                        <CardDescription className="text-xs font-bold uppercase tracking-widest mt-1">Cross-vendor kitchen monitoring</CardDescription>
                    </div>
                </div>
            </CardHeader>
            <CardContent>
            {isLoading ? <LoadingSpinner /> : (
                <DataTable columns={columns} data={filteredOrders} filterColumn="id" />
            )}
            </CardContent>
        </Card>
    </div>
  );
}
