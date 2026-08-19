'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, Truck, Wallet, Edit, Trash, UserCheck, UserX, Activity, Plus, ShieldCheck, Zap, Search, ArrowRight, Star, Utensils, Package } from 'lucide-react';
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
import { collection, query, doc, where, limit } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import Link from 'next/link';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { cn } from '@/lib/utils';
import { adminUpdateDocument, deleteUserAction, createAgentAction, adminAssignMissionAction } from '../../admin-actions';
import { useRtdbPresence } from '@/hooks/use-rtdb-presence';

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
  rating: number;
  accountStatus: 'active' | 'pending_approval' | 'suspended';
};

const agentSchema = z.object({
  firstName: z.string().min(1, "First name required"),
  lastName: z.string().min(1, "Last name required"),
  email: z.string().email("Invalid email"),
  phoneNumber: z.string().min(9, "Valid phone required"),
  password: z.string().min(8, "Security key required (8 chars)"),
  vehicleType: z.string().min(1, "Vehicle type required"),
  licensePlate: z.string().min(1, "Plate required"),
});

type AgentFormValue = z.infer<typeof agentSchema>;

const DynamicRatingCell = ({ agentId, fallbackRating }: { agentId: string, fallbackRating: number }) => {
    const firestore = useFirestore();
    const reviewsQuery = useMemoFirebase(() => {
        if (!firestore || !agentId) return null;
        return query(collection(firestore, 'reviews'), where('targetId', '==', agentId));
    }, [firestore, agentId]);

    const { data: reviews, isLoading } = useCollection<any>(reviewsQuery);

    const calculatedRating = React.useMemo(() => {
        const valid = reviews?.filter(r => r.id !== '_init') || [];
        if (valid.length === 0) return fallbackRating || 5.0;
        return valid.reduce((sum, r) => sum + (r.rating || 0), 0) / valid.length;
    }, [reviews, fallbackRating]);

    if (isLoading) return <div className="size-4 bg-muted animate-pulse rounded"></div>;

    return (
        <div className="flex items-center gap-1.5 text-amber-500 font-black text-xs">
            <Star size={12} className="fill-current" />
            {calculatedRating.toFixed(1)}
        </div>
    );
};

