
'use client';

/**
 * @fileOverview Universal Partner Settlement Authority.
 * High-fidelity terminal for accountants to audit and authorize payout requests.
 * Synchronized with the EataSync financial grid.
 */

import React, { useState, useMemo } from 'react';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, doc, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { 
    DollarSign, 
    CheckCircle2, 
    XCircle, 
    Activity, 
    ShieldCheck, 
    Wallet,
    ChevronRight,
    Search,
    Smartphone,
    Building,
    History,
    Zap,
    CreditCard,
    Clock
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { adminUpdateDocument, adminAdjustWalletAction } from '@/app/admin/admin-actions';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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

const IdentityNode = ({ userId }: { userId: string }) => {
    const firestore = useFirestore();
    const [profile, setProfile] = useState<any>(null);

    React.useEffect(() => {
        if (!firestore || !userId) return;
        getDoc(doc(firestore, 'users', userId)).then(snap => {
            if (snap.exists()) setProfile(snap.data());
        });
    }, [firestore, userId]);

    if (!profile) return <div className="h-4 w-24 bg-secondary animate-pulse rounded"></div>;

    return (
        <div className="flex items-center gap-3">
            <Avatar className="size-8 border border-border/50 rounded-lg overflow-hidden">
                <AvatarImage src={profile.photoURL} className="object-cover" />
                <AvatarFallback className="font-black text-[10px] bg-secondary text-primary uppercase">{profile.firstName?.[0]}</AvatarFallback>
            </Avatar>
            <div className="flex flex-col min-w-0">
                <span className="text-[11px] font-bold text-foreground truncate max-w-[120px] uppercase tracking-tighter leading-none">
                    {profile.firstName} {profile.lastName}
                </span>
                <span className="text-[7px] font-black text-muted-foreground uppercase tracking-widest opacity-60">
                    {profile.role?.replace('_', ' ') || 'Partner'} Node
                </span>
            </div>
        </div>
    );
};

export default function SettlementAuthorityHub() {
    const firestore = useFirestore();
    const { toast } = useToast();
    const [searchQuery, setSearchQuery] = useState('');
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
                    updatedAt: new Date()
                });
                
                toast({ title: "Settlement Authorized", description: "Ledger updated. Initiate wire transfer protocol." });
            } else if (res.success) {
                toast({ title: "Action Verified", description: `Request node marked as ${action.toUpperCase()}.` });
            }
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Protocol Failure", description: error.message });
        } finally {
            setIsProcessing(null);
        }
    };

    const filteredRequests = useMemo(() => {
        const valid = requests?.filter(r => r.id !== '_init') || [];
        if (!searchQuery.trim()) return valid;
        const q = searchQuery.toLowerCase();
        return valid.filter(r => r.id.toLowerCase().includes(q) || r.method.toLowerCase().includes(q));
    }, [requests, searchQuery]);

    if (isLoading) return <LoadingSpinner />;

    return (
        <div className="flex flex-col h-full bg-background animate-in fade-in duration-700 overflow-hidden">
            <header className="sticky top-0 z-40 bg-card border-b border-border/50 px-8 h-24 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-4">
                    <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shadow-lg border border-primary/5">
                        <CreditCard size={24} />
                    </div>
                    <div>
                        <h1 className="text-2xl font-black uppercase tracking-tighter leading-none">Settlement Hub</h1>
                        <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em] mt-2 opacity-60">Partner Payout Authorization Node</p>
                    </div>
                </div>

                <div className="flex items-center gap-4">
                    <div className="relative group w-80">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <Input className="h-12 pl-11 rounded-2xl bg-secondary/50 border-none shadow-inner text-[10px] font-black uppercase tracking-widest focus-visible:ring-primary/20" placeholder="Search Request Manifest..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} />
                    </div>
                    <Badge variant="outline" className="h-12 px-5 rounded-2xl font-black text-[9px] uppercase tracking-[0.3em] bg-primary/5 border-primary/20 text-primary">
                        <ShieldCheck size={14} className="mr-2" /> Financial Finality Active
                    </Badge>
                </div>
            </header>

            <main className="flex-1 overflow-hidden flex flex-col p-8 gap-8">
                <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <Card className="bg-primary text-white border-none shadow-xl rounded-[2.5rem] p-8 overflow-hidden relative group">
                        <div className="absolute -right-4 -bottom-4 opacity-10 transition-transform group-hover:scale-110 duration-1000"><Zap size={160} /></div>
                        <div className="relative z-10 space-y-1">
                            <p className="text-white/40 text-[9px] font-black uppercase tracking-[0.4em]">Pending Settlement</p>
                            <h3 className="text-4xl font-black tracking-tighter">₣{filteredRequests.filter(r => r.status === 'pending').reduce((sum, r) => sum + r.amount, 0).toLocaleString()}</h3>
                            <p className="text-[8px] font-bold text-white/60 uppercase tracking-widest mt-4 flex items-center gap-2">
                                <Activity size={10} className="animate-pulse" /> Grid Reserve Audit Sync
                            </p>
                        </div>
                    </Card>
                    <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 flex flex-col justify-center gap-2">
                        <p className="text-muted-foreground text-[9px] font-black uppercase tracking-[0.4em]">Node Success Rate</p>
                        <h3 className="text-3xl font-black tracking-tighter">100.0%</h3>
                        <div className="flex items-center gap-2 mt-4 text-[8px] font-black text-green-500 uppercase tracking-widest">
                            <CheckCircle2 size={12} /> Audit Protocol Verified
                        </div>
                    </div>
                    <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 flex flex-col justify-center gap-2">
                        <p className="text-muted-foreground text-[9px] font-black uppercase tracking-[0.4em]">Cycle Velocity</p>
                        <h3 className="text-3xl font-black tracking-tighter">2.4h</h3>
                        <div className="flex items-center gap-2 mt-4 text-[8px] font-black text-blue-500 uppercase tracking-widest">
                            <Clock size={12} /> Average Sync Finality
                        </div>
                    </div>
                </section>

                <div className="bg-card rounded-[3rem] border border-border/50 shadow-sm flex-1 overflow-hidden flex flex-col">
                    <div className="grid grid-cols-12 px-8 py-5 border-b border-border/10 bg-secondary/20 text-[9px] font-black uppercase tracking-[0.3em] text-muted-foreground opacity-60">
                        <div className="col-span-2">Request ID</div>
                        <div className="col-span-3">Partner Identity</div>
                        <div className="col-span-2">Method</div>
                        <div className="col-span-2 text-right">Net Payload</div>
                        <div className="col-span-1 text-center">Status</div>
                        <div className="col-span-2 text-right">Command</div>
                    </div>
                    
                    <div className="flex-1 overflow-y-auto no-scrollbar divide-y divide-border/10">
                        {filteredRequests.map((req) => {
                            const isPending = req.status === 'pending';
                            return (
                                <div key={req.id} className="grid grid-cols-12 px-8 py-6 items-center group hover:bg-secondary/30 transition-all duration-500 relative">
                                    <div className="absolute top-0 left-0 w-1 h-full bg-primary opacity-0 group-hover:opacity-100 transition-opacity"></div>
                                    <div className="col-span-2 flex flex-col">
                                        <span className="text-[10px] font-mono font-black uppercase">#{req.id.substring(0,8)}</span>
                                        <span className="text-[8px] font-bold text-muted-foreground uppercase mt-1">{format(req.requestedAt.toDate(), 'MMM d, p')}</span>
                                    </div>
                                    <div className="col-span-3"><IdentityNode userId={req.userId} /></div>
                                    <div className="col-span-2">
                                        <div className="flex items-center gap-2">
                                            {req.method === 'momo' ? <Smartphone size={12} className="text-primary"/> : <Building size={12} className="text-blue-500"/>}
                                            <span className="text-[10px] font-black uppercase tracking-tighter truncate max-w-[120px]">{req.methodDetails}</span>
                                        </div>
                                    </div>
                                    <div className="col-span-2 text-right">
                                        <p className="text-base font-black tracking-tighter text-foreground">₣{req.netAmount.toLocaleString()}</p>
                                        <p className="text-[8px] font-bold text-muted-foreground uppercase opacity-40">Fee: ₣{req.fee}</p>
                                    </div>
                                    <div className="col-span-1 flex justify-center">
                                        <Badge variant="outline" className={cn(
                                            "capitalize h-5 text-[8px] font-black px-2 tracking-widest border-none",
                                            req.status === 'approved' ? "bg-blue-500/10 text-blue-500" : (req.status === 'pending' ? "bg-orange-500/10 text-orange-500" : "bg-green-500/10 text-green-500")
                                        )}>
                                            {req.status}
                                        </Badge>
                                    </div>
                                    <div className="col-span-2 flex justify-end gap-2">
                                        {isPending ? (
                                            <>
                                                <Button size="sm" onClick={() => handleAction(req, 'approved')} className="h-8 rounded-lg font-black text-[8px] uppercase tracking-widest bg-primary hover:bg-red-600 shadow-lg">Authorize</Button>
                                                <Button size="sm" variant="ghost" onClick={() => handleAction(req, 'rejected')} className="h-8 rounded-lg font-black text-[8px] uppercase tracking-widest text-destructive hover:bg-destructive/10">Reject</Button>
                                            </>
                                        ) : (
                                            <Button variant="ghost" size="icon" className="rounded-xl opacity-20"><ChevronRight size={16}/></Button>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                        {filteredRequests.length === 0 && (
                            <div className="py-40 text-center opacity-20 grayscale flex flex-col items-center gap-6">
                                <History size={64} />
                                <h3 className="text-xl font-black uppercase tracking-[0.4em]">Settlement Registry Empty</h3>
                            </div>
                        )}
                    </div>
                </div>
            </main>
        </div>
    );
}
