
'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, ArrowUpDown, ChevronDown, Settings, List } from 'lucide-react';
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
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { format } from 'date-fns';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useRouter } from 'next/navigation';

type Parcel = {
  id: string;
  trackingId: string;
  userId: string;
  status: 'requested' | 'pickup' | 'in_transit' | 'delivered' | 'cancelled';
  price: number;
  createdAt: { toDate: () => Date };
  agentId?: string;
  // Mocked for display
  userName?: string; 
  userAvatar?: string;
};

type Agent = {
    id: string;
    firstName: string;
    lastName: string;
};

// Mock data, as fetching is disabled.
const mockParcels: Parcel[] = [];
const mockAgents: Agent[] = [];


function AssignAgentDialog({ parcel, onAssign }: { parcel: Parcel, onAssign: () => void }) {
    const { toast } = useToast();
    const [selectedAgent, setSelectedAgent] = React.useState<string | null>(null);

    const handleAssign = () => {
        if (!selectedAgent) {
            toast({ title: "Please select an agent.", variant: "destructive" });
            return;
        }
        toast({ title: "Action Disabled", description: `Assignment for parcel #${parcel.id.substring(0,6)} is disabled.` });
        onAssign();
    };

    return (
        <div className="space-y-4">
            <p>Select an available agent to assign this delivery to.</p>
            <Select onValueChange={setSelectedAgent}>
                <SelectTrigger>
                    <SelectValue placeholder="Choose an agent..." />
                </SelectTrigger>
                <SelectContent>
                    {mockAgents.map(agent => (
                        <SelectItem key={agent.id} value={agent.id}>
                            {agent.firstName} {agent.lastName}
                        </SelectItem>
                    ))}
                    {mockAgents.length === 0 && <p className="p-4 text-sm text-muted-foreground">No online agents.</p>}
                </SelectContent>
            </Select>
            <Button onClick={handleAssign} disabled={!selectedAgent}>Confirm Assignment</Button>
        </div>
    );
}

const getColumns = (
    openAssignDialog: (parcel: Parcel) => void
): ColumnDef<Parcel>[] => [
  {
    accessorKey: 'trackingId',
    header: 'Tracking ID',
    cell: ({ row }) => <span className="font-mono">{row.original.trackingId}</span>
  },
  {
    accessorKey: 'userName',
    header: 'Customer',
    cell: ({ row }) => (
        <div className="flex items-center gap-2">
            <Avatar className="h-8 w-8">
                <AvatarImage src={row.original.userAvatar} />
                <AvatarFallback>{row.original.userName?.[0] || 'U'}</AvatarFallback>
            </Avatar>
            <span>{row.original.userName || 'Unknown User'}</span>
        </div>
    )
  },
  {
    accessorKey: 'createdAt',
    header: 'Date',
    cell: ({ row }) => format(row.original.createdAt.toDate(), 'PPP'),
  },
   {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => <Badge variant={row.original.status === 'requested' ? 'destructive' : 'secondary'} className="capitalize">{row.original.status.replace('_', ' ')}</Badge>,
  },
   {
    accessorKey: 'price',
    header: ({ column }) => (
        <div className="text-right">
             <Button variant="ghost" onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}>
                Fare <ArrowUpDown className="ml-2 h-4 w-4" />
            </Button>
        </div>
    ),
    cell: ({ row }) => <div className="text-right font-bold">₣{row.original.price.toFixed(2)}</div>
  },
  {
    id: 'actions',
    cell: ({ row }) => {
      const parcel = row.original;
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
             <DropdownMenuItem disabled={!!parcel.agentId} onClick={() => openAssignDialog(parcel)}>
                Assign to Agent
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem>View Details</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      );
    },
  },
];

export default function ParcelsPage() {
    const { toast } = useToast();
    const router = useRouter();
    const [selectedParcel, setSelectedParcel] = React.useState<Parcel | null>(null);
    const isLoading = false; // Data fetching is disabled.

    const openAssignDialog = (parcel: Parcel) => {
        setSelectedParcel(parcel);
    };
    
    const columns = React.useMemo(() => getColumns(openAssignDialog), []);

  return (
    <Dialog open={!!selectedParcel} onOpenChange={(isOpen) => !isOpen && setSelectedParcel(null)}>
        <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
        <Card>
            <CardHeader className="flex flex-row items-center justify-between">
                <div>
                    <CardTitle>Parcel Delivery Management</CardTitle>
                    <CardDescription>View, manage, and assign all parcel deliveries.</CardDescription>
                </div>
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="outline">
                            Menu <ChevronDown className="ml-2 h-4 w-4" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                         <DropdownMenuItem onSelect={() => router.push('/admin/management/parcels')}>
                           <List className="mr-2 h-4 w-4" />
                           <span>All Orders</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => router.push('/admin/settings/parcels')}>
                            <Settings className="mr-2 h-4 w-4" />
                            <span>Fare Settings</span>
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </CardHeader>
            <CardContent>
            {isLoading ? <p>Loading parcels...</p> : (
                <DataTable columns={columns} data={mockParcels} filterColumn="trackingId" />
            )}
            </CardContent>
        </Card>
        </div>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>Assign Parcel #{selectedParcel?.id.substring(0,6)}</DialogTitle>
            </DialogHeader>
            {selectedParcel && (
                <AssignAgentDialog 
                    parcel={selectedParcel}
                    onAssign={() => setSelectedParcel(null)}
                />
            )}
        </DialogContent>
    </Dialog>
  );
}

