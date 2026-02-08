
'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, Building, ShieldCheck, Users, CheckCircle2, Clock, AlertTriangle } from 'lucide-react';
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
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, doc, query, updateDoc, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';

type Agency = {
  id: string;
  name: string;
  email: string;
  phoneNumber: string;
  isVerified: boolean;
  status: 'active' | 'pending' | 'suspended';
  managerId?: string;
  operatingCities: string[];
  fleet: { bus75: number; bus65: number; bus50: number; bus30: number; bus18: number; };
};

type UserProfile = {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
};

const ManagerDisplay = ({ managerId }: { managerId?: string }) => {
    const firestore = useFirestore();
    const [manager, setManager] = React.useState<{ name: string; avatar: string } | null>(null);

    React.useEffect(() => {
        if (!firestore || !managerId) {
            setManager(null);
            return;
        }
        const fetchManager = async () => {
            const userRef = doc(firestore, 'users', managerId);
            const userSnap = await getDoc(userRef);
            if (userSnap.exists()) {
                const data = userSnap.data();
                setManager({
                    name: `${data.firstName} ${data.lastName?.[0] || ''}.`,
                    avatar: data.photoURL || ''
                });
            } else {
                setManager({ name: 'Unknown', avatar: '' });
            }
        };
        fetchManager();
    }, [firestore, managerId]);

    if (!managerId) return <span className="text-[10px] font-bold text-muted-foreground uppercase opacity-50">Unassigned</span>;
    if (!manager) return <div className="h-4 w-20 bg-muted animate-pulse rounded"></div>;

    return (
        <div className="flex items-center gap-2">
            <Avatar className="h-6 w-6 border border-border/50">
                <AvatarImage src={manager.avatar} />
                <AvatarFallback className="text-[10px] font-black">{manager.name[0]}</AvatarFallback>
            </Avatar>
            <span className="text-xs font-bold text-foreground truncate max-w-[100px]">{manager.name}</span>
        </div>
    );
};

