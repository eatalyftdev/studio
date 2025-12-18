
'use client';

import * as React from 'react';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, doc } from 'firebase/firestore';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, ArrowUpDown, Wrench, Star } from 'lucide-react';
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
import { Handyman } from '@/lib/handyman-types';
import { PlaceHolderImages } from '@/lib/placeholder-images';

const getColumns = (
  deleteHandyman: (id: string) => void
): ColumnDef<Handyman>[] => [
  {
    accessorKey: 'name',
    header: ({ column }) => (
      <Button variant="ghost" onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}>
        Name <ArrowUpDown className="ml-2 h-4 w-4" />
      </Button>
    ),
    cell: ({ row }) => {
        const handyman = row.original;
        const fallbackImage = PlaceHolderImages.find(p => p.id === 'user-portrait');
        return (
            <div className="flex items-center gap-3">
                <Avatar className="h-9 w-9">
                    <AvatarImage src={handyman.profileImageUrl || fallbackImage?.imageUrl} alt={handyman.firstName} />
                    <AvatarFallback>{handyman.firstName?.[0]}{handyman.lastName?.[0]}</AvatarFallback>
                </Avatar>
                <span>{`${handyman.firstName} ${handyman.lastName}`}</span>
            </div>
        )
    }
  },
  {
    accessorKey: 'specialty',
    header: ({ column }) => (
      <Button variant="ghost" onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}>
        Specialty <ArrowUpDown className="ml-2 h-4 w-4" />
      </Button>
    ),
    cell: ({ row }) => (
        <div className="flex items-center gap-2">
            <Wrench className="h-4 w-4 text-muted-foreground" />
            <span>{row.original.specialty}</span>
        </div>
    )
  },
  {
    accessorKey: 'rating',
    header: 'Rating',
     cell: ({ row }) => (
        <div className="flex items-center gap-1">
            <Star className="h-4 w-4 text-yellow-500 fill-yellow-500" />
            <span>{row.original.rating}</span>
        </div>
    )
  },
  {
    accessorKey: 'ratePerHour',
    header: 'Rate',
    cell: ({ row }) => `₣${row.original.ratePerHour}/hr`,
  },
  {
    id: 'actions',
    cell: ({ row }) => {
      const handyman = row.original;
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
            <DropdownMenuItem disabled>View Jobs</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-destructive" onClick={() => deleteHandyman(handyman.id)}>
              Delete Handyman
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      );
    },
  },
];

export default function HandymenPage() {
  const firestore = useFirestore();
  const { toast } = useToast();

  const handymenQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'handymen'));
  }, [firestore]);

  const { data: handymen, isLoading } = useCollection<Handyman>(handymenQuery);

  const deleteHandyman = (id: string) => {
    toast({
      title: 'Action not implemented',
      description: 'Handyman deletion has not been implemented yet.',
      variant: 'destructive',
    });
  };
  
  const columns = React.useMemo(() => getColumns(deleteHandyman), []);
  
  const filteredHandymen = handymen?.filter(h => h.id !== '_init');

  return (
    <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
      <Card>
        <CardHeader>
          <CardTitle>Handyman Management</CardTitle>
          <CardDescription>View and manage all handyman service professionals.</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading && <p>Loading handymen...</p>}
          {filteredHandymen ? (
            <DataTable columns={columns} data={filteredHandymen} filterColumn="name" />
          ) : (
            <p>No handymen found.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
