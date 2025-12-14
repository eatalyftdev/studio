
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
import { DataTable } from '../users/data-table';
import { useToast } from '@/hooks/use-toast';
import { VerifiedBadge } from '@/components/ui/verified-badge';

type Vendor = {
  id: string;
  name: string;
  email: string;
  address: string;
  isVerified: boolean;
};

const getColumns = (
  toggleVerification: (vendor: Vendor) => void,
  deleteVendor: (vendorId: string) => void
): ColumnDef<Vendor>[] => [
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
        const vendor = row.original;
        return (
            <div className="flex items-center gap-2">
                <span>{vendor.name}</span>
                {vendor.isVerified && <VerifiedBadge />}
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
    accessorKey: 'address',
    header: 'Address',
  },
  {
    id: 'actions',
    cell: ({ row }) => {
      const vendor = row.original;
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
            <DropdownMenuItem onClick={() => toggleVerification(vendor)}>
              {vendor.isVerified ? 'Un-verify Vendor' : 'Verify Vendor'}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem disabled>View Details</DropdownMenuItem>
            <DropdownMenuItem className="text-destructive" onClick={() => deleteVendor(vendor.id)}>
              Delete Vendor
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      );
    },
  },
];

export default function VendorsPage() {
  const firestore = useFirestore();
  const { toast } = useToast();

  const vendorsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'vendors'));
  }, [firestore]);

  const { data: vendors, isLoading } = useCollection<Vendor>(vendorsQuery);

  const toggleVerification = React.useCallback((vendor: Vendor) => {
    if (!firestore) return;
    const vendorRef = doc(firestore, 'vendors', vendor.id);
    const newVerificationStatus = !vendor.isVerified;

    setDocumentNonBlocking(vendorRef, { isVerified: newVerificationStatus }, { merge: true });

    toast({
      title: `Vendor ${newVerificationStatus ? 'Verified' : 'Un-verified'}`,
      description: `${vendor.name}'s verification status has been updated.`,
    });
  }, [firestore, toast]);

  const deleteVendor = React.useCallback((vendorId: string) => {
    toast({
      title: 'Action not implemented',
      description: 'Vendor deletion has not been implemented yet.',
      variant: 'destructive',
    });
  }, [toast]);
  
  const columns = React.useMemo(() => getColumns(toggleVerification, deleteVendor), [toggleVerification, deleteVendor]);

  return (
    <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
      <Card>
        <CardHeader>
          <CardTitle>Vendor Management</CardTitle>
          <CardDescription>View, verify, and manage all vendor partners on the platform.</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading && <p>Loading vendors...</p>}
          {vendors ? (
            <DataTable columns={columns} data={vendors} filterColumn="name" />
          ) : (
            <p>No vendors found.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
