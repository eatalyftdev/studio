'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, Building, ShieldCheck, Users, CheckCircle2, Clock, AlertTriangle, UserPlus, UserMinus, Activity } from 'lucide-react';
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
import { collection, doc, query, updateDoc, getDoc, where } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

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
    role: string;
    managedAgencyId?: string;
    photoURL?: string;
};

const StaffCluster = ({ agencyId }: { agencyId: string }) => {
    const firestore = useFirestore();
    const staffQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'users'), where('managedAgencyId', '==', agencyId));
    }, [firestore, agencyId]);

    const { data: staff, isLoading } = useCollection<UserProfile>(staffQuery);

    if (isLoading) return <div className="h-6 w-20 bg-muted animate-pulse rounded-full"></div>;

    const filteredStaff = staff?.filter(s => s.id !== '_init') || [];

    if (filteredStaff.length === 0) {
        return <span className="text-[10px] font-bold text-muted-foreground uppercase opacity-50 tracking-widest">Unassigned</span>;
    }

    return (
        <div className="flex -space-x-2 overflow-hidden">
            <TooltipProvider>
                {filteredStaff.slice(0, 4).map((member) => (
                    <Tooltip key={member.id}>
                        <TooltipTrigger asChild>
                            <Avatar className="size-7 border-2 border-background ring-1 ring-primary/10 cursor-help">
                                <AvatarImage src={member.photoURL} />
                                <AvatarFallback className="text-[8px] font-black bg-secondary text-primary">
                                    {member.firstName[0]}{member.lastName?.[0] || ''}
                                </AvatarFallback>
                            </Avatar>
                        </TooltipTrigger>
                        <TooltipContent>
                            <p className="text-[10px] font-bold uppercase tracking-widest">{member.firstName} {member.lastName}</p>
                            <p className="text-[8px] opacity-60 uppercase">{member.role.replace('_', ' ')}</p>
                        </TooltipContent>
                    </Tooltip>
                ))}
                {filteredStaff.length > 4 && (
                    <div className="size-7 rounded-full bg-secondary border-2 border-background flex items-center justify-center text-[8px] font-black text-muted-foreground">
                        +{filteredStaff.length - 4}
                    </div>
                )}
            </TooltipProvider>
        </div>
    );
};

