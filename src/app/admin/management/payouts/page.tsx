
'use client';

/**
 * @fileOverview Universal Financial Payout Control Terminal.
 * Synchronizes partner withdrawal requests across all ecosystem roles.
 * 
 * - Multi-Role Audit (Drivers, Agents, Vendors, Handymen).
 * - Privileged Admin SDK Approval Nodes.
 * - End-to-End Ledger Finality.
 */

import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, where, orderBy, doc, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { DataTable } from '../users/data-table';
import { ColumnDef } from '@tanstack/react-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { 
    DollarSign, 
    CheckCircle2, 
    XCircle, 
    Activity, 
    ShieldCheck, 
    Wallet,
    User as UserIcon,
    ChevronRight,
    ArrowUpRight,
    Smartphone,
    Building
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { adminUpdateDocument, adminAdjustWalletAction } from '../../admin-actions';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

type PayoutRequest = {
    id: string;
    userId: string;
    amount: number;
    fee: number;
    netAmount: number;
    status: 'pending' | 'approved' | 'rejected' | 'paid';
    role: string;
    method: string;
    methodDetails: string;
    requestedAt: any;
};

const IdentityDisplay = ({ userId }: { userId: string }) => {
    const firestore = useFirestore();
    const [profile, setProfile] = useState<any>(null);

    React.useEffect(() => {
        if (!firestore || !userId) return;
        getDoc(doc(firestore, 'users', userId)).then(snap => {
            if (snap.exists()) setProfile(snap.data());
        });
    }, [firestore, userId]);

    if (!profile) return <div className="h-4 w-24 bg-muted animate-pulse rounded"></div>;

    return (
        <div className="flex items-center gap-3">
            <Avatar className="size-8 border border-border/50">
                <AvatarImage src={profile.photoURL} />
                <AvatarFallback className="font-black text-[10px] bg-secondary text-primary">{profile.firstName[0]}</AvatarFallback>
            </Avatar>
            <div className="flex flex-col">
                <span className="font-bold text-sm text-foreground uppercase tracking-tighter truncate max-w-[120px]">{profile.firstName} {profile.lastName}</span>
                <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">{profile.role?.replace('_', ' ')}</span>
            </div>
        </div>
    );
};

