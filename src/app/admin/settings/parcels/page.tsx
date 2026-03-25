'use client';

import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from '@/components/ui/form';
import { Trash, Save, Settings2, Weight, Zap, Percent, ShieldCheck } from 'lucide-react';
import React from 'react';
import { useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, serverTimestamp } from 'firebase/firestore';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import LoadingSpinner from '@/components/loading-spinner';

const weightTierSchema = z.object({
  minWeight: z.coerce.number().min(0),
  maxWeight: z.coerce.number().min(0),
  baseFare: z.coerce.number().min(0),
  baseKm: z.coerce.number().min(0),
});

const parcelSettingsSchema = z.object({
  perKmCost: z.coerce.number().min(0, "Per KM cost is required."),
  agentYieldPercent: z.coerce.number().min(0).max(100).default(65),
  weightTiers: z.array(weightTierSchema),
});

type ParcelSettingsFormValue = z.infer<typeof parcelSettingsSchema>;

export default function ParcelSettingsPage() {
  const { toast } = useToast();
  const firestore = useFirestore();

  const settingsRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'system/settings/parcels', 'config');
  }, [firestore]);

  const { data: currentSettings, isLoading } = useDoc<ParcelSettingsFormValue>(settingsRef);

  const form = useForm<ParcelSettingsFormValue>({
    resolver: zodResolver(parcelSettingsSchema),
    values: {
        perKmCost: currentSettings?.perKmCost || 500,
        agentYieldPercent: currentSettings?.agentYieldPercent || 65,
        weightTiers: currentSettings?.weightTiers || [
            { minWeight: 0.5, maxWeight: 5, baseFare: 1000, baseKm: 10 },
        ]
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "weightTiers"
  });

  const onSubmit = async (data: ParcelSettingsFormValue) => {
    if (!settingsRef) return;
    
    setDocumentNonBlocking(settingsRef, {
        ...data,
        updatedAt: serverTimestamp(),
    }, { merge: true });

    toast({ 
        title: "Logistics Config Updated", 
        description: "New parcel fare and commission parameters have been synchronized." 
    });
  };

  if (isLoading) return <LoadingSpinner />;

  return (
    <div className="flex-1 space-y-6 p-4 pt-6 md:p-8 animate-in fade-in duration-700">
      <div className="flex items-center justify-between">
        <div>
            <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground">Logistics Config</h2>
            <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1">Manage E-send fare logic and agent commission nodes</p>
        </div>
        <Button 
            onClick={form.handleSubmit(onSubmit)} 
            disabled={form.formState.isSubmitting}
            className="shadow-lg shadow-primary/20 h-12 px-8 font-black uppercase tracking-widest text-xs"
        >
            <Save className="size-4 mr-2" />
            {form.formState.isSubmitting ? 'Syncing...' : 'Save Strategy'}
        </Button>
      </div>
      
      <Form {...form}>
        <form className="space-y-8 max-w-4xl">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card className="border-none shadow-sm bg-card overflow-hidden">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                            <Settings2 size={20} />
                        </div>
                        <div>
                            <CardTitle className="text-lg font-black uppercase tracking-tight">Distance Logic</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Global distance-based multipliers</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="pt-6">
                <FormField
                    control={form.control}
                    name="perKmCost"
                    render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Extra KM Cost (₣)</FormLabel>
                        <FormControl><Input type="number" {...field} className="h-12 bg-secondary/50 font-bold" /></FormControl>
                        <FormDescription className="text-[10px]">Fee applied for every kilometer beyond the base distance.</FormDescription>
                        <FormMessage />
                    </FormItem>
                    )}
                />
                </CardContent>
            </Card>

            <Card className="border-none shadow-sm bg-card overflow-hidden">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                            <Percent size={20} />
                        </div>
                        <div>
                            <CardTitle className="text-lg font-black uppercase tracking-tight">Agent Settlement</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Configure revenue share protocols</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="pt-6">
                <FormField
                    control={form.control}
                    name="agentYieldPercent"
                    render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Agent Yield (%)</FormLabel>
                        <FormControl><Input type="number" {...field} className="h-12 bg-secondary/50 font-black text-2xl" /></FormControl>
                        <FormDescription className="text-[10px]">Percentage of the logistics fee credited to the Agent's wallet (e.g., 65).</FormDescription>
                        <FormMessage />
                    </FormItem>
                    )}
                />
                </CardContent>
            </Card>
          </div>

          <Card className="border-none shadow-sm bg-card overflow-hidden">
            <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
                <div className="flex items-center gap-3">
                    <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                        <Weight size={20} />
                    </div>
                    <div>
                        <CardTitle className="text-lg font-black uppercase tracking-tight">Asset Brackets</CardTitle>
                        <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Define base pricing by package weight</CardDescription>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="space-y-6 pt-6">
                {fields.map((field, index) => (
                    <div key={field.id} className="grid grid-cols-2 md:grid-cols-5 gap-4 items-end p-5 rounded-2xl bg-secondary/20 border border-border/50 relative group">
                        <FormField control={form.control} name={`weightTiers.${index}.minWeight`} render={({ field }) => (
                            <FormItem><FormLabel className="text-[10px] font-black uppercase">Min (kg)</FormLabel><FormControl><Input type="number" step="0.1" {...field} className="bg-background font-bold h-10" /></FormControl><FormMessage /></FormItem>
                        )}/>
                         <FormField control={form.control} name={`weightTiers.${index}.maxWeight`} render={({ field }) => (
                            <FormItem><FormLabel className="text-[10px] font-black uppercase">Max (kg)</FormLabel><FormControl><Input type="number" step="0.1" {...field} className="bg-background font-bold h-10" /></FormControl><FormMessage /></FormItem>
                        )}/>
                        <FormField control={form.control} name={`weightTiers.${index}.baseFare`} render={({ field }) => (
                            <FormItem><FormLabel className="text-[10px] font-black uppercase">Base (₣)</FormLabel><FormControl><Input type="number" {...field} className="bg-background font-bold h-10" /></FormControl><FormMessage /></FormItem>
                        )}/>
                         <FormField control={form.control} name={`weightTiers.${index}.baseKm`} render={({ field }) => (
                            <FormItem><FormLabel className="text-[10px] font-black uppercase">Incl. KM</FormLabel><FormControl><Input type="number" {...field} className="bg-background font-bold h-10" /></FormControl><FormMessage /></FormItem>
                        )}/>
                        <div className="flex justify-end pb-1">
                            <Button type="button" variant="ghost" size="icon" onClick={() => remove(index)} className="text-destructive hover:bg-destructive/10"><Trash className="h-4 w-4"/></Button>
                        </div>
                    </div>
                ))}
                <Button type="button" variant="outline" onClick={() => append({ minWeight: 0, maxWeight: 0, baseFare: 0, baseKm: 0 })} className="w-full h-14 border-dashed border-2 hover:bg-secondary transition-all font-black text-xs uppercase tracking-widest rounded-2xl">
                    Add New Asset Bracket
                </Button>
            </CardContent>
          </Card>

          <div className="p-8 rounded-[2.5rem] bg-primary/5 border border-primary/10 flex items-start gap-4">
            <ShieldCheck className="size-6 text-primary shrink-0 mt-0.5" />
            <div className="space-y-1">
                <h4 className="text-sm font-black uppercase tracking-widest">Administrative Guard</h4>
                <p className="text-[10px] font-medium text-muted-foreground leading-relaxed uppercase tracking-widest opacity-60">
                    Settlement logic is synchronized across the cloud cluster. Changes to yield percentages will only affect missions finalized AFTER the protocol update.
                </p>
            </div>
          </div>
        </form>
      </Form>
    </div>
  );
}
