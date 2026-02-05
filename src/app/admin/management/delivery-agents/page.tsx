'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, ArrowUpDown, Truck, ShieldCheck, Wallet, Edit, Trash, User, BadgeCheck, UserCheck, UserX } from 'lucide-react';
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
import { VerifiedBadge } from '@/components/ui/verified-badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { useCollection, useFirestore, useMemoFirebase, useDoc } from '@/firebase';
import { collection, query, doc, writeBatch, updateDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import Link from 'next/link';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';

type Agent = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string;
  isOnline: boolean;
  isVerified: boolean;
  photoUrl?: string;
  availability: string;
  accountStatus: 'active' | 'pending_approval' | 'suspended';
};

const WalletCell = ({ userId }: { userId: string }) => {
    const firestore = useFirestore();
    const walletRef = useMemoFirebase(() => firestore ? doc(firestore, 'wallets', userId) : null, [firestore, userId]);
    const { data: wallet, isLoading } = useDoc(walletRef);

    if (isLoading) return <div className="h-4 w-12 bg-muted animate-pulse rounded ml-auto"></div>;
    return <span className="font-black text-primary ml-auto">₣{(wallet?.balance || 0).toLocaleString()}</span>;
};

const getColumns = (
  openDeleteDialog: (id: string, name: string) => void,
  toggleVerification: (agent: Agent) => void,
  updateStatus: (agentId: string, status: Agent['accountStatus']) => void
): ColumnDef<Agent>[] => [
  {
    accessorKey: 'name',
    header: 'Fleet Agent',
    cell: ({ row }) => {
        const agent = row.original;
        const fallbackImage = PlaceHolderImages.find(p => p.id === 'driver-portrait');
        return (
            <div className="flex items-center gap-3">
                 <div className="relative">
                    <Avatar className="h-9 w-9 border border-border/50">
                        <AvatarImage src={agent.photoUrl || fallbackImage?.imageUrl} alt={agent.firstName} />
                        <AvatarFallback>{agent.firstName?.[0]}{agent.lastName?.[0]}</AvatarFallback>
                    </Avatar>
                    {agent.isVerified && <VerifiedBadge className="absolute -bottom-1 -right-1 h-4 w-4"/>}
                </div>
                <div className="flex flex-col">
                    <span className="font-bold text-sm text-foreground">{`${agent.firstName} ${agent.lastName}`}</span>
                    <span className="text-[9px] text-muted-foreground font-black uppercase tracking-widest">{agent.isOnline ? 'Active Session' : 'Offline'}</span>
                </div>
            </div>
        )
    }
  },
  {
    accessorKey: 'accountStatus',
    header: 'Approval',
    cell: ({ row }) => {
        const status = row.original.accountStatus || 'pending_approval';
        const colors = {
            active: 'bg-green-500/10 text-green-500 border-green-500/20',
            pending_approval: 'bg-orange-500/10 text-orange-500 border-orange-500/20',
            suspended: 'bg-destructive/10 text-destructive border-destructive/20'
        };
        return (
            <Badge variant="outline" className={cn("capitalize h-5 text-[9px] font-black px-2 tracking-widest", colors[status])}>
                {status.replace('_', ' ')}
            </Badge>
        );
    },
  },
  {
    accessorKey: 'email',
    header: 'Identity',
    cell: ({ row }) => (
        <div className="flex flex-col">
            <span className="text-xs font-medium text-foreground">{row.original.email}</span>
            <span className="text-[10px] text-muted-foreground font-bold">{row.original.phoneNumber}</span>
        </div>
    )
  },
  {
    id: 'wallet',
    header: () => <div className="text-right">Settlement</div>,
    cell: ({ row }) => <div className="text-right"><WalletCell userId={row.original.id} /></div>
  },
  {
    accessorKey: 'availability',
    header: 'Presence',
    cell: ({ row }) => {
        const availability = row.original.availability || 'offline';
        return <Badge variant={availability === 'available' ? 'default' : 'secondary'} className="capitalize h-5 text-[9px] font-black px-2">{availability}</Badge>;
    },
  },
  {
    id: 'actions',
    cell: ({ row }) => {
      const agent = row.original;
      return (
        <div className="flex justify-end">
            <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="h-8 w-8 p-0 hover:bg-secondary rounded-full">
                <MoreHorizontal className="h-4 w-4" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 rounded-xl">
                <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Governance</DropdownMenuLabel>
                <DropdownMenuItem onSelect={() => toggleVerification(agent)}>
                    {agent.isVerified ? 'Revoke Verification' : 'Verify Agent'}
                </DropdownMenuItem>

                {agent.accountStatus !== 'active' && (
                    <DropdownMenuItem onSelect={() => updateStatus(agent.id, 'active')} className="text-green-500 font-bold">
                        <UserCheck className="size-4 mr-2" /> Approve Agent
                    </DropdownMenuItem>
                )}
                {agent.accountStatus !== 'suspended' && (
                    <DropdownMenuItem onSelect={() => updateStatus(agent.id, 'suspended')} className="text-destructive font-bold">
                        <UserX className="size-4 mr-2" /> Suspend Agent
                    </DropdownMenuItem>
                )}

                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                    <Link href={`/admin/management/users/${agent.id}/edit`} className="flex items-center gap-2 cursor-pointer">
                        <Edit className="size-4" /> Edit Profile
                    </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                    <Link href={`/admin/management/users/${agent.id}/wallet`} className="flex items-center gap-2 cursor-pointer">
                        <Wallet className="size-4" /> Management Wallet
                    </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => navigator.clipboard.writeText(agent.id)} className="gap-2">
                    <User className="size-4" /> Copy Agent ID
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-destructive font-bold gap-2" onSelect={() => openDeleteDialog(agent.id, `${agent.firstName} ${agent.lastName}`)}>
                    <Trash className="size-4" /> Nuclear Wipe
                </DropdownMenuItem>
            </DropdownMenuContent>
            </DropdownMenu>
        </div>
      );
    },
  },
];