export default function AdminPayoutsManagement() {
    const firestore = useFirestore();
    const { toast } = useToast();
    const [isProcessing, setIsProcessing] = useState<string | null>(null);

    const requestsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'payout_requests'), orderBy('requestedAt', 'desc'));
    }, [firestore]);

    const { data: requests, isLoading } = useCollection<PayoutRequest>(requestsQuery);

    const handleAction = async (request: PayoutRequest, action: 'approved' | 'rejected') => {
        if (!firestore) return;
        setIsProcessing(request.id);
        try {
            // 1. Update Request Node
            const res = await adminUpdateDocument('payout_requests', request.id, { 
                status: action,
                processedAt: new Date(),
            });

            if (res.success && action === 'approved') {
                // 2. Adjust Partner Wallet (Deduct Balance) via Admin SDK
                const walletSnap = await getDoc(doc(firestore, 'wallets', request.userId));
                const currentBalance = walletSnap.data()?.balance || 0;
                
                await adminAdjustWalletAction(request.userId, {
                    balance: currentBalance - request.amount,
                    points: walletSnap.data()?.points || 0,
                    reason: `Payout Sync: Ref #${request.id.substring(0,8)} via ${request.method.toUpperCase()}`
                });
                
                toast({ title: "Settlement Synchronized", description: "Funds deducted from partner node." });
            } else if (res.success) {
                toast({ title: "Action Verified", description: `Request has been marked as ${action.toUpperCase()}.` });
            }
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Protocol Failure", description: error.message });
        } finally {
            setIsProcessing(null);
        }
    };

    const columns: ColumnDef<PayoutRequest>[] = [
        {
            accessorKey: 'id',
            header: 'Request Ref',
            cell: ({ row }) => <span className="font-mono text-[10px] font-black uppercase text-muted-foreground">#{row.original.id.substring(0, 8)}</span>
        },
        {
            accessorKey: 'userId',
            header: 'Partner Identity',
            cell: ({ row }) => <IdentityDisplay userId={row.original.userId} />
        },
        {
            accessorKey: 'method',
            header: 'Settlement Node',
            cell: ({ row }) => (
                <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-2">
                        {row.original.method === 'momo' ? <Smartphone size={12} className="text-primary"/> : (row.original.method === 'bank' ? <Building size={12} className="text-blue-500"/> : <Wallet size={12} className="text-green-500"/>)}
                        <span className="text-[10px] font-black uppercase tracking-tighter">{row.original.method}</span>
                    </div>
                    <p className="text-[9px] font-mono font-bold text-muted-foreground opacity-60 max-w-[150px] truncate">{row.original.methodDetails}</p>
                </div>
            )
        },
        {
            accessorKey: 'amount',
            header: 'Value Matrix',
            cell: ({ row }) => (
                <div className="flex flex-col">
                    <span className="font-black text-foreground text-base leading-none">₣{row.original.amount.toLocaleString()}</span>
                    <span className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest mt-1">Fee: ₣{row.original.fee || 0} • Net: ₣{row.original.netAmount?.toLocaleString() || row.original.amount.toLocaleString()}</span>
                </div>
            )
        },
        {
            accessorKey: 'requestedAt',
            header: 'Temporal Sync',
            cell: ({ row }) => {
                const date = row.original.requestedAt?.toDate?.() || new Date();
                return <span className="text-[10px] font-bold text-muted-foreground uppercase">{format(date, 'MMM d, p')}</span>;
            }
        },
        {
            accessorKey: 'status',
            header: 'Protocol State',
            cell: ({ row }) => {
                const status = row.original.status || 'pending';
                const colors = {
                    pending: 'bg-orange-500/10 text-orange-500 border-orange-500/20',
                    approved: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
                    paid: 'bg-green-500/10 text-green-500 border-green-500/20',
                    rejected: 'bg-destructive/10 text-destructive border-destructive/20'
                };
                return <Badge variant="outline" className={cn("capitalize h-5 text-[9px] font-black px-2 tracking-widest", colors[status])}>{status}</Badge>;
            }
        },
        {
            id: 'actions',
            cell: ({ row }) => {
                const req = row.original;
                if (req.status !== 'pending') return (
                    <Button variant="ghost" size="icon" className="rounded-xl opacity-20" asChild>
                        <Link href={`/admin/management/users/${req.userId}/wallet`}><ChevronRight size={16}/></Link>
                    </Button>
                );
                return (
                    <div className="flex justify-end gap-2">
                        <Button 
                            size="sm" 
                            variant="outline" 
                            className="h-8 rounded-lg font-black text-[9px] uppercase tracking-widest border-green-500/20 text-green-500 hover:bg-green-500 hover:text-white"
                            onClick={() => handleAction(req, 'approved')}
                            disabled={!!isProcessing}
                        >
                            <CheckCircle2 size={12} className="mr-1.5" />
                            Approve
                        </Button>
                        <Button 
                            size="sm" 
                            variant="outline" 
                            className="h-8 rounded-lg font-black text-[9px] uppercase tracking-widest border-destructive/20 text-destructive hover:bg-destructive hover:text-white"
                            onClick={() => handleAction(req, 'rejected')}
                            disabled={!!isProcessing}
                        >
                            <XCircle size={12} className="mr-1.5" />
                            Reject
                        </Button>
                    </div>
                )
            }
        }
    ];

    const filteredRequests = requests?.filter(r => r.id !== '_init') || [];

    return (
        <div className="w-full space-y-6 lg:space-y-8 animate-in fade-in duration-700">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div className="size-14 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-xl shadow-primary/5 border border-primary/10">
                        <DollarSign size={28} />
                    </div>
                    <div>
                        <h2 className="text-3xl font-black uppercase tracking-tighter">Settlement Hub</h2>
                        <p className="text-xs font-bold uppercase tracking-widest mt-1 opacity-60">Global Partner Payout Management</p>
                    </div>
                </div>
                <Badge variant="outline" className="h-10 px-5 rounded-xl font-black text-[10px] uppercase tracking-[0.3em] bg-background/50 border-primary/20 text-primary">
                    <ShieldCheck size={14} className="mr-2" /> Admin SDK Master active
                </Badge>
            </div>

            <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2.5rem]">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6 px-8 flex flex-row items-center justify-between">
                    <div>
                        <CardTitle className="text-xl font-black uppercase tracking-tight">Active Withdrawal Requests</CardTitle>
                        <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Authorization required for final settlement</CardDescription>
                    </div>
                    <div className="size-10 rounded-xl bg-background flex items-center justify-center border border-border/50 shadow-inner">
                        <Activity className="size-5 text-primary animate-pulse" />
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    {isLoading ? <div className="p-20 flex justify-center"><LoadingSpinner /></div> : (
                        <div className="overflow-x-auto no-scrollbar">
                            <DataTable columns={columns} data={filteredRequests} filterColumn="id" />
                        </div>
                    )}
                </CardContent>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="p-8 rounded-[2.5rem] bg-primary/5 border border-primary/10 flex flex-col gap-4">
                    <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shadow-sm"><Activity size={24}/></div>
                    <h4 className="font-black text-sm uppercase tracking-tighter text-foreground">Operational Protocol</h4>
                    <p className="text-xs font-medium text-muted-foreground leading-relaxed uppercase tracking-widest opacity-60">
                        Approval automatically synchronizes the partner's wallet ledger and initiates the bank wire protocol. This operation is terminal.
                    </p>
                </div>
                <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 flex flex-col gap-4">
                    <div className="size-12 rounded-2xl bg-secondary flex items-center justify-center text-foreground shadow-sm border border-border/50"><Wallet size={24}/></div>
                    <h4 className="font-black text-sm uppercase tracking-tighter text-foreground">Escrow Pool Sync</h4>
                    <p className="text-xs font-medium text-muted-foreground leading-relaxed uppercase tracking-widest opacity-60">
                        Ensure total platform liquidity exceeds the cumulative pending payout volume before executing bulk approvals.
                    </p>
                </div>
                <div className="p-8 rounded-[2.5rem] bg-background border-2 border-dashed border-border flex flex-col items-center justify-center text-center gap-4 group cursor-pointer hover:border-primary/30 transition-all">
                    <div className="size-12 rounded-2xl bg-secondary flex items-center justify-center text-muted-foreground group-hover:text-primary transition-all"><ArrowUpRight size={24}/></div>
                    <span className="text-[10px] font-black uppercase tracking-widest">Generate Monthly Payout Audit</span>
                </div>
            </div>
        </div>
    );
}
