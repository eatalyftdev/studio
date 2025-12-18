
'use client';

import * as React from 'react';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, doc } from 'firebase/firestore';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, ArrowUpDown, Sparkles, Baby } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { DataTable } from '../users/data-table';
import { useToast } from '@/hooks/use-toast';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { VerifiedBadge } from '@/components/ui/verified-badge';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { Badge } from '@/components/ui/badge';

type Nanny = {
    id: string;
    firstName: string;
    lastName: string;
    serviceType: 'nanny' | 'cleaning' | 'both';
    rating: number;
    ratePerHour: number;
    profileImageUrl?: string;
    isVerified: boolean;
};

const getColumns = (
  toggleVerification: (nanny: Nanny) => void,
  deleteNanny: (id: string) => void
): ColumnDef<Nanny>[] => [
  {
    accessorKey: 'name',
    header: ({ column }) => (
      <Button variant="ghost" onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}>
        Name <ArrowUpDown className="ml-2 h-4 w-4" />
      </Button>
    ),
    cell: ({ row }) => {
        const nanny = row.original;
        const fallbackImage = PlaceHolderImages.find(p => p.id === 'user-portrait');
        return (
            <div className="flex items-center gap-3">
                <Avatar className="h-9 w-9">
                    <AvatarImage src={nanny.profileImageUrl || fallbackImage?.imageUrl} alt={nanny.firstName} />
                    <AvatarFallback>{nanny.firstName?.[0]}{nanny.lastName?.[0]}</AvatarFallback>
                </Avatar>
                <div className="flex items-center gap-2">
                    <span>{`${nanny.firstName} ${nanny.lastName}`}</span>
                    {nanny.isVerified && <VerifiedBadge />}
                </div>
            </div>
        )
    }
  },
  {
    accessorKey: 'serviceType',
    header: 'Services',
     cell: ({ row }) => {
        const type = row.original.serviceType;
        const Icon = type === 'nanny' ? Baby : Sparkles;
        return (
            <div className="flex items-center gap-2 capitalize">
               {type === 'both' ? 
               <>
                <Baby className="h-4 w-4 text-muted-foreground" />
                <Sparkles className="h-4 w-4 text-muted-foreground" />
               </> 
               : <Icon className="h-4 w-4 text-muted-foreground" />}
               <span>{type}</span>
            </div>
        )
     }
  },
  {
    accessorKey: 'rating',
    header: 'Rating',
    cell: ({ row }) => (row.original.rating ? row.original.rating.toFixed(1) : 'N/A'),
  },
  {
    accessorKey: 'ratePerHour',
    header: 'Rate',
    cell: ({ row }) => `₣${row.original.ratePerHour}/hr`,
  },
  {
    id: 'actions',
    cell: ({ row }) => {
      const nanny = row.original;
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
             <DropdownMenuItem onClick={() => toggleVerification(nanny)}>
              {nanny.isVerified ? 'Un-verify' : 'Verify'}
            </DropdownMenuItem>
            <DropdownMenuItem disabled>View Jobs</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-destructive" onClick={() => deleteNanny(nanny.id)}>
              Delete Professional
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      );
    },
  },
];

export default function NannyPage() {
  const firestore = useFirestore();
  const { toast } = useToast();

  const nannyQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'nannies'));
  }, [firestore]);

  const { data: nannies, isLoading } = useCollection<Nanny>(nannyQuery);

  const toggleVerification = (nanny: Nanny) => {
    if (!firestore) return;
    const nannyRef = doc(firestore, 'nannies', nanny.id);
    const newVerificationStatus = !nanny.isVerified;

    setDocumentNonBlocking(nannyRef, { isVerified: newVerificationStatus }, { merge: true });

    toast({
      title: `Professional ${newVerificationStatus ? 'Verified' : 'Un-verified'}`,
      description: `${nanny.firstName}'s verification status has been updated.`,
    });
  };

  const deleteNanny = (id: string) => {
    toast({
      title: 'Action not implemented',
      description: 'Deletion has not been implemented yet.',
      variant: 'destructive',
    });
  };
  
  const columns = React.useMemo(() => getColumns(toggleVerification, deleteNanny), []);
  
  const filteredNannies = nannies?.filter(n => n.id !== '_init');

  return (
    <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
      <Card>
        <CardHeader>
          <CardTitle>Nanny & Cleaning Service Management</CardTitle>
          <CardDescription>Manage nanny and cleaning professionals and their jobs.</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading && <p>Loading professionals...</p>}
          {filteredNannies ? (
            <DataTable columns={columns} data={filteredNannies} filterColumn="name" />
          ) : (
            <p>No professionals found.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
