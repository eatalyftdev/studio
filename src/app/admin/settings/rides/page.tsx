'use client';

import React from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from '@/components/ui/form';
import { Trash, Save, Navigation, Car, Gem } from 'lucide-react';
import { useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';

const rideTierSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  baseFare: z.coerce.number().min(0),
  baseKm: z.coerce.number().min(0),
  perKmCost: z.coerce.number().min(0),
  perMinCost: z.coerce.number().min(0),
  minFare: z.coerce.number().min(0),
});

const rideSettingsSchema = z.object({
  tiers: z.array(rideTierSchema),
});

type RideSettingsFormValue = z.infer<typeof rideSettingsSchema>;

export default function RideSettingsPage() {
  const { toast } = useToast();
  const firestore = useFirestore();

  const settingsRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'system/settings/rides', 'config');
  }, [firestore]);

  const { data: currentSettings, isLoading } = useDoc<RideSettingsFormValue>(settingsRef);

  const form = useForm<RideSettingsFormValue>({
    resolver: zodResolver(rideSettingsSchema),
    values: {
        tiers: currentSettings?.tiers || [
            { id: 'lyftgo', name: 'LyftGo', baseFare: 1000, baseKm: 3, perKmCost: 200, perMinCost: 15, minFare: 600 },
            { id: 'premium', name: 'LyftGo Premium', baseFare: 2500, baseKm: 2, perKmCost: 500, perMinCost: 50, minFare: 1500 },
        ]
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "tiers"
  });

  const onSubmit = async (data: RideSettingsFormValue) => {
    if (!settingsRef) return;
    try {
        await setDoc(settingsRef, {
            ...data,
            updatedAt: serverTimestamp(),
        }, { merge: true });

        toast({ 
            title: "Mobility Config Updated", 
            description: "Dynamic ride fare parameters have been deployed." 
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
            <h2 className="text-3xl font-black tracking-tighter uppercase text-foreground">Mobility Config</h2>
            <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1">Manage fare logic for all service tiers</p>
        </div>
        <Button 
            onClick={form.handleSubmit(onSubmit)} 
            disabled={form.formState.isSubmitting}
            className="shadow-lg shadow-primary/20 h-12 px-8 font-black uppercase tracking-widest text-xs"
        >
            <Save className="size-4 mr-2" />
            {form.formState.isSubmitting ? 'Syncing...' : 'Deploy Tiers'}
        </Button>
      </div>
      
      <Form {...form}>
        <form className="space-y-8 max-w-5xl">
          <Card className="border-none shadow-sm bg-card overflow-hidden">
            <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
                <div className="flex items-center gap-3">
                    <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                        <Navigation size={20} />
                    </div>
                    <div>
                        <CardTitle className="text-lg font-black uppercase tracking-tight">Active Service Tiers</CardTitle>
                        <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Configure parameters for each mobility class</CardDescription>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="space-y-6 pt-6">
                {fields.map((field, index) => (
                    <div key={field.id} className="p-6 rounded-[2rem] bg-secondary/20 border border-border/50 relative overflow-hidden group">
                        <div className="flex items-center justify-between mb-6">
                            <div className="flex items-center gap-3">
                                <div className="size-10 rounded-xl bg-background flex items-center justify-center border border-border/50 shadow-inner">
                                    {form.watch(`tiers.${index}.id`) === 'premium' ? <Gem className="size-5 text-amber-500" /> : <Car className="size-5 text-primary" />}
                                </div>
                                <FormField control={form.control} name={`tiers.${index}.name`} render={({ field }) => (
                                    <FormControl><Input {...field} className="h-10 bg-transparent border-none font-black text-xl tracking-tighter w-48 focus-visible:ring-0 p-0" /></FormControl>
                                )}/>
                            </div>
                            <Button type="button" variant="ghost" size="icon" onClick={() => remove(index)} className="text-destructive hover:bg-destructive/10"><Trash className="h-4 w-4"/></Button>
                        </div>

                        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                            <FormField control={form.control} name={`tiers.${index}.id`} render={({ field }) => (
                                <FormItem><FormLabel className="text-[10px] font-black uppercase opacity-60">Internal ID</FormLabel><FormControl><Input {...field} className="bg-background font-mono font-bold h-10 text-xs" /></FormControl></FormItem>
                            )}/>
                            <FormField control={form.control} name={`tiers.${index}.baseFare`} render={({ field }) => (
                                <FormItem><FormLabel className="text-[10px] font-black uppercase opacity-60">Base (₣)</FormLabel><FormControl><Input type="number" {...field} className="bg-background font-black h-10" /></FormControl></FormItem>
                            )}/>
                            <FormField control={form.control} name={`tiers.${index}.baseKm`} render={({ field }) => (
                                <FormItem><FormLabel className="text-[10px] font-black uppercase opacity-60">Incl. KM</FormLabel><FormControl><Input type="number" {...field} className="bg-background font-black h-10" /></FormControl></FormItem>
                            )}/>
                            <FormField control={form.control} name={`tiers.${index}.perKmCost`} render={({ field }) => (
                                <FormItem><FormLabel className="text-[10px] font-black uppercase opacity-60">Extra KM</FormLabel><FormControl><Input type="number" {...field} className="bg-background font-black h-10" /></FormControl></FormItem>
                            )}/>
                            <FormField control={form.control} name={`tiers.${index}.perMinCost`} render={({ field }) => (
                                <FormItem><FormLabel className="text-[10px] font-black uppercase opacity-60">Min Unit</FormLabel><FormControl><Input type="number" {...field} className="bg-background font-black h-10" /></FormControl></FormItem>
                            )}/>
                            <FormField control={form.control} name={`tiers.${index}.minFare`} render={({ field }) => (
                                <FormItem><FormLabel className="text-[10px] font-black uppercase opacity-60">Min Threshold</FormLabel><FormControl><Input type="number" {...field} className="bg-background font-black h-10" /></FormControl></FormItem>
                            )}/>
                        </div>
                    </div>
                ))}
                <Button type="button" variant="outline" onClick={() => append({ id: 'new_tier', name: 'New Service', baseFare: 0, baseKm: 0, perKmCost: 0, perMinCost: 0, minFare: 0 })} className="w-full h-14 border-dashed border-2 hover:bg-secondary transition-all font-black text-xs uppercase tracking-widest rounded-2xl">
                    Register New Service Modality
                </Button>
            </CardContent>
          </Card>
        </form>
      </Form>
    </div>
  );
}
