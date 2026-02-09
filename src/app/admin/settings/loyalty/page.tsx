
'use client';

import React from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from '@/components/ui/form';
import { useAdmin } from '@/hooks/use-admin';
import { useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { doc, serverTimestamp } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Coins, Sparkles, TrendingUp, Wallet, Info } from 'lucide-react';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';

const loyaltySchema = z.object({
  accrualRate: z.coerce.number().min(0.1, 'Accrual rate must be at least 0.1'),
  redemptionRate: z.coerce.number().min(1, 'Redemption rate must be at least 1 star per 1₣'),
  minRedemption: z.coerce.number().min(10, 'Minimum redemption threshold required'),
  pointsName: z.string().min(1, 'Rewards name is required'),
});

type LoyaltyFormValue = z.infer<typeof loyaltySchema>;

export default function LoyaltySettingsPage() {
  const { toast } = useToast();
  const { isAdmin } = useAdmin();
  const firestore = useFirestore();

  const settingsRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'system/settings/loyalty', 'config');
  }, [firestore]);

  const { data: loyaltySettings, isLoading } = useDoc<LoyaltyFormValue>(settingsRef);
  
  const form = useForm<LoyaltyFormValue>({
    resolver: zodResolver(loyaltySchema),
    values: {
        accrualRate: loyaltySettings?.accrualRate || 1,
        redemptionRate: loyaltySettings?.redemptionRate || 100,
        minRedemption: loyaltySettings?.minRedemption || 100,
        pointsName: loyaltySettings?.pointsName || 'Stars',
    },
  });

  const onSubmit = async (data: LoyaltyFormValue) => {
    if (!settingsRef || !isAdmin) return;

    // Utilize the platform's non-blocking mutation pattern for rapid admin experience
    setDocumentNonBlocking(settingsRef, {
        ...data,
        updatedAt: serverTimestamp(),
    }, { merge: true });

    toast({ 
        title: "Loyalty Strategy Updated", 
        description: "New reward parameters have been synchronized with the platform core." 
    });
  };

  if (isLoading) return <LoadingSpinner />;

  return (
    <div className="flex-1 space-y-6 p-4 pt-6 md:p-8 animate-in fade-in duration-700">
      <div className="flex items-center justify-between">
        <div>
            <h2 className="text-3xl font-black tracking-tighter uppercase text-foreground">Loyalty Management</h2>
            <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1">Configure Star accrual and redemption rules</p>
        </div>
        <Button 
            onClick={form.handleSubmit(onSubmit)} 
            disabled={form.formState.isSubmitting || !isAdmin}
            className="shadow-lg shadow-primary/20 h-12 px-8 font-black uppercase tracking-widest text-xs"
        >
            {form.formState.isSubmitting ? 'Syncing...' : 'Save Strategy'}
        </Button>
      </div>
      
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
            <Card className="border-none shadow-sm bg-card overflow-hidden">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                            <TrendingUp size={20} />
                        </div>
                        <div>
                            <CardTitle className="text-lg font-black uppercase tracking-tight">Earning Rules</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Define how users accumulate rewards</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="pt-6">
                    <Form {...form}>
                        <form className="space-y-6">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <FormField
                                    control={form.control}
                                    name="accrualRate"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Accrual Rate ({form.watch('pointsName')} per 1₣)</FormLabel>
                                        <FormControl><Input {...field} type="number" step="0.1" className="h-12 bg-secondary/50 font-bold" /></FormControl>
                                        <FormDescription className="text-[10px]">1.0 means 1₣ spent = 1 {form.watch('pointsName')} earned.</FormDescription>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="pointsName"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Rewards Brand Name</FormLabel>
                                        <FormControl><Input {...field} className="h-12 bg-secondary/50 font-bold" placeholder="Stars" /></FormControl>
                                        <FormDescription className="text-[10px]">How rewards are called in the UI.</FormDescription>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                            </div>
                        </form>
                    </Form>
                </CardContent>
            </Card>

            <Card className="border-none shadow-sm bg-card overflow-hidden">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                            <Wallet size={20} />
                        </div>
                        <div>
                            <CardTitle className="text-lg font-black uppercase tracking-tight">Conversion Rules</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Convert points to wallet balance</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="pt-6">
                    <Form {...form}>
                        <form className="space-y-6">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <FormField
                                    control={form.control}
                                    name="redemptionRate"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Redemption Rate ({form.watch('pointsName')} for 1₣)</FormLabel>
                                        <FormControl><Input {...field} type="number" className="h-12 bg-secondary/50 font-bold" /></FormControl>
                                        <FormDescription className="text-[10px]">100 means 100 {form.watch('pointsName')} = 1₣.</FormDescription>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="minRedemption"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Min Redemption Threshold</FormLabel>
                                        <FormControl><Input {...field} type="number" className="h-12 bg-secondary/50 font-bold" /></FormControl>
                                        <FormDescription className="text-[10px]">User needs at least this many {form.watch('pointsName')}.</FormDescription>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                            </div>
                        </form>
                    </Form>
                </CardContent>
            </Card>
        </div>

        <div className="space-y-6">
            <Card className="border-none shadow-sm bg-primary text-white overflow-hidden">
                <CardContent className="p-6">
                    <div className="size-12 rounded-xl bg-white/20 flex items-center justify-center mb-6">
                        <Coins size={24} />
                    </div>
                    <h3 className="text-xl font-black uppercase tracking-tight">Strategy Guide</h3>
                    <p className="text-sm font-medium text-white/80 mt-2 leading-relaxed">
                        The Loyalty System is designed to drive repeat usage by rewarding users for every franc spent. 
                    </p>
                    <div className="mt-8 space-y-4">
                        <div className="p-3 rounded-xl bg-white/10 border border-white/10">
                            <p className="text-[10px] font-black uppercase tracking-widest mb-1 opacity-60">Current Value</p>
                            <p className="text-sm font-bold">10,000 {form.watch('pointsName')} = ₣{Math.floor(10000 / (form.watch('redemptionRate') || 100)).toLocaleString()}</p>
                        </div>
                        <div className="flex items-start gap-3">
                            <div className="size-2 rounded-full bg-white mt-1.5 shrink-0"></div>
                            <span className="text-[10px] font-black uppercase tracking-widest opacity-80 leading-relaxed">Higher redemption rates make stars less valuable to the user.</span>
                        </div>
                    </div>
                </CardContent>
            </Card>

            <Card className="border-none shadow-sm bg-secondary/50 overflow-hidden">
                <CardContent className="p-6">
                    <div className="flex items-start gap-3">
                        <Info className="text-primary size-5 shrink-0" />
                        <div>
                            <p className="text-[10px] font-black uppercase tracking-widest text-primary mb-1">Administrative Note</p>
                            <p className="text-xs font-medium text-muted-foreground leading-relaxed">
                                Changes to loyalty rules are applied instantly. Users currently in checkout will see the updated accrual rates upon their next transaction attempt.
                            </p>
                        </div>
                    </div>
                </CardContent>
            </Card>
        </div>
      </div>
    </div>
  );
}
