
'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, ArrowUpDown, Building, UserCheck, ShieldCheck, Mail, Phone, Users } from 'lucide-react';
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
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

type Agency = {
  id: string;
  name: string;
  email: string;
  phoneNumber: string;
  isVerified: boolean;
  status: 'active' | 'pending' | 'suspended';
  managerId?: string;
  fleetSize: number;
};

type UserProfile = {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
};

const ManagerDisplay = ({ managerId }: { managerId?: string }) => {
    const firestore = useFirestore();
    const [name, setName] = React.useState('Unassigned');

    React.useEffect(() => {
        if (!firestore || !managerId) {
            setName('Unassigned');
            return;
        }
        const fetchManager = async () => {
            const userRef = doc(firestore, 'users', managerId);
            const userSnap = await getDoc(userRef);
            if (userSnap.exists()) {
                const data = userSnap.data();
                setName(`${data.firstName} ${data.lastName?.[0] || ''}.`);
            } else {
                setName('Unknown');
            }
        };
        fetchManager();
    }, [firestore, managerId]);

    return (
        <div className="flex items-center gap-2">
            <UserCheck size={14} className={managerId ? "text-primary" : "text-muted-foreground"} />
            <span className="text-xs font-medium">{name}</span>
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
                    <SelectTrigger>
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
            <DialogFooter>
                <Button variant="outline" onClick={onClose}>Cancel</Button>
                <Button onClick={handleConfirm} disabled={!selectedUser}>Assign Manager</Button>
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
            toast({ title: "Status Updated", description: `${agency.name} verification status changed.` });
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Update Failed", description: error.message });
        }
    };

    const handleAssignManager = async (userId: string) => {
        if (!firestore || !assigningAgency) return;
        try {
            const agencyRef = doc(firestore, 'agencies', assigningAgency.id);
            const userRef = doc(firestore, 'users', userId);
            
            // In a real app, you might also update user role to 'agency_manager'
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
            header: 'Agency Name',
            cell: ({ row }) => (
                <div className="flex items-center gap-3">
                    <div className="size-8 rounded bg-primary/10 flex items-center justify-center text-primary">
                        <Building size={16} />
                    </div>
                    <div className="flex flex-col">
                        <span className="font-bold text-sm">{row.original.name}</span>
                        <span className="text-[10px] text-muted-foreground uppercase">{row.original.fleetSize} Buses</span>
                    </div>
                </div>
            )
        },
        {
            accessorKey: 'isVerified',
            header: 'Trust',
            cell: ({ row }) => row.original.isVerified ? (
                <Badge className="bg-blue-500/10 text-blue-500 border-blue-500/20 gap-1">
                    <ShieldCheck size={10} /> Verified
                </Badge>
            ) : (
                <Badge variant="outline" className="opacity-50">Unverified</Badge>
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
                const variant = status === 'active' ? 'default' : (status === 'suspended' ? 'destructive' : 'secondary');
                return <Badge variant={variant} className="capitalize">{status}</Badge>;
            },
        },
        {
            id: 'actions',
            cell: ({ row }) => {
                const agency = row.original;
                return (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" className="h-8 w-8 p-0">
                                <MoreHorizontal className="h-4 w-4" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuLabel>Actions</DropdownMenuLabel>
                            <DropdownMenuItem onSelect={() => toggleVerification(agency)}>
                                {agency.isVerified ? 'Revoke Verification' : 'Verify Agency'}
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => setAssigningAgency(agency)}>
                                Assign Sub-Agent
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem className="text-destructive">Suspend Agency</DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                );
            },
        },
    ];

    const columns = React.useMemo(() => getColumns(), []);
    const filteredAgencies = agencies?.filter(a => a.id !== '_init') || [];

    return (
        <div className="flex-1 space-y-4">
            <Card className="border-none shadow-sm bg-card">
                <CardHeader className="pb-4">
                    <div className="flex items-center gap-3 mb-2">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                            <Building size={20} />
                        </div>
                        <div>
                            <CardTitle className="text-2xl font-black uppercase tracking-tight">Agency Fleet</CardTitle>
                            <CardDescription className="text-xs font-bold uppercase tracking-widest mt-1">Bus Transport Partners & Hub Managers</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent>
                    {isLoading ? <LoadingSpinner /> : (
                        <DataTable columns={columns} data={filteredAgencies} filterColumn="name" />
                    )}
                </CardContent>
            </Card>

            <Dialog open={!!assigningAgency} onOpenChange={(open) => !open && setAssigningAgency(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Assign Panel Manager</DialogTitle>
                        <DialogDescription>
                            Assign a user to manage the operations for {assigningAgency?.name}.
                        </DialogDescription>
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
