'use client';

/**
 * Admin → Settings → Bus Pricing
 *
 * Central control panel for the Bus Commission, Fees & Agency engine.
 * Mirrors the architecture of /admin/settings/parcels.
 *
 * Persists to Firestore: system/settings/bus/config
 */

import React, { useEffect, useMemo, useState } from 'react';
import { useForm, useFieldArray, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import Link from 'next/link';
import { doc, serverTimestamp } from 'firebase/firestore';
import { useFirestore, useDoc, useMemoFirebase, useUser } from '@/firebase';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import LoadingSpinner from '@/components/loading-spinner';
import {
  ArrowLeft, Bus, Save, Plus, Trash2, Coins, Zap, Calculator,
  CheckCircle2, RotateCcw, Route as RouteIcon,
} from 'lucide-react';
import {
  BusConfig, DEFAULT_BUS_CONFIG, calculateBusBreakdown, formatXAF,
} from '@/lib/bus/pricing';
import { cn } from '@/lib/utils';

/* ------------------------------------------------------------------------- */
/*  Schema                                                                    */
/* ------------------------------------------------------------------------- */

const feeSchema = z.object({
  type: z.enum(['percentage', 'fixed']),
  value: z.coerce.number().min(0, 'Must be ≥ 0'),
});

const routeSchema = z.object({
  fromCity: z.string().min(1, 'Required'),
  toCity: z.string().min(1, 'Required'),
  basePrice: z.coerce.number().min(0).optional().or(z.literal('').transform(() => undefined)),
});

const configSchema = z.object({
  defaultBasePrice: z.coerce.number().min(0, 'Must be ≥ 0'),
  platformFee: z.object({ type: z.literal('fixed'), value: z.literal(200) }),
  agencyCommission: z.literal(100),
  subAgentCommission: z.literal(0),
  peakPricingEnabled: z.boolean(),
  peakMultiplier: z.coerce.number().min(1, 'Must be ≥ 1'),
  routeOverrides: z.array(routeSchema),
});

type FormValues = z.infer<typeof configSchema>;

/* ------------------------------------------------------------------------- */
/*  Page                                                                      */
/* ------------------------------------------------------------------------- */

export default function AdminBusSettingsPage() {
  const firestore = useFirestore();
  const { user } = useUser();
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);

  const configRef = useMemoFirebase(
    () => (firestore ? doc(firestore, 'system', 'settings', 'bus', 'config') : null),
    [firestore]
  );
  const { data: existing, isLoading } = useDoc<BusConfig>(configRef);

  const {
    control, register, handleSubmit, watch, reset, formState: { errors, isDirty },
  } = useForm<FormValues>({
    resolver: zodResolver(configSchema),
    defaultValues: DEFAULT_BUS_CONFIG as FormValues,
  });

  const { fields, append, remove } = useFieldArray({ control, name: 'routeOverrides' });

  // Hydrate the form when Firestore loads
  useEffect(() => {
    if (existing) {
      reset({
        defaultBasePrice: existing.defaultBasePrice ?? DEFAULT_BUS_CONFIG.defaultBasePrice,
        platformFee: { type: 'fixed', value: 200 },
        agencyCommission: 100,
        subAgentCommission: 0,
        peakPricingEnabled: existing.peakPricingEnabled ?? false,
        peakMultiplier: existing.peakMultiplier ?? DEFAULT_BUS_CONFIG.peakMultiplier,
        routeOverrides: (existing.routeOverrides ?? []).map((rule: any) => ({ fromCity: rule.fromCity, toCity: rule.toCity, basePrice: rule.basePrice })),
      });
    }
  }, [existing, reset]);

  const watched = watch();

  // Live preview (single-seat customer + single-seat sub-agent)
  const previewCustomer = useMemo(() => calculateBusBreakdown({
    basePrice: watched.defaultBasePrice || 0,
    seatCount: 1,
    isSubAgent: false,
    isPeak: false,
    config: { ...DEFAULT_BUS_CONFIG, ...watched, currency: 'XAF', routeOverrides: [] } as BusConfig,
  }), [watched]);


  const onSubmit = (values: FormValues) => {
    if (!configRef || !user) return;
    setSaving(true);
    try {
      setDocumentNonBlocking(
        configRef,
        {
          ...values,
          platformFee: { type: 'fixed', value: 200 },
          agencyCommission: 100,
          subAgentCommission: 0,
          routeOverrides: values.routeOverrides.map((rule) => ({ fromCity: rule.fromCity, toCity: rule.toCity, basePrice: rule.basePrice })),
          currency: 'XAF',
          updatedAt: serverTimestamp(),
          updatedBy: user.uid,
        },
        { merge: true }
      );
      toast({
        title: 'Bus Pricing Saved',
        description: 'New rates take effect on the next ticket booked.',
      });
      reset(values); // mark form as not-dirty
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Save failed', description: e.message });
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = () => {
    reset({
      defaultBasePrice: DEFAULT_BUS_CONFIG.defaultBasePrice,
      platformFee: DEFAULT_BUS_CONFIG.platformFee,
      agencyCommission: DEFAULT_BUS_CONFIG.agencyCommission,
      subAgentCommission: DEFAULT_BUS_CONFIG.subAgentCommission,
      peakPricingEnabled: DEFAULT_BUS_CONFIG.peakPricingEnabled,
      peakMultiplier: DEFAULT_BUS_CONFIG.peakMultiplier,
      routeOverrides: [],
    });
    toast({ title: 'Reset to defaults', description: 'Click Save to persist these defaults.' });
  };

  if (isLoading) {
    return <div className="p-20 flex justify-center"><LoadingSpinner /></div>;
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="w-full space-y-8 animate-in fade-in duration-700 pb-24">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link href="/admin/management/commissions">
            <Button type="button" variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50">
              <ArrowLeft size={18} />
            </Button>
          </Link>
          <div className="size-14 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-xl shadow-primary/5 border border-primary/10">
            <Bus size={28} />
          </div>
          <div>
            <h2 className="text-3xl font-black uppercase tracking-tighter">Bus Pricing Engine</h2>
            <p className="text-xs font-bold uppercase tracking-widest mt-1 opacity-60">
              Bus fare settings and the fixed 200 XAF ticket fee
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button" variant="outline" onClick={handleResetDefaults}
            className="h-12 px-5 rounded-2xl font-black uppercase tracking-widest text-xs gap-2"
          >
            <RotateCcw size={14} /> Defaults
          </Button>
          <Button
            type="submit" disabled={saving}
            className="h-12 px-8 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-sm shadow-xl shadow-primary/20 gap-3 transition-all active:scale-[0.98] disabled:opacity-50"
          >
            {saving ? <><Zap size={16} className="animate-pulse" /> Saving…</> : <><Save size={16} /> Save Config</>}
          </Button>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* ───────────────────────────────────── LEFT — Form ───────────────────────────────────── */}
        <div className="lg:col-span-2 space-y-6">

          {/* Base price */}
          <Card className="border-none shadow-sm bg-card rounded-[2rem] overflow-hidden">
            <CardHeader className="bg-secondary/30 border-b border-border/10 pb-5 px-7 pt-6">
              <CardTitle className="text-sm font-black uppercase tracking-widest flex items-center gap-3">
                <Coins size={16} className="text-primary" /> Base Price
              </CardTitle>
            </CardHeader>
            <CardContent className="p-7 space-y-5">
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                  Default Base Price (XAF / seat)
                </Label>
                <Input
                  type="number" step="100" min="0"
                  {...register('defaultBasePrice', { valueAsNumber: true })}
                  className="h-12 bg-secondary/50 border-none rounded-xl font-bold text-lg"
                />
                <p className="text-[10px] text-muted-foreground font-bold">
                  Fallback fare used when a trip has no explicit price set.
                </p>
                {errors.defaultBasePrice && (
                  <p className="text-[10px] text-red-500 font-bold">{errors.defaultBasePrice.message}</p>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Fixed EataLyft ticket fee and agency allocation */}
          <Card className="border-none shadow-sm bg-card rounded-[2rem] overflow-hidden">
            <CardHeader className="bg-secondary/30 border-b border-border/10 pb-5 px-7 pt-6">
              <CardTitle className="text-sm font-black uppercase tracking-widest flex items-center gap-3">
                <Coins size={16} className="text-primary" /> EataLyft Ticket Fee
                <Badge className="ml-2 bg-primary/10 text-primary text-[9px] font-black uppercase border-none">Fixed per seat</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-7">
              <p className="text-3xl font-black tabular-nums">200 XAF</p>
              <p className="mt-2 text-[10px] text-muted-foreground font-bold">
                Added once per booked seat. This fixed bus fee is separate from the general Platform Fee, which does not apply to bus tickets.
              </p>
            </CardContent>
          </Card>

          <Card className="border-none shadow-sm bg-card rounded-[2rem] overflow-hidden">
            <CardHeader className="bg-secondary/30 border-b border-border/10 pb-5 px-7 pt-6">
              <CardTitle className="text-sm font-black uppercase tracking-widest flex items-center gap-3">
                <Bus size={16} className="text-primary" /> Fare Allocation
              </CardTitle>
            </CardHeader>
            <CardContent className="p-7 space-y-2">
              <div className="flex items-center justify-between"><span className="text-sm text-muted-foreground">Agency receives</span><strong>100% of base fare</strong></div>
              <div className="flex items-center justify-between"><span className="text-sm text-muted-foreground">Sub-agent fare split</span><strong>0%</strong></div>
              <p className="pt-2 text-[10px] text-muted-foreground font-bold">
                The previous 95/5 distribution is retired. Any future agency commission remains separately configurable in the Commission Engine and is inactive by default.
              </p>
            </CardContent>
          </Card>

          {/* Peak pricing */}
          <Card className="border-none shadow-sm bg-card rounded-[2rem] overflow-hidden">
            <CardHeader className="bg-secondary/30 border-b border-border/10 pb-5 px-7 pt-6">
              <CardTitle className="text-sm font-black uppercase tracking-widest flex items-center gap-3">
                <Zap size={16} className="text-primary" /> Peak Pricing
              </CardTitle>
            </CardHeader>
            <CardContent className="p-7 space-y-5">
              <div className="flex items-center justify-between p-4 rounded-2xl bg-secondary/30">
                <div>
                  <p className="text-sm font-black">Enable peak surcharge</p>
                  <p className="text-[10px] text-muted-foreground font-bold mt-0.5">
                    Multiplies the base fare during high-demand periods (e.g. holidays).
                  </p>
                </div>
                <Controller
                  control={control} name="peakPricingEnabled"
                  render={({ field }) => (
                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                  )}
                />
              </div>
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                  Peak Multiplier (×)
                </Label>
                <Input
                  type="number" step="0.05" min="1"
                  disabled={!watched.peakPricingEnabled}
                  {...register('peakMultiplier', { valueAsNumber: true })}
                  className="h-12 bg-secondary/50 border-none rounded-xl font-bold disabled:opacity-50"
                />
              </div>
            </CardContent>
          </Card>

          {/* Route overrides */}
          <Card className="border-none shadow-sm bg-card rounded-[2rem] overflow-hidden">
            <CardHeader className="bg-secondary/30 border-b border-border/10 pb-5 px-7 pt-6 flex-row justify-between items-center space-y-0">
              <CardTitle className="text-sm font-black uppercase tracking-widest flex items-center gap-3">
                <RouteIcon size={16} className="text-primary" /> Route Overrides
                <Badge className="ml-2 bg-secondary text-foreground text-[9px] font-black uppercase border-none">
                  {fields.length} rules
                </Badge>
              </CardTitle>
              <Button
                type="button" size="sm"
                onClick={() => append({ fromCity: '', toCity: '', basePrice: undefined } as any)}
                className="h-9 rounded-xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-[10px] gap-2"
              >
                <Plus size={12} /> Add
              </Button>
            </CardHeader>
            <CardContent className="p-7 space-y-4">
              {fields.length === 0 && (
                <p className="text-xs text-muted-foreground font-bold text-center py-6">
                  No overrides — every route uses the global pricing above.
                </p>
              )}
              {fields.map((field, idx) => (
                <div key={field.id} className="p-4 rounded-2xl bg-secondary/40 border border-border/40 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Route #{idx + 1}</p>
                    <Button type="button" size="sm" variant="ghost" onClick={() => remove(idx)} className="h-7 w-7 p-0 text-red-500 hover:bg-red-500/10 rounded-lg">
                      <Trash2 size={12} />
                    </Button>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <Input placeholder="From (city)" {...register(`routeOverrides.${idx}.fromCity` as const)} className="h-10 bg-background border-border/50 rounded-xl font-bold text-sm" />
                    <Input placeholder="To (city)" {...register(`routeOverrides.${idx}.toCity` as const)} className="h-10 bg-background border-border/50 rounded-xl font-bold text-sm" />
                  </div>
                  <div className="grid grid-cols-1 gap-3">
                    <Input type="number" placeholder="Base fare (XAF / seat)" {...register(`routeOverrides.${idx}.basePrice` as const, { valueAsNumber: true })} className="h-10 bg-background border-border/50 rounded-xl font-bold text-xs" />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* ───────────────────────────────────── RIGHT — Live Preview ───────────────────────────────────── */}
        <div className="space-y-6">
          <Card className="border-none shadow-sm bg-card rounded-[2rem] overflow-hidden sticky top-6">
            <CardHeader className="bg-gradient-to-br from-primary/10 to-transparent border-b border-border/10 pb-5 px-6 pt-6">
              <CardTitle className="text-sm font-black uppercase tracking-widest flex items-center gap-3">
                <Calculator size={16} className="text-primary" /> Live Breakdown
              </CardTitle>
              <p className="text-[10px] text-muted-foreground font-bold mt-1">Per single seat at the default base fare</p>
            </CardHeader>
            <CardContent className="p-6 space-y-6">
              <BreakdownPanel title="Customer Booking" subtitle="Same allocation for every booking" data={previewCustomer} />
              <div className="rounded-xl bg-secondary/40 p-3 text-xs text-muted-foreground">
                100% of the base fare goes to the agency. The 200 XAF fee per seat goes to EataLyft.
              </div>
            </CardContent>
          </Card>

          <div className="p-5 rounded-2xl bg-emerald-500/5 border border-emerald-500/20 space-y-2">
            <div className="flex items-center gap-2 text-emerald-600">
              <CheckCircle2 size={14} />
              <p className="text-xs font-black uppercase tracking-widest">Effective Immediately</p>
            </div>
            <p className="text-[10px] text-muted-foreground font-bold leading-relaxed">
              Saving applies these rates to every new booking via <code className="bg-secondary px-1 py-0.5 rounded text-[9px]">/api/bus/book-trip</code>. Existing tickets keep their snapshot.
            </p>
          </div>
        </div>
      </div>

      {/* Sticky save dock */}
      {isDirty && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-background/95 backdrop-blur-2xl border border-border rounded-full shadow-2xl shadow-primary/10 px-3 py-2 flex items-center gap-3 animate-in slide-in-from-bottom-4">
          <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground pl-3">Unsaved changes</span>
          <Button type="submit" disabled={saving} className="h-9 rounded-full bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-[10px] px-5 gap-2">
            {saving ? <Zap size={12} className="animate-pulse" /> : <Save size={12} />} Save
          </Button>
        </div>
      )}
    </form>
  );
}

/* ------------------------------------------------------------------------- */
/*  Breakdown panel                                                          */
/* ------------------------------------------------------------------------- */

function BreakdownPanel({
  title, subtitle, data,
}: {
  title: string;
  subtitle: string;
  data: ReturnType<typeof calculateBusBreakdown>;
  highlight?: boolean;
}) {
  const rows: Array<{ label: string; value: number; tone: 'fare' | 'fee' | 'platform' | 'agency' | 'subagent' }> = [
    { label: 'Base fare', value: data.perSeat.basePrice, tone: 'fare' },
    { label: 'Platform fee', value: data.perSeat.fee, tone: 'fee' },
  ];
  return (
    <div>
      <div className="mb-3">
        <p className="text-xs font-black uppercase tracking-widest text-foreground">{title}</p>
        <p className="text-[10px] text-muted-foreground font-bold">{subtitle}</p>
      </div>
      <div className="space-y-1.5">
        {rows.map(r => (
          <div key={r.label} className="flex justify-between items-baseline">
            <span className="text-[11px] text-muted-foreground font-bold uppercase tracking-wide">{r.label}</span>
            <span className="text-sm font-black tabular-nums">{formatXAF(r.value)}</span>
          </div>
        ))}
        <div className="flex justify-between items-baseline pt-2 mt-2 border-t border-border/40">
          <span className="text-[11px] font-black uppercase tracking-widest">Customer pays</span>
          <span className="text-base font-black text-primary tabular-nums">{formatXAF(data.perSeat.totalCharge)}</span>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <DistTile label="Platform" value={data.perSeat.platformEarning} color="bg-primary/10 text-primary" />
        <DistTile label="Agency" value={data.perSeat.agencyEarning} color="bg-blue-500/10 text-blue-600" />
      </div>
    </div>
  );
}

function DistTile({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className={cn('rounded-xl p-3 text-center', color)}>
      <p className="text-[8px] font-black uppercase tracking-widest opacity-80">{label}</p>
      <p className="text-sm font-black mt-1 tabular-nums">{value.toLocaleString()}</p>
    </div>
  );
}
