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
import { PlaceHolderImages } from '@/lib/placeholder-images';

type Agent = {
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
  toggleVerification: (agent: Agent) => void,
  deleteAgent: (agentId: string) => void
): ColumnDef<Agent>[] => [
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
        const agent = row.original;
        const fallbackImage = PlaceHolderImages.find(p => p.id === 'driver-portrait');
        return (
            <div className="flex items-center gap-3">
                 <div className="relative">
                    <Avatar className="h-9 w-9">
                        <AvatarImage src={agent.photoUrl || fallbackImage?.imageUrl} alt={agent.firstName} />
                        <AvatarFallback>{agent.firstName?.[0]}{agent.lastName?.[0]}</AvatarFallback>
                    </Avatar>
                    {agent.isVerified && <VerifiedBadge className="absolute -bottom-1 -right-1 h-4 w-4"/>}
                </div>
                <span>{`${agent.firstName} ${agent.lastName}`}</span>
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
    accessorKey: 'isVerified',
    header: 'Verified',
    cell: ({ row }) => (row.original.isVerified ? 'Yes' : 'No'),
  },
  {
    id: 'actions',
    cell: ({ row }) => {
      const agent = row.original;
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
            <DropdownMenuItem onClick={() => toggleVerification(agent)}>
              {agent.isVerified ? 'Un-verify Agent' : 'Verify Agent'}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem disabled>View Details</DropdownMenuItem>
            <DropdownMenuItem className="text-destructive" onClick={() => deleteAgent(agent.id)}>
              Delete Agent
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      );
    },
  },
];

export default function DeliveryAgentsPage() {
  const firestore = useFirestore();
  const { toast } = useToast();

  const agentsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'agents'));
  }, [firestore]);

  const { data: agents, isLoading } = useCollection<Agent>(agentsQuery);

  const toggleVerification = (agent: Agent) => {
    if (!firestore) return;
    const agentRef = doc(firestore, 'agents', agent.id);
    const newVerificationStatus = !agent.isVerified;

    setDocumentNonBlocking(agentRef, { isVerified: newVerificationStatus }, { merge: true });

    toast({
      title: `Agent ${newVerificationStatus ? 'Verified' : 'Un-verified'}`,
      description: `${agent.firstName} ${agent.lastName}'s verification status has been updated.`,
    });
  };

  const deleteAgent = (agentId: string) => {
    // Implement deletion logic here
    toast({
      title: 'Action not implemented',
      description: 'Agent deletion has not been implemented yet.',
      variant: 'destructive',
    });
  };
  
  const columns = React.useMemo(() => getColumns(toggleVerification, deleteAgent), [firestore]);
  
  const filteredAgents = agents?.filter(agent => agent.id !== 'placeholder');

  return (
    <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
      <Card>
        <CardHeader>
          <CardTitle>Delivery Agent Management</CardTitle>
          <CardDescription>View, verify, and manage all delivery agent partners on the platform.</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading && <p>Loading agents...</p>}
          {filteredAgents ? (
            <DataTable columns={columns} data={filteredAgents} filterColumn="email" />
          ) : (
            <p>No agents found.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
