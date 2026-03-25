'use client';

import React, { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft, Wallet, Star, ShieldAlert, RefreshCw, FileText } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import LoadingSpinner from '@/components/loading-spinner';
import { adminAdjustWalletAction } from '@/app/admin/admin-actions';

export default function UserWalletEditPage() {
    const params = useParams();
    const router = useRouter();
    const firestore = useFirestore();
    const { toast } = useToast();
    const userId = params.userId as string;

    const userRef = useMemoFirebase(() => firestore ? doc(firestore, 'users', userId) : null, [firestore, userId]);
    const walletRef = useMemoFirebase(() => firestore ? doc(firestore, 'wallets', userId) : null, [firestore, userId]);
    
    const { data: userProfile, isLoading: userLoading } = useDoc(userRef);
    const { data: walletData, isLoading: walletLoading } = useDoc<any>(walletRef);

    const [isSaving, setIsSaving] = useState(false);

    const handleAdjustBalance = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setIsSaving(true);
        const formData = new FormData(e.currentTarget);
        
        const data = {
            balance: Number(formData.get('balance')),
            points: Number(formData.get('points')),
            reason: formData.get('reason') as string || 'Manual Correction',
        };

        try {
            // Execute atomic update via Admin SDK
            const result = await adminAdjustWalletAction(userId, data);
            if (!result.success) throw new Error((result as { error?: string }).error);

            toast({ title: "Financial Ledger Updated", description: "EataPay balance and Star Rewards synchronized via Admin SDK." });
            router.back();
        } catch (error) {
            toast({ variant: 'destructive', title: "Adjustment Failed", description: (error as Error).message });
        } finally {
            setIsSaving(false);
        }
    };

    if (userLoading || walletLoading) return <LoadingSpinner />;
    if (!walletData) return <div className="p-8 text-center uppercase font-black text-muted-foreground">Wallet Node Offline</div>;

    return (
        <div className="w-full max-w-2xl mx-auto space-y-6 lg:space-y-8 animate-in fade-in duration-700">
            <div className="flex items-center gap-4">
                <Button variant="outline" size="icon" className="rounded-full" onClick={() => router.back()}>
                    <ArrowLeft size={18} />
                </Button>
                <div>
                    <h2 className="text-3xl font-black uppercase tracking-tight text-foreground">Wallet Intelligence</h2>
                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">Financial Audit: {userProfile?.firstName} {userProfile?.lastName}</p>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Card className="border-none shadow-sm bg-primary text-white overflow-hidden rounded-[2rem]">
                    <CardContent className="p-8 flex flex-col gap-2">
                        <p className="text-[10px] font-black uppercase tracking-[0.3em] opacity-60">Liquid Assets</p>
                        <h3 className="text-4xl font-black tracking-tighter">₣{walletData.balance?.toLocaleString()}</h3>
                        <div className="mt-4 flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest">
                            <Wallet size={12} /> EataPay Balance
                        </div>
                    </CardContent>
                </Card>
                <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2rem] border-amber-500/20">
                    <CardContent className="p-8 flex flex-col gap-2">
                        <p className="text-[10px] font-black uppercase tracking-[0.3em] text-amber-600 opacity-60">Loyalty Pool</p>
                        <h3 className="text-4xl font-black tracking-tighter text-amber-600">{walletData.points?.toLocaleString()}</h3>
                        <div className="mt-4 flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-amber-600">
                            <Star size={12} className="fill-current" /> Star Points
                        </div>
                    </CardContent>
                </Card>
            </div>

            <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2.5rem]">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                            <RefreshCw size={20} />
                        </div>
                        <CardTitle className="text-xl font-black uppercase tracking-tight">Ledger Adjustment</CardTitle>
                    </div>
                </CardHeader>
                <CardContent className="pt-8 p-10">
                    <form onSubmit={handleAdjustBalance} className="space-y-8">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                            <div className="space-y-3">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">EataPay Balance (₣)</Label>
                                <Input name="balance" type="number" defaultValue={walletData.balance} required className="h-14 bg-secondary/50 border-none rounded-2xl font-black text-2xl focus:ring-1 focus:ring-primary px-6 shadow-inner" />
                            </div>
                            <div className="space-y-3">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Star Rewards (Pts)</Label>
                                <Input name="points" type="number" defaultValue={walletData.points} required className="h-14 bg-secondary/50 border-none rounded-2xl font-black text-2xl focus:ring-1 focus:ring-amber-500 px-6 shadow-inner" />
                            </div>
                        </div>

                        <div className="space-y-3">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Adjustment Reason (Audit Log)</Label>
                            <div className="relative group">
                                <Input name="reason" required placeholder="e.g. Compensation for mission latency..." className="h-12 bg-secondary/50 border-none rounded-xl font-bold pl-10" />
                                <FileText className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            </div>
                        </div>

                        <div className="p-6 rounded-[1.5rem] bg-destructive/5 border border-destructive/10 flex items-start gap-4">
                            <ShieldAlert className="size-5 text-destructive shrink-0 mt-0.5" />
                            <p className="text-[10px] font-medium text-muted-foreground leading-relaxed uppercase tracking-widest">
                                Admin SDK Protocol: This operation bypasses all client-side rules to atomically update account value. Every shift is recorded in the system ledger.
                            </p>
                        </div>

                        <Button type="submit" disabled={isSaving} className="w-full h-16 font-black uppercase tracking-[0.2em] text-sm shadow-xl shadow-primary/20">
                            {isSaving ? 'SYNCHRONIZING LEDGER...' : 'COMMIT ASSET UPDATE'}
                        </Button>
                    </form>
                </CardContent>
            </Card>
        </div>
    );
}