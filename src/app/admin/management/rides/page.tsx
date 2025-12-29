
'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, ArrowUpDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Badge } from '@/components/ui/badge';
import { DataTable } from '../users/data-table';
import { useToast } from '@/hooks/use-toast';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { format } from 'date-fns';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, doc, getDoc, query, orderBy } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';

type Ride = {
  id: string;
  userId: string;
  driverId?: string;
  status: 'searching' | 'matched' | 'in_progress' | 'completed' | 'cancelled';
  fare: number;
  createdAt: any; // More flexible type for createdAt
};

const UserDisplay = ({ userId, label }: { userId?: string, label: string }) => {
    const firestore = useFirestore();
    const [name, setName] = React.useState('N/A');
    const collectionName = label === 'Customer' ? 'users' : 'drivers';

    React.useEffect(() => {
        if (!firestore || !userId) {
            setName('N/A');
            return;
        };
        const fetchUser = async () => {
            const userRef = doc(firestore, collectionName, userId);
            const userSnap = await getDoc(userRef);
            if (userSnap.exists()) {
                const userData = userSnap.data();
                setName(`${userData.firstName} ${userData.lastName?.[0] || ''}.`);
            } else {
                 setName('Not Found');
            }
        };
        fetchUser();
    }, [firestore, userId, collectionName]);

    return <span>{name}</span>;
}

const getColumns = (): ColumnDef<Ride>[] => [
  {
    accessorKey: 'id',
    header: 'Ride ID',
    cell: ({ row }) => <span className="font-mono text-xs">{row.original.id}</span>
  },
  {
    accessorKey: 'userId',
    header: 'Customer',
    cell: ({ row }) => <UserDisplay userId={row.original.userId} label="Customer" />
  },
  {
    accessorKey: 'driverId',
    header: 'Driver',
    cell: ({ row }) => <UserDisplay userId={row.original.driverId} label="Driver" />
  },
  {
    accessorKey: 'createdAt',
    header: 'Date',
    cell: ({ row }) => {
        const { createdAt } = row.original;
        if (!createdAt) return 'N/A';
        // Handle both Firestore Timestamp and serialized objects/strings
        const date = createdAt.toDate ? createdAt.toDate() : new Date(createdAt);
        try {
            return format(date, 'PPP');
        } catch {
            return 'Invalid Date';
        }
    }
  },
   {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => {
        const status = row.original.status;
        const variant = status === 'completed' ? 'default' : (status === 'cancelled' ? 'destructive' : 'secondary');
        return <Badge variant={variant} className="capitalize">{status.replace('_', ' ')}</Badge>
    },
  },
   {
    accessorKey: 'fare',
    header: ({ column }) => (
        <div className="text-right">
             <Button variant="ghost" onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}>
                Fare <ArrowUpDown className="ml-2 h-4 w-4" />
            </Button>
        </div>
    ),
    cell: ({ row }) => <div className="text-right font-bold">₣{row.original.fare.toFixed(2)}</div>
  },
  {
    id: 'actions',
    cell: ({ row }) => {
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
            <DropdownMenuItem disabled>View Details</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      );
    },
  },
];

export default function RidesPage() {
    const firestore = useFirestore();

    const ridesQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'rides'), orderBy('createdAt', 'desc'));
    }, [firestore]);

    const { data: rides, isLoading } = useCollection<Ride>(ridesQuery);
    
    const columns = React.useMemo(() => getColumns(), []);
    const filteredRides = rides?.filter(p => p.id !== '_init') || [];

  return (
    <>
        <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
        <Card>
            <CardHeader className="flex flex-row items-center justify-between">
                <div>
                    <CardTitle>Ride History</CardTitle>
                    <CardDescription>View, search, and manage all rides across the platform.</CardDescription>
                </div>
            </CardHeader>
            <CardContent>
            {isLoading ? <LoadingSpinner /> : (
                <DataTable columns={columns} data={filteredRides} filterColumn="id" />
            )}
            </CardContent>
        </Card>
        </div>
    </>
  );
}