export default function DeliveryAgentsPage() {
  const { toast } = useToast();
  const firestore = useFirestore();
  const [agentToDelete, setAgentToDelete] = React.useState<{id: string, name: string} | null>(null);

  const agentsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'agents'));
  }, [firestore]);

  const { data: agents, isLoading } = useCollection<Agent>(agentsQuery);

  const toggleVerification = async (agent: Agent) => {
    if (!firestore) return;
    try {
        const agentRef = doc(firestore, 'agents', agent.id);
        await updateDoc(agentRef, { isVerified: !agent.isVerified });
        toast({ title: 'Agent Synchronized', description: `${agent.firstName} verification status updated.` });
    } catch (error: any) {
        toast({ variant: 'destructive', title: 'Update Failed', description: error.message });
    }
  };

  const handleUpdateStatus = async (agentId: string, accountStatus: Agent['accountStatus']) => {
    if (!firestore) return;
    try {
        const agentRef = doc(firestore, 'agents', agentId);
        await updateDoc(agentRef, { accountStatus });
        toast({ title: 'Account Synchronized', description: `Agent status updated to ${accountStatus.replace('_', ' ')}.` });
    } catch (error: any) {
        toast({ variant: 'destructive', title: 'Update Failed', description: error.message });
    }
  }

  const handleDeleteAgent = async () => {
    if (!agentToDelete || !firestore) return;
    const batch = writeBatch(firestore);
    
    batch.delete(doc(firestore, 'agents', agentToDelete.id));
    batch.delete(doc(firestore, 'users', agentToDelete.id));
    batch.delete(doc(firestore, 'wallets', agentToDelete.id));

    try {
        await batch.commit();
        toast({ title: 'Agent Nuclear Wipe Complete', description: `${agentToDelete.name} has been scrubbed from the fleet.` });
    } catch (error: any) {
        toast({ variant: 'destructive', title: 'Deletion Error', description: error.message });
    } finally {
        setAgentToDelete(null);
    }
  };
  
  const columns = React.useMemo(() => getColumns((id, name) => setAgentToDelete({id, name}), toggleVerification, handleUpdateStatus), [toggleVerification]);
  const filteredAgents = agents?.filter(a => a.id !== '_init') || [];

  return (
    <div className="w-full space-y-6 animate-in fade-in duration-700">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
                <h2 className="text-3xl font-black uppercase tracking-tight text-foreground">Logistics Fleet</h2>
                <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1">Manage and audit global delivery agents</p>
            </div>
        </div>

        <Card className="border-none shadow-sm bg-card overflow-hidden">
            <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
                <div className="flex items-center gap-3">
                    <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                        <Truck size={20} />
                    </div>
                    <div>
                        <CardTitle className="text-xl font-black uppercase tracking-tight">Agent Roster</CardTitle>
                        <CardDescription className="text-xs font-bold uppercase tracking-widest mt-1">Authorized courier personnel</CardDescription>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="p-0">
                {isLoading ? <div className="p-12 text-center"><LoadingSpinner /></div> : (
                    <DataTable columns={columns} data={filteredAgents} filterColumn="email" />
                )}
            </CardContent>
        </Card>

        <AlertDialog open={!!agentToDelete} onOpenChange={(open) => !open && setAgentToDelete(null)}>
            <AlertDialogContent className="rounded-2xl border-none shadow-2xl">
                <AlertDialogHeader>
                    <AlertDialogTitle className="font-black uppercase tracking-tighter text-xl text-destructive text-center">Execute Nuclear Wipe</AlertDialogTitle>
                    <AlertDialogDescription className="text-center font-medium leading-relaxed">
                        This will permanently erase <strong>{agentToDelete?.name}</strong> and all associated fleet records. This action is terminal.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter className="gap-2 sm:gap-0">
                    <AlertDialogCancel className="rounded-xl h-12 font-bold uppercase tracking-widest text-xs">Abort</AlertDialogCancel>
                    <AlertDialogAction onClick={handleDeleteAgent} className="bg-destructive hover:bg-destructive/90 rounded-xl h-12 font-black uppercase tracking-widest text-xs shadow-lg shadow-destructive/20">Execute Wipe</AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    </div>
  );
}
