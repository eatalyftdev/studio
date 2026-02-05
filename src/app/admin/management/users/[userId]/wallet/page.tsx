'use client';

import React, { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, serverTimestamp, increment, collection } from 'firebase/firestore';
import { updateDocumentNonBlocking, addDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft, Wallet, Star, ShieldAlert, ArrowUpCircle, ArrowDownCircle, RefreshCw, FileText } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import LoadingSpinner from '@/components/loading-spinner';
import { cn } from '@/lib/utils';

export default function UserWalletEditPage() {
    const params = useParams();
    const router = useRouter();
    const firestore = useFirestore();
    const { toast } = useToast();
    const userId = params.userId as string;

    const userRef = useMemoFirebase(() => firestore ? doc(firestore, 'users', userId) : null, [firestore, userId]);
    const walletRef = useMemoFirebase(() => firestore ? doc(firestore, 'wallets', userId) : null, [firestore, userId]);
    
    const { data: userProfile, isLoading: userLoading } = useDoc(userRef);
    const { data: walletData, isLoading: walletLoading } = useDoc(walletRef);

    const [isSaving, setIsSaving] = useState(false);

    const handleAdjustBalance = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!walletRef || !userRef || !firestore || !walletData) return;
        
        setIsSaving(true);
        const formData = new FormData(e.currentTarget);
        
        const newBalance = Number(formData.get('balance'));
        const newPoints = Number(formData.get('points'));
        const reason = formData.get('reason') as string || 'Manual Correction';

        const balanceDelta = newBalance - (walletData.balance || 0);
        const pointsDelta = newPoints - (walletData.points || 0);

        try {
            // 1. Update the separate wallet doc
            updateDocumentNonBlocking(walletRef, {
                balance: newBalance,
                points: newPoints,
                updatedAt: serverTimestamp(),
            });

            // 2. Sync back to the user summary if it exists there
            updateDocumentNonBlocking(userRef, {
                'wallet.balance': newBalance,
                'wallet.points': newPoints,
                'wallet.updatedAt': serverTimestamp()
            });

            // 3. LOG TO LEDGER (Transaction History)
            if (balanceDelta !== 0) {
                const txColRef = collection(firestore, 'users', userId, 'transactions');
                addDocumentNonBlocking(txColRef, {
                    userId,
                    amount: Math.abs(balanceDelta),
                    type: balanceDelta > 0 ? 'credit' : 'debit',
                    status: 'completed',
                    details: `Admin Adjustment: ${reason}`,
                    serviceType: 'System Adjustment',
                    method: 'admin',
                    transactionDate: serverTimestamp(),
                });
            }

            toast({ title: "Financial Ledger Updated", description: `Assets for ${userProfile?.firstName} synchronized and logged.` });
            router.back();
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Adjustment Failed", description: error.message });
        } finally {
            setIsSaving(false);
        }
    };

    if (userLoading || walletLoading) return <LoadingSpinner />;
    if (!walletData) return <div className="p-8 text-center uppercase font-black text-muted-foreground">Wallet Link Severed</div>;

    return (
        <div className="w-full max-w-2xl mx-auto space-y-6 lg:space-y-8 animate-in fade-in duration-700">
            <div className="flex items-center gap-4">
                <Button variant="outline" size="icon" className="rounded-full" onClick={() => router.back()}>
                    <ArrowLeft size={18} />
                </Button>
                <div>
                    <h2 className="text-3xl font-black uppercase tracking-tight text-foreground">Wallet Intelligence</h2>
                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">Financial Audit for {userProfile?.firstName} {userProfile?.lastName}</p>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Card className="border-none shadow-sm bg-primary text-white overflow-hidden">
                    <CardContent className="p-6 flex flex-col gap-2">
                        <p className="text-[10px] font-black uppercase tracking-[0.3em] opacity-60">Liquid Assets</p>
                        <h3 className="text-4xl font-black tracking-tighter">₣{walletData.balance?.toLocaleString()}</h3>
                        <div className="mt-4 flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest">
                            <Wallet size={12} /> EataPay Balance
                        </div>
                    </CardContent>
                </Card>
                <Card className="border-none shadow-sm bg-card overflow-hidden border-amber-500/20">
                    <CardContent className="p-6 flex flex-col gap-2">
                        <p className="text-[10px] font-black uppercase tracking-[0.3em] text-amber-600 opacity-60">Loyalty Pool</p>
                        <h3 className="text-4xl font-black tracking-tighter text-amber-600">{walletData.points?.toLocaleString()}</h3>
                        <div className="mt-4 flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-amber-600">
                            <Star size={12} className="fill-current" /> Star Points
                        </div>
                    </CardContent>
                </Card>
            </div>

            <Card className="border-none shadow-sm bg-card overflow-hidden">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                            <RefreshCw size={20} />
                        </div>
                        <div>
                            <CardTitle className="text-xl font-black uppercase tracking-tight">Ledger Adjustment</CardTitle>
                            <CardDescription className="text-xs font-bold uppercase tracking-widest mt-1">Manual override of account value</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="pt-8">
                    <form onSubmit={handleAdjustBalance} className="space-y-8">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                            <div className="space-y-3">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">EataPay Balance (₣)</Label>
                                <div className="relative group">
                                    <Input name="balance" type="number" defaultValue={walletData.balance} required className="h-14 bg-secondary/50 border-none rounded-xl font-black text-2xl focus:ring-1 focus:ring-primary pl-10" />
                                    <Wallet className="absolute left-3.5 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                </div>
                                <p className="text-[9px] font-bold text-muted-foreground uppercase leading-relaxed">Adjust liquid funds available for rides and food orders.</p>
                            </div>
                            <div className="space-y-3">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Star Rewards (Pts)</Label>
                                <div className="relative group">
                                    <Input name="points" type="number" defaultValue={walletData.points} required className="h-14 bg-secondary/50 border-none rounded-xl font-black text-2xl focus:ring-1 focus:ring-amber-500 pl-10" />
                                    <Star className="absolute left-3.5 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-amber-500 transition-colors" />
                                </div>
                                <p className="text-[9px] font-bold text-muted-foreground uppercase leading-relaxed">Adjust loyalty points used for redemption and platform ranking.</p>
                            </div>
                        </div>

                        <div className="space-y-3">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Adjustment Reason (Audit Log)</Label>
                            <div className="relative group">
                                <Input name="reason" required placeholder="e.g. Compensation for failed ride #4092" className="h-12 bg-secondary/50 border-none rounded-xl font-bold pl-10" />
                                <FileText className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            </div>
                            <p className="text-[9px] font-bold text-muted-foreground uppercase leading-relaxed px-1">This text will be visible to the user in their transaction history.</p>
                        </div>

                        <div className="p-4 rounded-xl bg-destructive/5 border border-destructive/10 flex items-start gap-4">
                            <ShieldAlert className="size-5 text-destructive shrink-0 mt-0.5" />
                            <div className="space-y-1">
                                <p className="text-xs font-black uppercase tracking-widest text-destructive">Administrative Warning</p>
                                <p className="text-[10px] font-medium text-muted-foreground leading-relaxed">
                                    Manual adjustments bypass standard financial gateways. Every change is logged in the system ledger for audit transparency. Ensure adjustments are verified via support ticket.
                                </p>
                            </div>
                        </div>

                        <Button type="submit" disabled={isSaving} className="w-full h-16 font-black uppercase tracking-[0.2em] text-sm shadow-xl shadow-primary/20 gap-3">
                            {isSaving ? 'Synchronizing Ledger...' : 'Commit Asset Update'}
                        </Button>
                    </form>
                </CardContent>
            </Card>
        </div>
    );
}