const AssignStaffDialog = ({ 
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
    
    // Fetch users who are not already managing this agency
    const usersQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'users'), where('role', '==', 'user')) : null, [firestore]);
    const { data: users, isLoading } = useCollection<UserProfile>(usersQuery);

    const handleConfirm = () => {
        if (selectedUser) onAssign(selectedUser);
    };

    return (
        <div className="space-y-6 pt-4">
            <div className="p-4 rounded-xl bg-primary/5 border border-primary/10">
                <p className="text-xs font-medium text-muted-foreground leading-relaxed">
                    Selecting a user will promote them to <span className="text-primary font-black uppercase">Sub-Agent</span> status for <span className="text-foreground font-black uppercase">{agency.name}</span>. They will have full operational access to missions and ticket verification.
                </p>
            </div>
            
            {isLoading ? <LoadingSpinner /> : (
                <Select onValueChange={setSelectedUser}>
                    <SelectTrigger className="h-14 rounded-2xl bg-secondary/50 border-none font-bold text-sm shadow-inner focus:ring-1 focus:ring-primary">
                        <SelectValue placeholder="Choose standard user to promote..." />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                        {users?.filter(u => u.id !== '_init').map(user => (
                            <SelectItem key={user.id} value={user.id} className="py-3">
                                <div className="flex flex-col">
                                    <span className="font-bold">{user.firstName} {user.lastName}</span>
                                    <span className="text-[10px] opacity-60">{user.email}</span>
                                </div>
                            </SelectItem>
                        ))}
                        {(!users || users.filter(u => u.id !== '_init').length === 0) && (
                            <p className="p-4 text-center text-[10px] font-bold uppercase tracking-widest text-muted-foreground">No available standard users</p>
                        )}
                    </SelectContent>
                </Select>
            )}
            <DialogFooter className="gap-3 sm:gap-0">
                <Button variant="ghost" onClick={onClose} className="rounded-xl h-14 font-black uppercase tracking-widest text-[10px] flex-1">Abort</Button>
                <Button onClick={handleConfirm} disabled={!selectedUser} className="rounded-xl h-14 font-black uppercase tracking-widest text-[10px] flex-1 shadow-lg shadow-primary/20">
                    <UserPlus size={14} className="mr-2" />
                    Authorize Staff
                </Button>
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

    const handleAssignStaff = async (userId: string) => {
        if (!firestore || !assigningAgency) return;
        try {
            const userRef = doc(firestore, 'users', userId);
            
            await updateDoc(userRef, { 
                role: 'sub_agent', 
                managedAgencyId: assigningAgency.id,
                updatedAt: new Date()
            });
            
            toast({ title: "Delegation Complete", description: `User promoted to Sub-Agent for ${assigningAgency.name}.` });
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
                    <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm border border-primary/5">
                        <Building size={20} />
                    </div>
                    <div className="flex flex-col">
                        <span className="font-black text-sm text-foreground uppercase tracking-tighter">{row.original.name}</span>
                        <span className="text-[9px] text-muted-foreground font-black uppercase tracking-widest">{(row.original.operatingCities?.length || 0)} Hub Cities</span>
                    </div>
                </div>
            )
        },
        {
            accessorKey: 'isVerified',
            header: 'Trust Score',
            cell: ({ row }) => row.original.isVerified ? (
                <Badge className="bg-blue-500/10 text-blue-500 border-blue-500/20 gap-1.5 h-6 text-[9px] font-black uppercase px-2.5">
                    <ShieldCheck size={12} strokeWidth={3} /> Verified Hub
                </Badge>
            ) : (
                <Badge variant="outline" className="opacity-40 h-6 text-[9px] font-black uppercase px-2.5 tracking-widest">Unverified</Badge>
            )
        },
        {
            accessorKey: 'staff',
            header: 'Operational Staff',
            cell: ({ row }) => <StaffCluster agencyId={row.original.id} />
        },
        {
            accessorKey: 'status',
            header: 'Protocol State',
            cell: ({ row }) => {
                const status = row.original.status || 'pending';
                const config = {
                    active: { label: 'Active Node', color: 'bg-green-500/10 text-green-500 border-green-500/20' },
                    pending: { label: 'In Review', color: 'bg-orange-500/10 text-orange-500 border-orange-500/20' },
                    suspended: { label: 'Offline Lock', color: 'bg-destructive/10 text-destructive border-destructive/20' }
                };
                const { label, color } = config[status] || config.pending;
                return (
                    <Badge variant="outline" className={cn("capitalize h-6 text-[9px] font-black px-2.5 tracking-widest", color)}>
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
                                <Button variant="ghost" className="h-9 w-9 p-0 hover:bg-secondary rounded-xl transition-all">
                                    <MoreHorizontal className="h-5 w-5" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-64 rounded-2xl p-2 shadow-2xl border-border/50">
                                <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground px-3 py-2.5">Mission Parameters</DropdownMenuLabel>
                                
                                {agency.status !== 'active' && (
                                    <DropdownMenuItem onSelect={() => handleStatusUpdate(agency.id, 'active')} className="text-green-500 font-bold gap-3 py-3 px-3 rounded-xl cursor-pointer">
                                        <CheckCircle2 size={16} /> Approve Terminal
                                    </DropdownMenuItem>
                                )}
                                
                                {agency.status !== 'pending' && (
                                    <DropdownMenuItem onSelect={() => handleStatusUpdate(agency.id, 'pending')} className="gap-3 py-3 px-3 rounded-xl cursor-pointer">
                                        <Clock size={16} /> Mark Under Review
                                    </DropdownMenuItem>
                                )}

                                <DropdownMenuSeparator className="my-1.5 opacity-50" />
                                <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground px-3 py-2.5">Delegation Core</DropdownMenuLabel>
                                
                                <DropdownMenuItem onSelect={() => toggleVerification(agency)} className="gap-3 py-3 px-3 rounded-xl cursor-pointer font-bold">
                                    <ShieldCheck size={16} /> {agency.isVerified ? 'Revoke Protocol' : 'Verify Intelligence'}
                                </DropdownMenuItem>
                                
                                <DropdownMenuItem onSelect={() => setAssigningAgency(agency)} className="gap-3 py-3 px-3 rounded-xl cursor-pointer font-black text-primary">
                                    <UserPlus size={16} /> Delegate Staff
                                </DropdownMenuItem>
                                
                                <DropdownMenuSeparator className="my-1.5 opacity-50" />
                                
                                <DropdownMenuItem 
                                    className="text-destructive font-bold gap-3 py-3 px-3 rounded-xl cursor-pointer" 
                                    onSelect={() => handleStatusUpdate(agency.id, 'suspended')}
                                >
                                    <AlertTriangle size={16} /> Execute Lock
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
            <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2.5rem]">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-10 p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                    <div className="flex items-center gap-4">
                        <div className="size-14 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-xl shadow-primary/5 border border-primary/10">
                            <Building size={28} />
                        </div>
                        <div>
                            <CardTitle className="text-3xl font-black uppercase tracking-tighter">Agency Network</CardTitle>
                            <CardDescription className="text-xs font-bold uppercase tracking-widest mt-1 opacity-60">National Transport Hub Administration</CardDescription>
                        </div>
                    </div>
                    <Badge variant="outline" className="h-10 px-5 rounded-xl font-black text-[10px] uppercase tracking-[0.3em] bg-background/50 border-primary/20 text-primary">
                        <Activity className="size-3.5 mr-2 animate-pulse" /> Live Cluster Sync
                    </Badge>
                </CardHeader>
                <CardContent className="p-0">
                    {isLoading ? <div className="p-20 flex justify-center"><LoadingSpinner /></div> : (
                        <div className="overflow-x-auto no-scrollbar">
                            <DataTable columns={columns} data={filteredAgencies} filterColumn="name" />
                        </div>
                    )}
                </CardContent>
            </Card>

            <Dialog open={!!assigningAgency} onOpenChange={(open) => !open && setAssigningAgency(null)}>
                <DialogContent className="max-w-md rounded-[2.5rem] p-0 overflow-hidden border-none shadow-2xl bg-background">
                    <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10">
                        <DialogTitle className="font-black text-2xl uppercase tracking-tighter text-foreground flex items-center gap-3">
                            <UserPlus size={24} className="text-primary" /> Delegate Staff
                        </DialogTitle>
                        <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">Authorized Agency: {assigningAgency?.name}</DialogDescription>
                    </DialogHeader>
                    <div className="p-8">
                        {assigningAgency && (
                            <AssignStaffDialog 
                                agency={assigningAgency} 
                                onClose={() => setAssigningAgency(null)}
                                onAssign={handleAssignStaff}
                            />
                        )}
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
