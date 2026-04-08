'use client';

/**
 * @fileOverview EataLyft Horizon — Commission Engine Control Panel
 * Admins configure platform commission rates per service in real time.
 * Rates are persisted to Firestore → system/settings/commissions/rates
 * and read by the commission-engine at order-completion time.
 */

import React, { useEffect, useState } from 'react';
import { useForm, useFieldArray, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useFirestore, useMemoFirebase, useDoc } from '@/firebase';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { useAdmin } from '@/hooks/use-admin';
import { useToast } from '@/hooks/use-toast';
import {
  Card, CardContent, CardHeader, CardTitle, CardDescription,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import LoadingSpinner from '@/components/loading-spinner';
import {
  Car, Utensils, Package, Wrench, Baby, Bus, BedDouble,
  Percent, DollarSign, Save, RefreshCw, Info, TrendingUp,
  ShieldCheck, Zap,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  DEFAULT_COMMISSION_RATES,
  ServiceType,
  CommissionRate,
  calculateCommission,
  formatCommissionRate,
} from '@/lib/commission-engine';

// ─── Schema ─────────────────────────────────────────────────────────────────

const rateSchema = z.object({
  service:    z.string(),
  label:      z.string(),
  percentage: z.coerce.number().min(0).max(100),
  fixedFee:   z.coerce.number().min(0),
  active:     z.boolean(),
  description: z.string(),
});

const formSchema = z.object({
  rates: z.array(rateSchema),
});

type FormValues = z.infer<typeof formSchema>;

// ─── Service Icons ───────────────────────────────────────────────────────────

const SERVICE_ICONS: Record<ServiceType, { icon: React.ElementType; color: string; bg: string }> = {
  ride:     { icon: Car,      color: 'text-blue-600',    bg: 'bg-blue-500/10' },
  food:     { icon: Utensils, color: 'text-emerald-600', bg: 'bg-emerald-500/10' },
  parcel:   { icon: Package,  color: 'text-orange-600',  bg: 'bg-orange-500/10' },
  handyman: { icon: Wrench,   color: 'text-purple-600',  bg: 'bg-purple-500/10' },
  nanny:    { icon: Baby,     color: 'text-pink-600',    bg: 'bg-pink-500/10' },
  bus:      { icon: Bus,      color: 'text-amber-600',   bg: 'bg-amber-500/10' },
  hotel:    { icon: BedDouble,color: 'text-teal-600',    bg: 'bg-teal-500/10' },
};

// ─── Example Preview ─────────────────────────────────────────────────────────

const EXAMPLE_AMOUNT = 5000;

function CommissionPreview({ percentage, fixedFee, active }: { percentage: number; fixedFee: number; active: boolean }) {
  const result = calculateCommission('ride', EXAMPLE_AMOUNT, { percentage, fixedFee, active });
  return (
    <div className="mt-4 p-3 rounded-xl bg-secondary/50 border border-border/30">
      <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground mb-2">
        Preview — {EXAMPLE_AMOUNT.toLocaleString()} XAF order
      </p>
      <div className="flex gap-3">
        <div className="flex-1 text-center">
          <p className="text-xs font-black text-foreground">{result.commissionAmount.toLocaleString()} XAF</p>
          <p className="text-[9px] text-muted-foreground font-bold uppercase">Platform</p>
        </div>
        <div className="w-px bg-border/50" />
        <div className="flex-1 text-center">
          <p className="text-xs font-black text-emerald-600">{result.partnerPayout.toLocaleString()} XAF</p>
          <p className="text-[9px] text-muted-foreground font-bold uppercase">Partner</p>
        </div>
      </div>
    </div>
  );
}

// ─── Rate Card ───────────────────────────────────────────────────────────────

function RateCard({
  index,
  field,
  control,
  watch,
  isAdmin,
}: {
  index: number;
  field: any;
  control: any;
  watch: any;
  isAdmin: boolean;
}) {
  const service = field.service as ServiceType;
  const { icon: Icon, color, bg } = SERVICE_ICONS[service] || SERVICE_ICONS.ride;
  const percentage = watch(`rates.${index}.percentage`) as number;
  const fixedFee   = watch(`rates.${index}.fixedFee`) as number;
  const active     = watch(`rates.${index}.active`) as boolean;

  return (
    <Card className="border-none shadow-sm bg-card rounded-[2rem] overflow-hidden hover:shadow-md transition-shadow">
      <CardHeader className="pb-4 border-b border-border/10 bg-secondary/20">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className={cn('size-11 rounded-xl flex items-center justify-center', bg)}>
              <Icon className={cn('size-5', color)} />
            </div>
            <div>
              <CardTitle className="text-sm font-black uppercase tracking-tight">{field.label}</CardTitle>
              <CardDescription className="text-[10px] font-medium mt-0.5 leading-tight max-w-xs">
                {field.description}
              </CardDescription>
            </div>
          </div>

          <Controller
            control={control}
            name={`rates.${index}.active`}
            render={({ field: f }) => (
              <div className="flex items-center gap-2">
                <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">
                  {f.value ? 'Active' : 'Off'}
                </Label>
                <Switch
                  checked={f.value}
                  onCheckedChange={f.onChange}
                  disabled={!isAdmin}
                  className="data-[state=checked]:bg-primary"
                />
              </div>
            )}
          />
        </div>
      </CardHeader>

      <CardContent className="p-6">
        <div className={cn('transition-opacity', !active && 'opacity-40 pointer-events-none')}>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground flex items-center gap-1.5 mb-2">
                <Percent size={10} /> Commission %
              </Label>
              <Controller
                control={control}
                name={`rates.${index}.percentage`}
                render={({ field: f }) => (
                  <div className="relative">
                    <Input
                      {...f}
                      type="number"
                      min={0}
                      max={100}
                      step={0.5}
                      disabled={!isAdmin}
                      className="h-11 bg-secondary/50 font-mono text-sm pr-10"
                      placeholder="0"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-black text-muted-foreground">%</span>
                  </div>
                )}
              />
            </div>

            <div>
              <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground flex items-center gap-1.5 mb-2">
                <DollarSign size={10} /> Fixed Fee (XAF)
              </Label>
              <Controller
                control={control}
                name={`rates.${index}.fixedFee`}
                render={({ field: f }) => (
                  <Input
                    {...f}
                    type="number"
                    min={0}
                    step={50}
                    disabled={!isAdmin}
                    className="h-11 bg-secondary/50 font-mono text-sm"
                    placeholder="0"
                  />
                )}
              />
            </div>
          </div>

          <CommissionPreview percentage={Number(percentage)} fixedFee={Number(fixedFee)} active={active} />
        </div>

        {!active && (
          <div className="mt-4 flex items-center gap-2 p-3 rounded-xl bg-muted/50 border border-dashed border-border/50">
            <Info size={14} className="text-muted-foreground shrink-0" />
            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-tighter">
              Commission disabled — partners receive 100% of this service revenue
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ─── Page ────────────────────────────────────────────────────────────────────

const SERVICE_ORDER: ServiceType[] = ['ride', 'food', 'parcel', 'handyman', 'nanny', 'bus', 'hotel'];

export default function CommissionsPage() {
  const { isAdmin, hasPermission } = useAdmin();
  const { toast } = useToast();
  const firestore = useFirestore();
  const [isSaving, setIsSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);

  const settingsRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return doc(firestore, 'system/settings/commissions', 'rates');
  }, [firestore]);

  const { data: savedRates, isLoading } = useDoc<Record<string, CommissionRate>>(settingsRef);

  const buildDefaultRates = (): CommissionRate[] =>
    SERVICE_ORDER.map(s => ({
      ...DEFAULT_COMMISSION_RATES[s],
      ...(savedRates?.[s] || {}),
    }));

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { rates: buildDefaultRates() },
  });

  const { fields } = useFieldArray({ control: form.control, name: 'rates' });

  // Sync form when Firestore data arrives
  useEffect(() => {
    if (savedRates !== undefined) {
      form.reset({ rates: buildDefaultRates() });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedRates]);

  const canEdit = isAdmin || hasPermission('commissions');

  const onSubmit = async (values: FormValues) => {
    if (!settingsRef || !canEdit) return;
    setIsSaving(true);
    try {
      const ratesMap: Record<string, CommissionRate> = {};
      values.rates.forEach(r => {
        ratesMap[r.service] = r as CommissionRate;
      });

      await setDoc(settingsRef, {
        ...ratesMap,
        updatedAt: serverTimestamp(),
        updatedBy: 'admin',
      }, { merge: true });

      setLastSaved(new Date());
      toast({
        title: 'Commission Rates Saved',
        description: 'All service commission rates have been updated successfully.',
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Save Failed',
        description: (err as Error).message,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = () => {
    form.reset({ rates: SERVICE_ORDER.map(s => ({ ...DEFAULT_COMMISSION_RATES[s] })) });
    toast({ title: 'Rates Reset', description: 'Form reset to platform defaults. Click Save to apply.' });
  };

  if (isLoading) return <LoadingSpinner />;

  const totalRevenueSplit = form.watch('rates').reduce((acc, r) => {
    if (r.active) acc.active++;
    return acc;
  }, { active: 0 });

  return (
    <div className="flex-1 space-y-6 p-4 pt-6 md:p-8 animate-in fade-in duration-700">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-black tracking-tighter uppercase text-foreground">
            Commission Engine
          </h2>
          <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1">
            Configure platform revenue splits per service
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={handleReset}
            disabled={!canEdit || isSaving}
            className="h-10 px-4 font-black uppercase tracking-widest text-[10px]"
          >
            <RefreshCw size={14} className="mr-2" />
            Reset Defaults
          </Button>
          <Button
            onClick={form.handleSubmit(onSubmit)}
            disabled={!canEdit || isSaving}
            className="h-10 px-6 font-black uppercase tracking-widest text-[10px] shadow-lg shadow-primary/20"
          >
            {isSaving ? (
              <><Zap size={14} className="mr-2 animate-pulse" /> Syncing...</>
            ) : (
              <><Save size={14} className="mr-2" /> Save All Rates</>
            )}
          </Button>
        </div>
      </div>

      {/* Status Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-none shadow-sm bg-card rounded-2xl">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
              <TrendingUp size={18} />
            </div>
            <div>
              <p className="text-xl font-black text-foreground">{totalRevenueSplit.active}</p>
              <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Active Services</p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-none shadow-sm bg-card rounded-2xl">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="size-10 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-600">
              <ShieldCheck size={18} />
            </div>
            <div>
              <p className="text-xl font-black text-foreground">
                {lastSaved ? lastSaved.toLocaleTimeString() : 'Never'}
              </p>
              <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Last Saved</p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-none shadow-sm bg-primary text-white rounded-2xl">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="size-10 rounded-xl bg-white/20 flex items-center justify-center">
              <Percent size={18} />
            </div>
            <div>
              <p className="text-xl font-black">EataSync v2</p>
              <p className="text-[9px] font-black uppercase tracking-widest text-white/70">Commission Protocol</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Rate Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
        {fields.map((field, index) => (
          <RateCard
            key={field.id}
            index={index}
            field={{ ...field, ...form.watch(`rates.${index}`) }}
            control={form.control}
            watch={form.watch}
            isAdmin={canEdit}
          />
        ))}
      </div>

      {/* Info Footer */}
      <Card className="border-none shadow-sm bg-secondary/30 rounded-2xl">
        <CardContent className="p-6 flex items-start gap-4">
          <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
            <Info size={18} />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-black uppercase tracking-tight">How Commission Rates Apply</p>
            <p className="text-xs text-muted-foreground leading-relaxed font-medium">
              Rates are applied at order completion time. <strong>Ride & Parcel</strong>: commission is deducted from the total fare — the partner (pilot/agent) receives the remainder.
              <strong> Food</strong>: commission is only on the delivery fee — vendors always receive 100% of the food subtotal.
              <strong> Handyman & Nanny</strong>: commission is deducted from the service fee — the professional receives the remainder.
              A 3% payment protocol fee is separately applied at the time of mobile money collection.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
