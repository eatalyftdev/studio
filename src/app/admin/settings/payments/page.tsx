'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from '@/components/ui/form';
import { useAdmin } from '@/hooks/use-admin';
import { useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Wallet, ShieldCheck, Zap, AlertCircle, Link as LinkIcon } from 'lucide-react';

const mesombSchema = z.object({
  applicationKey: z.string().min(1, 'Application Key is required'),
  accessKey: z.string().min(1, 'Access Key is required'),
  secretKey: z.string().min(1, 'Secret Key is required'),
  mode: z.enum(['sandbox', 'live']).default('sandbox'),
});

type MesombFormValue = z.infer<typeof mesombSchema>;

export default function PaymentsPage() {
  const { toast } = useToast();
  const { isAdmin } = useAdmin();
  const firestore = useFirestore();

  const settingsRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'system/settings/payments', 'mesomb');
  }, [firestore]);

  const { data: mesombSettings, isLoading } = useDoc<MesombFormValue>(settingsRef);
  
  const form = useForm<MesombFormValue>({
    resolver: zodResolver(mesombSchema),
    values: {
        applicationKey: mesombSettings?.applicationKey || '',
        accessKey: mesombSettings?.accessKey || '',
        secretKey: mesombSettings?.secretKey || '',
        mode: mesombSettings?.mode || 'sandbox',
    },
  });

  const onSubmit = async (data: MesombFormValue) => {
    if (!settingsRef || !isAdmin) return;

    try {
        await setDoc(settingsRef, {
            ...data,
            updatedAt: serverTimestamp(),
        }, { merge: true });

        toast({ 
            title: "Payment Gateway Updated", 
            description: "MeSomb configuration has been successfully saved to the platform core." 
        });
    } catch (error) {
        toast({
            variant: 'destructive',
            title: "Update Failed",
            description: (error as Error).message
        });
    }
  };

  if (isLoading) return <LoadingSpinner />;

  return (
    <div className="flex-1 space-y-6 p-4 pt-6 md:p-8 animate-in fade-in duration-700">
      <div className="flex items-center justify-between">
        <div>
            <h2 className="text-3xl font-black tracking-tighter uppercase text-foreground">Payment Gateway</h2>
            <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1">Configure mobile money and digital transactions</p>
        </div>
        <Button 
            onClick={form.handleSubmit(onSubmit)} 
            disabled={form.formState.isSubmitting || !isAdmin}
            className="shadow-lg shadow-primary/20 h-12 px-8 font-black uppercase tracking-widest text-xs"
        >
            {form.formState.isSubmitting ? 'Syncing...' : 'Save Config'}
        </Button>
      </div>
      
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
            <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2.5rem]">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                            <Zap size={20} />
                        </div>
                        <div>
                            <CardTitle className="text-lg font-black uppercase tracking-tight">MeSomb Integration</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">MTN MoMo & Orange Money credentials</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-8">
                    <Form {...form}>
                        <form className="space-y-6">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <FormField
                                    control={form.control}
                                    name="applicationKey"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Application Key</FormLabel>
                                        <FormControl><Input {...field} className="h-12 bg-secondary/50 font-mono text-sm" placeholder="X-MeSomb-App-Key" disabled={!isAdmin} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="accessKey"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Access Key</FormLabel>
                                        <FormControl><Input {...field} className="h-12 bg-secondary/50 font-mono text-sm" placeholder="X-MeSomb-Access-Key" disabled={!isAdmin} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                            </div>
                            <FormField
                                control={form.control}
                                name="secretKey"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Secret Key</FormLabel>
                                    <FormControl><Input type="password" {...field} className="h-12 bg-secondary/50 font-mono text-sm" placeholder="••••••••••••••••" disabled={!isAdmin}/></FormControl>
                                    <FormDescription className="text-[10px] font-bold uppercase tracking-widest mt-2">Required for secure USSD handshakes and webhook verification.</FormDescription>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                        </form>
                    </Form>
                </CardContent>
            </Card>

            <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2rem]">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                            <ShieldCheck size={20} />
                        </div>
                        <div>
                            <CardTitle className="text-lg font-black uppercase tracking-tight">Security & Mode</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Operational environment settings</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="pt-6">
                    <div className="flex items-center justify-between p-4 rounded-xl border border-dashed border-border/50">
                        <div>
                            <p className="font-bold text-sm">Operation Mode</p>
                            <p className="text-xs text-muted-foreground">Select between test and production servers</p>
                        </div>
                        <div className="flex items-center gap-2 bg-secondary p-1 rounded-lg">
                            <Button 
                                size="sm" 
                                variant={form.watch('mode') === 'sandbox' ? 'default' : 'ghost'} 
                                onClick={() => form.setValue('mode', 'sandbox')}
                                className="h-8 text-[10px] font-black uppercase"
                            >
                                Sandbox
                            </Button>
                            <Button 
                                size="sm" 
                                variant={form.watch('mode') === 'live' ? 'default' : 'ghost'} 
                                onClick={() => form.setValue('mode', 'live')}
                                className="h-8 text-[10px] font-black uppercase"
                            >
                                Production
                            </Button>
                        </div>
                    </div>
                </CardContent>
            </Card>
        </div>

        <div className="space-y-6">
            <Card className="border-none shadow-sm bg-primary text-white overflow-hidden rounded-[2rem]">
                <CardContent className="p-8">
                    <div className="size-12 rounded-xl bg-white/20 flex items-center justify-center mb-6">
                        <Wallet size={24} />
                    </div>
                    <h3 className="text-xl font-black uppercase tracking-tight">Payment Core</h3>
                    <p className="text-sm font-medium text-white/80 mt-2 leading-relaxed">
                        In-app settlement for the EataLyft ecosystem in Cameroon — Notch Pay primary, MeSomb fallback.
                    </p>
                    <div className="mt-8 space-y-4">
                        <div className="p-4 rounded-2xl bg-white/10 border border-white/10 flex items-start gap-3">
                            <LinkIcon className="size-4 shrink-0 mt-0.5" />
                            <div className="space-y-1">
                                <p className="text-[10px] font-black uppercase tracking-widest text-white">Payment Providers</p>
                                <p className="text-[9px] font-mono break-all opacity-60">In-app execution: Notch Pay primary · MeSomb fallback (`payment_providers` table, `/admin/payments/providers` console)</p>
                            </div>
                        </div>
                        <div className="p-4 rounded-2xl bg-white/10 border border-white/10 flex items-start gap-3">
                            <LinkIcon className="size-4 shrink-0 mt-0.5" />
                            <div className="space-y-1">
                                <p className="text-[10px] font-black uppercase tracking-widest text-white">Notch Pay Webhook URL</p>
                                <p className="text-[9px] font-mono break-all opacity-60">https://eatalyft.cm/api/webhook/notchpay</p>
                            </div>
                        </div>
                    </div>
                </CardContent>
            </Card>

            <Card className="border-none shadow-sm bg-secondary/50 overflow-hidden rounded-[2rem]">
                <CardContent className="p-8">
                    <div className="flex items-start gap-3">
                        <AlertCircle className="text-primary size-5 shrink-0" />
                        <div>
                            <p className="text-[10px] font-black uppercase tracking-widest text-primary mb-1">Critical Notice</p>
                            <p className="text-xs font-medium text-muted-foreground leading-relaxed uppercase tracking-tighter">
                                Payments run entirely inside this Next.js app (no microservice). Configure the Notch Pay webhook in the Notch Pay dashboard at `https://eatalyft.cm/api/webhook/notchpay` (events `payment.complete|failed|canceled|expired`), copy the webhook hash into `NOTCHPAY_WEBHOOK_HASH`, and manage provider priority at `/admin/payments/providers`.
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
