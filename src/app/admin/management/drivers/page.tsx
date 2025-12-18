
'use client';

import * as React from 'react';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, doc } from 'firebase/firestore';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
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
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { DataTable } from '../users/data-table';
import { useToast } from '@/hooks/use-toast';
import { VerifiedBadge } from '@/components/ui/verified-badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

type Driver = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string;
  status: 'online' | 'offline' | 'pending_approval' | 'suspended';
  isVerified: boolean;
  photoUrl?: string;
};

const getColumns = (
  toggleVerification: (driver: Driver) => void,
  deleteDriver: (driverId: string) => void
): ColumnDef<Driver>[] => [
  {
    id: 'select',
    header: ({ table }) => (
      <Checkbox
        checked={table.getIsAllPageRowsSelected()}
        onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
        aria-label="Select all"
      />
    ),
    cell: ({ row }) => (
      <Checkbox
        checked={row.getIsSelected()}
        onCheckedChange={(value) => row.toggleSelected(!!value)}
        aria-label="Select row"
      />
    ),
    enableSorting: false,
    enableHiding: false,
  },
  {
    accessorKey: 'name',
    header: ({ column }) => (
      <Button variant="ghost" onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}>
        Name <ArrowUpDown className="ml-2 h-4 w-4" />
      </Button>
    ),
    cell: ({ row }) => {
        const driver = row.original;
        return (
            <div className="flex items-center gap-3">
                 <Avatar className="h-9 w-9">
                    <AvatarImage src={driver.photoUrl} alt={driver.firstName} />
                    <AvatarFallback>{driver.firstName?.[0]}{driver.lastName?.[0]}</AvatarFallback>
                </Avatar>
                <div className="flex items-center gap-2">
                    <span>{`${driver.firstName} ${driver.lastName}`}</span>
                    {driver.isVerified && <VerifiedBadge />}
                </div>
            </div>
        )
    }
  },
  {
    accessorKey: 'email',
    header: ({ column }) => (
      <Button variant="ghost" onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}>
        Email <ArrowUpDown className="ml-2 h-4 w-4" />
      </Button>
    ),
  },
  {
    accessorKey: 'phoneNumber',
    header: 'Phone Number',
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => <Badge variant={row.original.status === 'online' ? 'default' : 'secondary'} className="capitalize">{row.original.status}</Badge>,
  },
  {
    id: 'actions',
    cell: ({ row }) => {
      const driver = row.original;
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
            <DropdownMenuItem onClick={() => toggleVerification(driver)}>
              {driver.isVerified ? 'Un-verify Driver' : 'Verify Driver'}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem disabled>View Details</DropdownMenuItem>
            <DropdownMenuItem className="text-destructive" onClick={() => deleteDriver(driver.id)}>
              Delete Driver
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      );
    },
  },
];

export default function DriversPage() {
  const firestore = useFirestore();
  const { toast } = useToast();

  const driversQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'drivers'));
  }, [firestore]);

  const { data: drivers, isLoading } = useCollection<Driver>(driversQuery);

  const toggleVerification = (driver: Driver) => {
    if (!firestore) return;
    const driverRef = doc(firestore, 'drivers', driver.id);
    const newVerificationStatus = !driver.isVerified;

    setDocumentNonBlocking(driverRef, { isVerified: newVerificationStatus }, { merge: true });

    toast({
      title: `Driver ${newVerificationStatus ? 'Verified' : 'Un-verified'}`,
      description: `${driver.firstName} ${driver.lastName}'s verification status has been updated.`,
    });
  };

  const deleteDriver = (driverId: string) => {
    // Implement deletion logic here
    toast({
      title: 'Action not implemented',
      description: 'Driver deletion has not been implemented yet.',
      variant: 'destructive',
    });
  };
  
  const columns = React.useMemo(() => getColumns(toggleVerification, deleteDriver), [firestore]);

  const filteredDrivers = drivers?.filter(d => d.id !== '_init');

  return (
    <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
      <Card>
        <CardHeader>
          <CardTitle>Driver Management</CardTitle>
          <CardDescription>View, verify, and manage all driver partners on the platform.</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading && <p>Loading drivers...</p>}
          {filteredDrivers ? (
            <DataTable columns={columns} data={filteredDrivers} filterColumn="email" />
          ) : (
            <p>No drivers found.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