function AddAgentForm({ onFormSubmit }: { onFormSubmit: () => void }) {
    const { toast } = useToast();
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    
    const form = useForm<AgentFormValue>({
        resolver: zodResolver(agentSchema),
        defaultValues: {
            firstName: '',
            lastName: '',
            email: '',
            phoneNumber: '',
            password: '',
            vehicleType: 'bike',
            licensePlate: '',
        }
    });

    const onSubmit = async (data: AgentFormValue) => {
        setIsSubmitting(true);
        try {
            const result = await createAgentAction({
                ...data,
                vehicleDetails: {
                    type: data.vehicleType,
                    model: "Fleet Standard",
                    licensePlate: data.licensePlate,
                }
            });
            if (result.success) {
                toast({ title: "Agent Onboarded", description: "Logistics pilot initialized via Admin SDK." });
                onFormSubmit();
            } else {
                throw new Error((result as { error?: string }).error);
            }
        } catch (error) {
toast({ title: "Error", description: (error as Error).message, variant: "destructive" });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4">
                <div className="grid grid-cols-2 gap-4">
                    <FormField control={form.control} name="firstName" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">First Name</FormLabel>
                            <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                    <FormField control={form.control} name="lastName" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Last Name</FormLabel>
                            <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                </div>

                <div className="grid grid-cols-2 gap-4">
                    <FormField control={form.control} name="email" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Email</FormLabel>
                            <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                    <FormField control={form.control} name="password" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Access Key</FormLabel>
                            <FormControl><Input type="password" className="h-12 bg-secondary/50 border-none rounded-xl font-bold" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                </div>

                <div className="grid grid-cols-2 gap-4">
                    <FormField control={form.control} name="phoneNumber" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Mobile</FormLabel>
                            <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                    <FormField control={form.control} name="licensePlate" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Plate ID</FormLabel>
                            <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold uppercase" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                </div>

                <div className="p-4 rounded-xl bg-primary/5 border border-primary/10 flex items-start gap-3">
                    <ShieldCheck className="size-4 text-primary shrink-0 mt-0.5" />
                    <p className="text-[9px] font-bold text-muted-foreground leading-relaxed uppercase">
                        Admin SDK Protocol: This operation bypasses client rules to atomically create both database nodes and authentication credentials.
                    </p>
                </div>

                <Button type="submit" disabled={isSubmitting} className="w-full h-14 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-sm shadow-xl shadow-primary/20 transition-all active:scale-[0.98]">
                    {isSubmitting ? 'Syncing Network...' : 'Initialize Agent'}
                </Button>
            </form>
        </Form>
    );
}

const WalletCell = ({ userId }: { userId: string }) => {
    const firestore = useFirestore();
    const walletRef = React.useMemo(() => firestore ? doc(firestore, 'wallets', userId) : null, [firestore, userId]);
    const { data: wallet, isLoading } = useDoc(walletRef);

    if (isLoading) return <div className="h-4 w-12 bg-muted animate-pulse rounded ml-auto"></div>;
    return <span className="font-black text-primary ml-auto">₣{(wallet?.balance || 0).toLocaleString()}</span>;
};

const getColumns = (
  openDeleteDialog: (id: string, name: string) => void,
  toggleVerification: (agent: Agent) => void,
  updateStatus: (agentId: string, status: Agent['accountStatus']) => void,
  openAssignment: (agent: Agent) => void,
  presenceData: any
): ColumnDef<Agent>[] => [
  {
    accessorKey: 'name',
    header: 'Fleet Agent',
    cell: ({ row }) => {
        const agent = row.original;
        const isLive = presenceData['agent']?.[agent.id]?.state === 'online';
        const fallbackImage = PlaceHolderImages.find(p => p.id === 'driver-portrait');
        
        return (
            <div className="flex items-center gap-3">
                 <div className="relative">
                    <Avatar className="h-9 w-9 border border-border/50">
                        <AvatarImage src={agent.photoUrl || fallbackImage?.imageUrl} alt={agent.firstName} className="object-cover" />
                        <AvatarFallback className="font-black bg-secondary text-primary uppercase text-xs">{agent.firstName?.[0]}</AvatarFallback>
                    </Avatar>
                    {agent.isVerified && <VerifiedBadge className="absolute -bottom-1 -right-1 h-4 w-4"/>}
                </div>
                <div className="flex flex-col min-w-0">
                    <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-foreground uppercase tracking-tighter truncate">{`${agent.firstName} ${agent.lastName}`}</span>
                        {isLive && (
                            <div className="size-1.5 rounded-full bg-green-500 animate-pulse shrink-0"></div>
                        )}
                    </div>
                    <span className={cn(
                        "text-[9px] font-black uppercase tracking-widest",
                        isLive ? "text-green-500" : "text-muted-foreground opacity-40"
                    )}>
                        {isLive ? 'Grid Active' : 'Offline'}
                    </span>
                </div>
            </div>
        )
    }
  },
  {
    accessorKey: 'rating',
    header: 'Dynamic Hub Rating',
    cell: ({ row }) => <DynamicRatingCell agentId={row.original.id} fallbackRating={row.original.rating} />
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
    header: 'Work State',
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
                <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Admin SDK Protocols</DropdownMenuLabel>
                
                {agent.accountStatus === 'active' && agent.availability === 'available' && (
                    <DropdownMenuItem onSelect={() => openAssignment(agent)} className="text-primary font-bold gap-2">
                        <Zap className="size-4" /> Assign Mission
                    </DropdownMenuItem>
                )}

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
                        <Wallet className="size-4" /> Manage Wallet
                    </Link>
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
  const presence = useRtdbPresence();
  
  const [agentToDelete, setAgentToDelete] = React.useState<{id: string, name: string} | null>(null);
  const [isCreateOpen, setIsCreateOpen] = React.useState(false);
  const [assignmentAgent, setAssignmentAgent] = React.useState<Agent | null>(null);
  const [isSyncing, setIsSyncing] = React.useState(false);

  const agentsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'agents'));
  }, [firestore]);

  const { data: agents, isLoading } = useCollection<Agent>(agentsQuery);

    const unassignedParcelsQuery = useMemoFirebase(() => {
      if (!firestore || !assignmentAgent) return null;
      return query(collection(firestore, 'parcels'), where('status', '==', 'requested'), limit(10));
  }, [firestore, assignmentAgent]);
  const unassignedFoodQuery = useMemoFirebase(() => {
      if (!firestore || !assignmentAgent) return null;
      return query(collection(firestore, 'food_orders'), where('status', '==', 'ready'), limit(10));
  }, [firestore, assignmentAgent]);
  const { data: liveParcels } = useCollection<any>(unassignedParcelsQuery);
  const { data: liveFoodOrders } = useCollection<any>(unassignedFoodQuery);
  const unassignedMissions = [
      ...(liveParcels || []).filter((mission) => mission.id !== '_init').map((mission) => ({ ...mission, type: 'parcel' as const })),
      ...(liveFoodOrders || []).filter((mission) => mission.id !== '_init').map((mission) => ({ ...mission, type: 'food' as const })),
  ];

  const toggleVerification = async (agent: Agent) => {
    const result = await adminUpdateDocument('agents', agent.id, { isVerified: !agent.isVerified });
    if (result.success) {
        toast({ title: 'Agent Synchronized', description: `${agent.firstName} verification status updated via Admin SDK.` });
    } else {
        toast({ variant: 'destructive', title: 'Protocol Failure', description: (result as { error?: string }).error });
    }
  };

  const handleUpdateStatus = async (agentId: string, status: Agent['accountStatus']) => {
    const result = await adminUpdateDocument('agents', agentId, { accountStatus: status });
    if (result.success) {
        toast({ title: 'Lifecycle Updated', description: `Agent status synchronized to ${status.toUpperCase()}.` });
    } else {
        toast({ variant: 'destructive', title: 'Protocol Failure', description: (result as { error?: string }).error });
    }
  }

  const handleExecuteAssignment = async (missionId: string, type: 'food' | 'parcel') => {
      if (!assignmentAgent) return;
      setIsSyncing(true);
      try {
          const result = await adminAssignMissionAction({
              missionId,
              missionType: type,
              partnerId: assignmentAgent.id
          });
          if (result.success) {
              toast({ title: "Authority Dispatched", description: `Mission synced with ${assignmentAgent.firstName}.` });
              setAssignmentAgent(null);
          } else throw new Error((result as { error?: string }).error);
      } catch (e: any) {
          toast({ variant: 'destructive', title: "Sync Failure", description: e.message });
      } finally {
          setIsSyncing(false);
      }
  };

  const handleDeleteAgent = async () => {
    if (!agentToDelete) return;
    const result = await deleteUserAction(agentToDelete.id);
    if (result.success) {
        toast({ title: 'Nuclear Wipe Complete', description: `${agentToDelete.name} has been scrubbed from the fleet.` });
    } else {
        toast({ variant: 'destructive', title: 'Wipe Failed', description: (result as { error?: string }).error });
    }
    setAgentToDelete(null);
  };
  
  const columns = React.useMemo(() => getColumns((id, name) => setAgentToDelete({id, name}), toggleVerification, handleUpdateStatus, setAssignmentAgent, presence), [presence]);
  const filteredAgents = agents?.filter(a => a.id !== '_init') || [];

  return (
    <div className="w-full space-y-6 animate-in fade-in duration-700">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
                <h2 className="text-3xl font-black uppercase tracking-tight text-foreground">Logistics Fleet</h2>
                <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1">Manage and audit global delivery agents</p>
            </div>
            <div className="flex items-center gap-3">
                <Badge variant="outline" className="h-9 px-4 rounded-xl border-primary/20 text-primary font-black text-[9px] uppercase tracking-widest bg-primary/5">
                    <Activity className="size-3 mr-2 animate-pulse" /> Live Grid Synchronization
                </Badge>
                <Button onClick={() => setIsCreateOpen(true)} className="h-9 px-4 rounded-xl font-black text-[10px] uppercase tracking-widest gap-2">
                    <Plus size={14} /> Register New Agent
                </Button>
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
                        <CardDescription className="text-xs font-bold uppercase tracking-widest mt-1">Privileged fleet management node</CardDescription>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="p-0">
                {isLoading ? <div className="p-12 text-center"><LoadingSpinner /></div> : (
                    <DataTable columns={columns} data={filteredAgents} filterColumn="email" />
                )}
            </CardContent>
        </Card>

        <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
            <DialogContent className="max-w-md rounded-[2rem] p-0 overflow-hidden border-none shadow-2xl">
                <DialogHeader className="p-6 bg-secondary/30 border-b border-border/10">
                    <DialogTitle className="text-xl font-black uppercase tracking-tighter flex items-center gap-2">
                        <Plus className="text-primary size-5" /> Agent Deployment
                    </DialogTitle>
                    <DialogDescription className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mt-1">Initialize a new logistics pilot node.</DialogDescription>
                </DialogHeader>
                <div className="p-6">
                    <AddAgentForm onFormSubmit={() => setIsCreateOpen(false)} />
                </div>
            </DialogContent>
        </Dialog>

        <Dialog open={!!assignmentAgent} onOpenChange={(open) => !open && setAssignmentAgent(null)}>
            <DialogContent className="max-w-md rounded-[2.5rem] p-0 overflow-hidden border-none shadow-2xl">
                <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10">
                    <DialogTitle className="text-xl font-black uppercase tracking-tighter flex items-center gap-3">
                        <Zap className="text-primary size-5" /> Dispatch Authority
                    </DialogTitle>
                    <DialogDescription className="text-[10px] font-bold uppercase tracking-widest">
                        Assign an active manifest to {assignmentAgent?.firstName}.
                    </DialogDescription>
                </DialogHeader>
                <div className="p-8 space-y-6">
                    <div className="space-y-3 max-h-[300px] overflow-y-auto no-scrollbar pr-2">
                        {unassignedMissions.length > 0 ? unassignedMissions.map((m) => (
                            <div key={m.id} onClick={() => handleExecuteAssignment(m.id, m.type)} className="flex items-center justify-between p-4 rounded-2xl bg-card border border-border/50 hover:border-primary/30 transition-all cursor-pointer group active:scale-[0.98]">
                                <div className="flex items-center gap-4">
                                    <div className="size-10 rounded-xl bg-secondary flex items-center justify-center text-primary border border-border/50">
                                        {m.type === 'food' ? <Utensils size={18} /> : <Package size={18} />}
                                    </div>
                                    <div>
                                        <p className="font-black text-xs uppercase tracking-tighter">{m.type} Mission</p>
                                        <p className="text-[8px] font-bold text-muted-foreground uppercase truncate max-w-[150px]">
                                            {m.dropoffLocation || m.address || 'Verified Hub'}
                                        </p>
                                    </div>
                                </div>
                                <ArrowRight size={16} className="text-muted-foreground opacity-0 group-hover:opacity-100 transition-all group-hover:translate-x-1" />
                            </div>
                        )) : (
                            <div className="py-10 text-center opacity-30 grayscale">
                                <Activity className="size-8 mx-auto mb-2" />
                                <p className="text-[10px] font-black uppercase tracking-widest">No unassigned manifests</p>
                            </div>
                        )}
                    </div>
                </div>
            </DialogContent>
        </Dialog>

        <AlertDialog open={!!agentToDelete} onOpenChange={(open) => !open && setAgentToDelete(null)}>
            <AlertDialogContent className="rounded-[2.5rem] border-none shadow-2xl">
                <AlertDialogHeader>
                    <AlertDialogTitle className="font-black uppercase tracking-tighter text-xl text-destructive text-center">Execute Nuclear Wipe</AlertDialogTitle>
                    <AlertDialogDescription className="text-center font-medium leading-relaxed mt-2">
                        This will permanently erase <strong>{agentToDelete?.name}</strong> from the ecosystem using privileged Admin SDK credentials. This action is terminal.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter className="flex-col gap-2">
                    <AlertDialogAction onClick={handleDeleteAgent} className="w-full h-14 rounded-2xl bg-destructive hover:bg-red-700 font-black uppercase tracking-widest text-xs shadow-xl shadow-destructive/20">Execute Wipe</AlertDialogAction>
                    <AlertDialogCancel className="w-full h-14 rounded-2xl font-bold uppercase tracking-widest text-xs">Abort</AlertDialogCancel>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    </div>
  );
}
