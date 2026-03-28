'use client';

import React, { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormDescription, FormMessage } from '@/components/ui/form';
import { Save, Radio, Navigation, Truck, ShieldCheck } from 'lucide-react';
import { useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';

const schema = z.object({
  driverRadiusKm: z.coerce.number().min(1).max(200),
  agentRadiusKm: z.coerce.number().min(1).max(200),
  dispatchRadiusKm: z.coerce.number().min(1).max(500),
  jobTimeoutSec: z.coerce.number().min(10).max(300),
  autoAssign: z.boolean(),
  fallbackToNextNearest: z.boolean(),
});

type ProximityFormValues = z.infer<typeof schema>;

const DEFAULTS: ProximityFormValues = {
  driverRadiusKm: 20,
  agentRadiusKm: 20,
  dispatchRadiusKm: 30,
  jobTimeoutSec: 30,
  autoAssign: true,
  fallbackToNextNearest: true,
};

export default function ProximitySettingsPage() {
  const { toast } = useToast();
  const firestore = useFirestore();

  const settingsRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return doc(firestore, 'system/settings/proximity', 'config');
  }, [firestore]);

  const { data: current, isLoading } = useDoc<ProximityFormValues>(settingsRef);

  const form = useForm<ProximityFormValues>({
    resolver: zodResolver(schema),
    values: current
      ? {
          driverRadiusKm: current.driverRadiusKm ?? DEFAULTS.driverRadiusKm,
          agentRadiusKm: current.agentRadiusKm ?? DEFAULTS.agentRadiusKm,
          dispatchRadiusKm: current.dispatchRadiusKm ?? DEFAULTS.dispatchRadiusKm,
          jobTimeoutSec: current.jobTimeoutSec ?? DEFAULTS.jobTimeoutSec,
          autoAssign: current.autoAssign ?? DEFAULTS.autoAssign,
          fallbackToNextNearest: current.fallbackToNextNearest ?? DEFAULTS.fallbackToNextNearest,
        }
      : DEFAULTS,
  });

  const onSubmit = async (data: ProximityFormValues) => {
    if (!settingsRef) return;
    try {
      await setDoc(settingsRef, { ...data, updatedAt: serverTimestamp() }, { merge: true });
      toast({ title: 'Proximity Config Saved', description: 'New radius rules will take effect on next job creation.' });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Save Failed', description: error.message });
    }
  };

  if (isLoading) return <LoadingSpinner />;

  return (
    <div className="flex-1 space-y-6 p-4 pt-6 md:p-8 animate-in fade-in duration-700">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-black tracking-tighter uppercase text-foreground">Proximity Engine</h2>
          <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1">
            Configure geo-radius rules for job dispatch across all services
          </p>
        </div>
        <Button
          onClick={form.handleSubmit(onSubmit)}
          disabled={form.formState.isSubmitting}
          className="shadow-lg shadow-primary/20 h-12 px-8 font-black uppercase tracking-widest text-xs"
        >
          <Save className="size-4 mr-2" />
          {form.formState.isSubmitting ? 'Saving...' : 'Deploy Config'}
        </Button>
      </div>

      <Form {...form}>
        <form className="space-y-6 max-w-3xl" onSubmit={form.handleSubmit(onSubmit)}>

          {/* Driver / Agent Radius */}
          <Card className="border-none shadow-sm bg-card overflow-hidden">
            <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
              <div className="flex items-center gap-3">
                <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                  <Radio size={20} />
                </div>
                <div>
                  <CardTitle className="text-lg font-black uppercase tracking-tight">Field Partner Radius</CardTitle>
                  <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">
                    Drivers and delivery agents only see jobs within this radius
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="pt-6 grid grid-cols-2 gap-6">
              <FormField control={form.control} name="driverRadiusKm" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-[10px] font-black uppercase opacity-60">Driver Radius (km)</FormLabel>
                  <FormControl>
                    <div className="relative">
                      <Input type="number" {...field} className="bg-background font-black h-12 pr-12" />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-bold">km</span>
                    </div>
                  </FormControl>
                  <FormDescription className="text-[10px]">Ride & taxi requests — default 20km</FormDescription>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="agentRadiusKm" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-[10px] font-black uppercase opacity-60">Agent Radius (km)</FormLabel>
                  <FormControl>
                    <div className="relative">
                      <Input type="number" {...field} className="bg-background font-black h-12 pr-12" />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-bold">km</span>
                    </div>
                  </FormControl>
                  <FormDescription className="text-[10px]">Food, parcel, logistics — default 20km</FormDescription>
                  <FormMessage />
                </FormItem>
              )} />
            </CardContent>
          </Card>

          {/* Dispatch Radius */}
          <Card className="border-none shadow-sm bg-card overflow-hidden">
            <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
              <div className="flex items-center gap-3">
                <div className="size-10 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-500 shadow-sm">
                  <Truck size={20} />
                </div>
                <div>
                  <CardTitle className="text-lg font-black uppercase tracking-tight">Dispatch Radius</CardTitle>
                  <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">
                    Dispatch operators can view and assign jobs within this radius
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="pt-6 grid grid-cols-2 gap-6">
              <FormField control={form.control} name="dispatchRadiusKm" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-[10px] font-black uppercase opacity-60">Dispatch Radius (km)</FormLabel>
                  <FormControl>
                    <div className="relative">
                      <Input type="number" {...field} className="bg-background font-black h-12 pr-12" />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-bold">km</span>
                    </div>
                  </FormControl>
                  <FormDescription className="text-[10px]">Central dispatch overview — default 30km</FormDescription>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="jobTimeoutSec" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-[10px] font-black uppercase opacity-60">Job Request Timeout (s)</FormLabel>
                  <FormControl>
                    <div className="relative">
                      <Input type="number" {...field} className="bg-background font-black h-12 pr-8" />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-bold">s</span>
                    </div>
                  </FormControl>
                  <FormDescription className="text-[10px]">Auto-decline after this many seconds — default 30s</FormDescription>
                  <FormMessage />
                </FormItem>
              )} />
            </CardContent>
          </Card>

          {/* Auto-Assignment Rules */}
          <Card className="border-none shadow-sm bg-card overflow-hidden">
            <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
              <div className="flex items-center gap-3">
                <div className="size-10 rounded-xl bg-green-500/10 flex items-center justify-center text-green-500 shadow-sm">
                  <ShieldCheck size={20} />
                </div>
                <div>
                  <CardTitle className="text-lg font-black uppercase tracking-tight">Auto-Assignment Rules</CardTitle>
                  <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">
                    Control how jobs are automatically matched to the nearest available partner
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="pt-6 space-y-5">
              <FormField control={form.control} name="autoAssign" render={({ field }) => (
                <FormItem className="flex items-center justify-between rounded-2xl border border-border/50 bg-secondary/20 p-5">
                  <div>
                    <FormLabel className="text-sm font-black">Auto-Assign to Nearest Partner</FormLabel>
                    <FormDescription className="text-xs mt-1">
                      When a job is created, automatically dispatch to the closest available driver/agent within the radius.
                    </FormDescription>
                  </div>
                  <button
                    type="button"
                    onClick={() => field.onChange(!field.value)}
                    className={`relative inline-flex h-7 w-12 shrink-0 rounded-full border-2 border-transparent transition-colors ${field.value ? 'bg-primary' : 'bg-muted'}`}
                  >
                    <span className={`inline-block h-6 w-6 rounded-full bg-white shadow-lg transition-transform ${field.value ? 'translate-x-5' : 'translate-x-0'}`} />
                  </button>
                </FormItem>
              )} />
              <FormField control={form.control} name="fallbackToNextNearest" render={({ field }) => (
                <FormItem className="flex items-center justify-between rounded-2xl border border-border/50 bg-secondary/20 p-5">
                  <div>
                    <FormLabel className="text-sm font-black">Fallback to Next-Nearest on Rejection</FormLabel>
                    <FormDescription className="text-xs mt-1">
                      If the closest partner declines, auto-offer the job to the next closest partner within the radius.
                    </FormDescription>
                  </div>
                  <button
                    type="button"
                    onClick={() => field.onChange(!field.value)}
                    className={`relative inline-flex h-7 w-12 shrink-0 rounded-full border-2 border-transparent transition-colors ${field.value ? 'bg-primary' : 'bg-muted'}`}
                  >
                    <span className={`inline-block h-6 w-6 rounded-full bg-white shadow-lg transition-transform ${field.value ? 'translate-x-5' : 'translate-x-0'}`} />
                  </button>
                </FormItem>
              )} />
            </CardContent>
          </Card>

        </form>
      </Form>
    </div>
  );
}