const AssignManagerDialog = ({ 
    agency, 
    onClose, 
    onAssign 
}: { 
    agency: Agency; 
    onClose: () => void; 
    onAssign: (userId: string) => void 
}) => {
    const firestore = useFirestore();
    const [selectedUser, setSelectedUser] = React.useState<string | null>(null);
    const usersQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'users')) : null, [firestore]);
    const { data: users, isLoading } = useCollection<UserProfile>(usersQuery);

    const handleConfirm = () => {
        if (selectedUser) onAssign(selectedUser);
    };

    return (
        <div className="space-y-4 pt-4">
            <p className="text-sm text-muted-foreground">Select a user to become the Sub-Agent (Manager) for <strong>{agency.name}</strong>.</p>
            {isLoading ? <LoadingSpinner /> : (
                <Select onValueChange={setSelectedUser}>
                    <SelectTrigger className="h-12 rounded-xl">
                        <SelectValue placeholder="Choose a manager..." />
                    </SelectTrigger>
                    <SelectContent>
                        {users?.filter(u => u.id !== '_init').map(user => (
                            <SelectItem key={user.id} value={user.id}>
                                {user.firstName} {user.lastName} ({user.email})
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            )}
            <DialogFooter className="gap-2">
                <Button variant="outline" onClick={onClose} className="rounded-xl h-12 font-bold uppercase tracking-widest text-xs">Cancel</Button>
                <Button onClick={handleConfirm} disabled={!selectedUser} className="rounded-xl h-12 font-black uppercase tracking-widest text-xs shadow-lg shadow-primary/20">Assign Manager</Button>
            </DialogFooter>
        </div>
    );
};

export default function AgenciesManagementPage() {
    const firestore = useFirestore();
    const { toast } = useToast();
    const [assigningAgency, setAssigningAgency] = React.useState<Agency | null>(null);

    const agenciesQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'agencies'));
    }, [firestore]);

    const { data: agencies, isLoading } = useCollection<Agency>(agenciesQuery);

    const toggleVerification = async (agency: Agency) => {
        if (!firestore) return;
        try {
            const agencyRef = doc(firestore, 'agencies', agency.id);
            await updateDoc(agencyRef, { isVerified: !agency.isVerified });
            toast({ title: "Trust Score Updated", description: `${agency.name} verification status changed.` });
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Update Failed", description: error.message });
        }
    };

    const handleStatusUpdate = async (agencyId: string, status: Agency['status']) => {
        if (!firestore) return;
        try {
            const agencyRef = doc(firestore, 'agencies', agencyId);
            await updateDoc(agencyRef, { status });
            toast({ 
                title: "Lifecycle Synchronized", 
                description: `Agency status has been set to ${status.toUpperCase()}.` 
            });
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Transition Failed", description: error.message });
        }
    };

    const handleAssignManager = async (userId: string) => {
        if (!firestore || !assigningAgency) return;
        try {
            const agencyRef = doc(firestore, 'agencies', assigningAgency.id);
            const userRef = doc(firestore, 'users', userId);
            
            await updateDoc(agencyRef, { managerId: userId });
            await updateDoc(userRef, { role: 'agency_manager', managedAgencyId: assigningAgency.id });
            
            toast({ title: "Manager Assigned", description: `Agency panel is now controlled by assigned sub-agent.` });
            setAssigningAgency(null);
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Assignment Failed", description: error.message });
        }
    };

    const getColumns = (): ColumnDef<Agency>[] => [
        {
            accessorKey: 'name',
            header: 'Agency Partner',
            cell: ({ row }) => (
                <div className="flex items-center gap-3">
                    <div className="size-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary shadow-sm border border-primary/5">
                        <Building size={16} />
                    </div>
                    <div className="flex flex-col">
                        <span className="font-bold text-sm text-foreground">{row.original.name}</span>
                        <span className="text-[9px] text-muted-foreground font-black uppercase tracking-widest">{(row.original.operatingCities?.length || 0)} Cities</span>
                    </div>
                </div>
            )
        },
        {
            accessorKey: 'isVerified',
            header: 'Trust Score',
            cell: ({ row }) => row.original.isVerified ? (
                <Badge className="bg-blue-500/10 text-blue-500 border-blue-500/20 gap-1 h-5 text-[9px] font-black uppercase px-2">
                    <ShieldCheck size={10} /> Verified
                </Badge>
            ) : (
                <Badge variant="outline" className="opacity-50 h-5 text-[9px] font-black uppercase px-2">Unverified</Badge>
            )
        },
        {
            accessorKey: 'managerId',
            header: 'Sub-Agent',
            cell: ({ row }) => <ManagerDisplay managerId={row.original.managerId} />
        },
        {
            accessorKey: 'status',
            header: 'Status',
            cell: ({ row }) => {
                const status = row.original.status || 'pending';
                const config = {
                    active: { label: 'Approved', color: 'bg-green-500/10 text-green-500 border-green-500/20' },
                    pending: { label: 'Pending', color: 'bg-orange-500/10 text-orange-500 border-orange-500/20' },
                    suspended: { label: 'Suspended', color: 'bg-destructive/10 text-destructive border-destructive/20' }
                };
                const { label, color } = config[status] || config.pending;
                return (
                    <Badge variant="outline" className={cn("capitalize h-5 text-[9px] font-black px-2 tracking-tighter", color)}>
                        {label}
                    </Badge>
                );
            },
        },
        {
            id: 'actions',
            cell: ({ row }) => {
                const agency = row.original;
                return (
                    <div className="flex justify-end">
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="ghost" className="h-8 w-8 p-0 hover:bg-secondary rounded-full">
                                    <MoreHorizontal className="h-4 w-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-56 rounded-xl p-2">
                                <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground px-2 py-1.5">Lifecycle Control</DropdownMenuLabel>
                                
                                {agency.status !== 'active' && (
                                    <DropdownMenuItem onSelect={() => handleStatusUpdate(agency.id, 'active')} className="text-green-500 font-bold gap-2 py-3">
                                        <CheckCircle2 size={14} /> Approve Agency
                                    </DropdownMenuItem>
                                )}
                                
                                {agency.status !== 'pending' && (
                                    <DropdownMenuItem onSelect={() => handleStatusUpdate(agency.id, 'pending')} className="gap-2 py-3">
                                        <Clock size={14} /> Set Under Review
                                    </DropdownMenuItem>
                                )}

                                <DropdownMenuSeparator className="my-1" />
                                <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground px-2 py-1.5">Partner Actions</DropdownMenuLabel>
                                
                                <DropdownMenuItem onSelect={() => toggleVerification(agency)} className="gap-2 py-3">
                                    <ShieldCheck size={14} /> {agency.isVerified ? 'Revoke Verification' : 'Verify Identity'}
                                </DropdownMenuItem>
                                
                                <DropdownMenuItem onSelect={() => setAssigningAgency(agency)} className="gap-2 py-3">
                                    <Users size={14} /> Assign Sub-Agent
                                </DropdownMenuItem>
                                
                                <DropdownMenuSeparator className="my-1" />
                                
                                <DropdownMenuItem 
                                    className="text-destructive font-bold gap-2 py-3" 
                                    onSelect={() => handleStatusUpdate(agency.id, 'suspended')}
                                >
                                    <AlertTriangle size={14} /> Suspend Operations
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </div>
                );
            },
        },
    ];

    const columns = React.useMemo(() => getColumns(), []);
    const filteredAgencies = agencies?.filter(a => a.id !== '_init') || [];

    return (
        <div className="w-full space-y-6 lg:space-y-8 animate-in fade-in duration-700">
            <Card className="border-none shadow-sm bg-card overflow-hidden">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                            <Building size={20} />
                        </div>
                        <div>
                            <CardTitle className="text-xl font-black uppercase tracking-tight">Agency Network</CardTitle>
                            <CardDescription className="text-xs font-bold uppercase tracking-widest mt-1">Bus Transport Partners & Fleet Managers</CardDescription>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <Button variant="outline" size="sm" className="h-9 rounded-lg font-bold text-xs uppercase tracking-widest shadow-sm">
                            <Users className="size-3 mr-2" /> Global Roster
                        </Button>
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    {isLoading ? <div className="p-12"><LoadingSpinner /></div> : (
                        <div className="overflow-x-auto">
                            <DataTable columns={columns} data={filteredAgencies} filterColumn="name" />
                        </div>
                    )}
                </CardContent>
            </Card>

            <Dialog open={!!assigningAgency} onOpenChange={(open) => !open && setAssigningAgency(null)}>
                <DialogContent className="max-w-md rounded-2xl p-6">
                    <DialogHeader className="mb-4">
                        <DialogTitle className="font-black text-xl uppercase tracking-tighter text-foreground">Assign Fleet Manager</DialogTitle>
                        <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest">Delegating operational control</DialogDescription>
                    </DialogHeader>
                    {assigningAgency && (
                        <AssignManagerDialog 
                            agency={assigningAgency} 
                            onClose={() => setAssigningAgency(null)}
                            onAssign={handleAssignManager}
                        />
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
}
