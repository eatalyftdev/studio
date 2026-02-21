'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { useFirestore, useDoc, useMemoFirebase, useCollection } from '@/firebase';
import { doc, serverTimestamp, collection, query } from 'firebase/firestore';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import LoadingSpinner from '@/components/loading-spinner';
import { AlertTriangle, Power, Settings, Globe, Sparkles, Database, Percent, ShieldCheck, DollarSign } from 'lucide-react';

type MaintenanceConfig = {
    enabled: boolean;
    message: string;
}

type FrontendConfig = {
    appName: string;
    supportEmail: string;
}

type FeatureFlag = {
    id: string;
    enabled: boolean;
    description: string;
}

type TaxConfig = {
    enabled: boolean;
    rate: number;
}

type FinanceConfig = {
    payoutFeePercent: number;
}

export default function SystemSettingsPage() {
  const { toast } = useToast();
  const firestore = useFirestore();

  const maintenanceRef = useMemoFirebase(() => firestore ? doc(firestore, 'system/settings/maintenance', 'main') : null, [firestore]);
  const frontendRef = useMemoFirebase(() => firestore ? doc(firestore, 'system/settings/frontend', 'config') : null, [firestore]);
  const taxRef = useMemoFirebase(() => firestore ? doc(firestore, 'system/settings/tax', 'config') : null, [firestore]);
  const financeRef = useMemoFirebase(() => firestore ? doc(firestore, 'system/settings/finance', 'config') : null, [firestore]);
  const featuresQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'system/settings/features')) : null, [firestore]);

  const { data: maintenance, isLoading: isMainLoading } = useDoc<MaintenanceConfig>(maintenanceRef);
  const { data: frontend, isLoading: isFrontLoading } = useDoc<FrontendConfig>(frontendRef);
  const { data: tax, isLoading: isTaxLoading } = useDoc<TaxConfig>(taxRef);
  const { data: finance, isLoading: isFinanceLoading } = useDoc<FinanceConfig>(financeRef);
  const { data: features, isLoading: isFeatLoading } = useCollection<FeatureFlag>(featuresQuery);

  const [localAppName, setLocalAppName] = useState('');
  const [localTaxRate, setLocalTaxRate] = useState<number>(5);
  const [localPayoutFee, setLocalPayoutFee] = useState<number>(2.5);

  const handleMaintenanceToggle = (checked: boolean) => {
    if (!maintenanceRef) return;
    setDocumentNonBlocking(maintenanceRef, { enabled: checked, updatedAt: serverTimestamp() }, { merge: true });
    toast({ title: `Platform ${checked ? 'OFFLINE' : 'ONLINE'}`, description: "Maintenance mode state has been synchronized." });
  };

  const handleSaveFrontend = () => {
    if (!frontendRef || !localAppName) return;
    setDocumentNonBlocking(frontendRef, { appName: localAppName, updatedAt: serverTimestamp() }, { merge: true });
    toast({ title: "Frontend Updated", description: "Application branding has been synchronized." });
  };

  const handleTaxToggle = (enabled: boolean) => {
    if (!taxRef) return;
    setDocumentNonBlocking(taxRef, { enabled, updatedAt: serverTimestamp() }, { merge: true });
    toast({ title: "Taxation Synced", description: `Platform charges are now ${enabled ? 'ACTIVE' : 'INACTIVE'}.` });
  };

  const handleSaveTaxRate = () => {
    if (!taxRef) return;
    setDocumentNonBlocking(taxRef, { rate: Number(localTaxRate), updatedAt: serverTimestamp() }, { merge: true });
    toast({ title: "Tax Rate Adjusted", description: `Global platform charge set to ${localTaxRate}%.` });
  };

  const handleSavePayoutFee = () => {
    if (!financeRef) return;
    setDocumentNonBlocking(financeRef, { payoutFeePercent: Number(localPayoutFee), updatedAt: serverTimestamp() }, { merge: true });
    toast({ title: "Payout Fee Synchronized", description: `Settlement surcharge updated to ${localPayoutFee}%.` });
  };
  
  const handleFeatureToggle = (flagId: string, enabled: boolean) => {
    if (!firestore) return;
    const flagRef = doc(firestore, 'system/settings/features', flagId);
    setDocumentNonBlocking(flagRef, { enabled, updatedAt: serverTimestamp() }, { merge: true });
    toast({ title: "Protocol Adjusted", description: `Feature node ${flagId} has been updated.` });
  };

  if (isMainLoading || isFrontLoading || isFeatLoading || isTaxLoading || isFinanceLoading) return <LoadingSpinner />;

  return (
    <div className="flex-1 space-y-6 p-4 pt-6 md:p-8 animate-in fade-in duration-700">
      <div className="flex items-center justify-between">
        <div>
            <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground">Core Infrastructure</h2>
            <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1">Manage ecosystem availability and feature sets</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-6">
            <Card className="border-destructive/20 bg-destructive/5 overflow-hidden rounded-[2rem]">
                <CardHeader className="bg-destructive/10 border-b border-destructive/10 pb-6">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-destructive/20 flex items-center justify-center text-destructive shadow-sm">
                            <AlertTriangle size={20} />
                        </div>
                        <div>
                            <CardTitle className="text-lg font-black uppercase tracking-tight">Maintenance Protocol</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase text-destructive/60 tracking-widest mt-1">Global platform availability switch</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-8 flex items-center justify-between">
                    <div className="space-y-1">
                        <Label htmlFor="maintenance-mode" className="text-sm font-black uppercase tracking-tighter">
                            {maintenance?.enabled ? 'Platform is OFFLINE' : 'Platform is ONLINE'}
                        </Label>
                        <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-widest">Enabling this locks all non-admin access.</p>
                    </div>
                    <Switch id="maintenance-mode" checked={maintenance?.enabled} onCheckedChange={handleMaintenanceToggle} />
                </CardContent>
            </Card>

            <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2rem]">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                            <Percent size={20} />
                        </div>
                        <div>
                            <CardTitle className="text-lg font-black uppercase tracking-tight">Platform Taxation</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Global service charges and fees</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-8 space-y-8">
                    <div className="flex items-center justify-between p-4 rounded-2xl bg-secondary/30 border border-border/50">
                        <div className="space-y-1">
                            <p className="text-sm font-black uppercase tracking-tighter text-foreground">Tax Status</p>
                            <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">Toggle charges across all services</p>
                        </div>
                        <Switch checked={tax?.enabled} onCheckedChange={handleTaxToggle} />
                    </div>

                    <div className="space-y-3">
                        <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Percentage Rate (%)</Label>
                        <div className="flex items-center gap-3">
                            <Input 
                                type="number"
                                className="h-12 bg-secondary/50 border-none rounded-xl font-black text-xl" 
                                defaultValue={tax?.rate} 
                                onChange={(e) => setLocalTaxRate(Number(e.target.value))}
                            />
                            <Button variant="outline" className="h-12 px-6 rounded-xl font-black uppercase tracking-widest text-[10px]" onClick={handleSaveTaxRate}>Commit</Button>
                        </div>
                    </div>
                </CardContent>
            </Card>

            <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2rem]">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                            <DollarSign size={20} />
                        </div>
                        <div>
                            <CardTitle className="text-lg font-black uppercase tracking-tight">Financial Protocols</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Global settlement and payout surcharges</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-8 space-y-6">
                   <div className="space-y-3">
                     <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Universal Payout Fee (%)</Label>
                     <div className="flex items-center gap-3">
                        <Input 
                            type="number"
                            step="0.1"
                            className="h-12 bg-secondary/50 border-none rounded-xl font-black text-xl" 
                            defaultValue={finance?.payoutFeePercent || 2.5} 
                            onChange={(e) => setLocalPayoutFee(Number(e.target.value))}
                        />
                        <Button variant="outline" className="h-12 px-6 rounded-xl font-black uppercase tracking-widest text-[10px]" onClick={handleSavePayoutFee}>Sync Fee</Button>
                     </div>
                     <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest leading-relaxed px-1">
                        This percentage is deducted from every external settlement (Bank/MoMo).
                     </p>
                   </div>
                </CardContent>
            </Card>
            
            <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2rem]">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                            <Globe size={20} />
                        </div>
                        <div>
                            <CardTitle className="text-lg font-black uppercase tracking-tight">Frontend Identity</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Manage global branding nodes</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-8 space-y-6">
                   <div className="space-y-3">
                     <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Application Brand Name</Label>
                     <div className="flex items-center gap-3">
                        <Input 
                            className="h-12 bg-secondary/50 border-none rounded-xl font-bold" 
                            defaultValue={frontend?.appName} 
                            onChange={(e) => setLocalAppName(e.target.value)}
                        />
                        <Button variant="outline" className="h-12 px-6 rounded-xl font-black uppercase tracking-widest text-[10px]" onClick={handleSaveFrontend}>Sync</Button>
                     </div>
                   </div>
                </CardContent>
            </Card>
        </div>

        <div className="space-y-6">
            <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2rem]">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                            <Sparkles size={20} />
                        </div>
                        <div>
                            <CardTitle className="text-lg font-black uppercase tracking-tight">Feature Protocols</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Real-time ecosystem functionality toggles</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-8">
                    {features && features.filter(f => f.id !== '_init').length > 0 ? (
                        <div className="space-y-4">
                            {features?.filter(f => f.id !== '_init').map(flag => (
                                <div key={flag.id} className="flex items-center justify-between p-5 rounded-2xl bg-secondary/30 border border-border/50 transition-all hover:border-primary/20 group">
                                    <div className="space-y-1">
                                        <p className="text-sm font-black uppercase tracking-tighter group-hover:text-primary transition-colors">{flag.id.replace(/_/g, ' ')}</p>
                                        <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest leading-relaxed">{flag.description}</p>
                                    </div>
                                    <Switch
                                        checked={flag.enabled}
                                        onCheckedChange={(checked) => handleFeatureToggle(flag.id, checked)}
                                    />
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="py-12 text-center flex flex-col items-center gap-4 opacity-30 grayscale">
                            <Database size={48} />
                            <p className="text-[10px] font-black uppercase tracking-[0.3em]">No Feature Flags Defined</p>
                        </div>
                    )}
                </CardContent>
            </Card>

            <Card className="border-none shadow-sm bg-primary text-white overflow-hidden rounded-[2rem]">
                <CardContent className="p-8">
                    <div className="size-12 rounded-xl bg-white/20 flex items-center justify-center mb-6">
                        <Settings size={24} />
                    </div>
                    <h3 className="text-xl font-black uppercase tracking-tight">System Initializer</h3>
                    <p className="text-sm font-medium text-white/80 mt-2 leading-relaxed uppercase tracking-widest opacity-80">
                        Populate your database with high-fidelity manifest nodes for testing.
                    </p>
                    <Button asChild variant="secondary" className="w-full h-14 mt-8 rounded-2xl bg-white text-primary font-black uppercase tracking-widest text-[10px] shadow-xl">
                        <Link href="/admin/settings/system/seed">Access Initializer Node</Link>
                    </Button>
                </CardContent>
            </Card>
        </div>
      </div>
    </div>
  );
}
