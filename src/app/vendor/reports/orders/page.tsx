
'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, doc, getDoc, where } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, ArrowUpDown } from 'lucide-react';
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
import { DataTable } from '@/app/admin/management/users/data-table';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';
import LoadingSpinner from '@/components/loading-spinner';
import { format } from 'date-fns';

type Order = {
  id: string;
  userId: string;
  totalAmount: number;
  status: string;
  items?: { name: string; quantity: number }[];
  orderDate: { toDate: () => Date };
};

const UserDisplay = ({ userId }: { userId: string }) => {
  const firestore = useFirestore();
  const [name, setName] = React.useState('Loading...');
  
  React.useEffect(() => {
    if (!firestore || !userId) return;
    const userRef = doc(firestore, 'users', userId);
    getDoc(userRef).then(docSnap => {
      if (docSnap.exists()) {
        setName(docSnap.data().firstName || 'Customer');
      } else {
        setName('Unknown User');
      }
    });
  }, [firestore, userId]);
  
  return <span>{name}</span>;
};

const getColumns = (
    toast: (options: any) => void
): ColumnDef<Order>[] => [
  {
    accessorKey: 'id',
    header: ({ column }) => (
      <Button variant="ghost" onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}>
        Order ID <ArrowUpDown className="ml-2 h-4 w-4" />
      </Button>
    ),
    cell: ({ row }) => <span className="font-mono">#{row.original.id.substring(0, 6)}...</span>,
  },
  {
    accessorKey: 'userId',
    header: 'Customer',
    cell: ({ row }) => <UserDisplay userId={row.original.userId} />,
  },
   {
    accessorKey: 'orderDate',
    header: 'Date',
    cell: ({ row }) => {
        const d = row.original.orderDate?.toDate?.() || new Date();
        return format(d, 'PPP');
    },
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => <Badge variant={row.original.status === 'delivered' ? 'default' : 'secondary'} className="capitalize">{row.original.status}</Badge>,
  },
  {
    accessorKey: 'totalAmount',
    header: ({ column }) => (
        <div className="text-right">
            <Button
                variant="ghost"
                onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
            >
                Amount
                <ArrowUpDown className="ml-2 h-4 w-4" />
            </Button>
        </div>
    ),
    cell: ({ row }) => <div className="text-right font-bold">₣{row.original.totalAmount.toFixed(2)}</div>,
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
            <DropdownMenuItem onClick={() => {
                const itemsList = order.items?.map(i => `${i.quantity}x ${i.name}`).join(', ') || 'No items listed';
                toast({
                    title: `Order #${order.id.substring(0,6)}`,
                    description: itemsList,
                });
            }}>
              View Details
            </DropdownMenuItem>
             <DropdownMenuItem disabled>Contact Customer</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      );
    },
  },
];

export default function VendorOrderReportsPage() {
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const [isDark, setIsDark] = React.useState(true);

  React.useEffect(() => {
      const theme = localStorage.getItem('theme') || 'dark';
      setIsDark(theme === 'dark');
  }, []);

  const ordersQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    // Updated path to top-level collection with vendorId filter
    return query(
        collection(firestore, 'food_orders'), 
        where('vendorId', '==', user.uid),
        orderBy('orderDate', 'desc')
    );
  }, [firestore, user]);

  const { data: orders, isLoading: areOrdersLoading } = useCollection<Order>(ordersQuery);

  const columns = React.useMemo(() => getColumns(toast), [toast]);

  if (isUserLoading || areOrdersLoading) {
      return <LoadingSpinner />
  }

  if (!user) {
      router.push('/vendor/login');
      return <LoadingSpinner />;
  }
  
  const filteredOrders = orders?.filter(o => o.id !== '_init') || [];

  return (
    <div className={cn("flex-1 space-y-4 p-4 pt-6 md:p-8 min-h-screen", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>
       <div className="flex items-center justify-between mb-6">
            <h2 className="text-3xl font-bold tracking-tight">Order Reports</h2>
             <Button variant="outline" onClick={() => router.back()}>Back to Dashboard</Button>
       </div>
      <Card>
        <CardHeader>
          <CardTitle>All Orders</CardTitle>
          <CardDescription>View and manage all historical orders for your restaurant.</CardDescription>
        </CardHeader>
        <CardContent>
          {filteredOrders.length > 0 ? (
            <DataTable columns={columns} data={filteredOrders} filterColumn="id" />
          ) : (
            <p className="text-center text-muted-foreground py-10">No orders found.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
