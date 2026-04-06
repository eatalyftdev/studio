'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { useUser, useFirestore, useDoc, useMemoFirebase, useCollection } from '@/firebase';
import { doc, serverTimestamp, collection, query, Timestamp } from 'firebase/firestore';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import LoadingSpinner from '@/components/loading-spinner';
import { 
    AlertTriangle, 
    Power, 
    Settings, 
    Globe, 
    Sparkles, 
    Database, 
    Percent, 
    ShieldCheck, 
    DollarSign, 
    Rocket, 
    Clock, 
    FileText,
    Camera,
    Loader2,
    LayoutGrid,
    Smartphone,
    Link as LinkIcon,
    SmartphoneNfc,
    SmartphoneCharging,
    CircleDollarSign,
    RefreshCw,
    Zap,
    CheckCircle2,
    Activity
} from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
import { useS3Upload } from '@/hooks/use-s3-upload';
import Image from 'next/image';
import { apiClient } from '@/lib/api-client';

type MaintenanceConfig = {
    enabled: boolean;
    message: string;
}

type LaunchConfig = {
    enabled: boolean;
    targetDate: any;
    title: string;
    subtitle: string;
}

type AppShowcaseConfig = {
    title: string;
    description: string;
    leftScreenUrl: string;
    centerScreenUrl: string;
    rightScreenUrl: string;
    footerText: string;
    iosUrl?: string;
    androidUrl?: string;
}

type HeroConfig = {
    title: string;
    description: string;
    screen1Url: string;
    screen2Url: string;
    screen3Url: string;
    screen4Url: string;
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
  const { user } = useUser();
  const firestore = useFirestore();
  const { uploadFile, isUploading } = useS3Upload();

  const maintenanceRef = useMemoFirebase(() => firestore ? doc(firestore, 'system/settings/maintenance', 'main') : null, [firestore]);
  const launchRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'system/settings/launch', 'countdown');
  }, [firestore]);
  const showcaseRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'system/settings/app_showcase', 'config');
  }, [firestore]);
  const heroRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'system/settings/hero', 'config');
  }, [firestore]);
  const frontendRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'system/settings/frontend', 'config');
  }, [firestore]);
  const taxRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'system/settings/tax', 'config');
  }, [firestore]);
  const financeRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'system/settings/finance', 'config');
  }, [firestore]);
  const featuresQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'system/settings/features')) : null, [firestore]);

  const { data: maintenance, isLoading: isMainLoading } = useDoc<MaintenanceConfig>(maintenanceRef);
  const { data: launch, isLoading: isLaunchLoading } = useDoc<LaunchConfig>(launchRef);
  const { data: showcase, isLoading: isShowcaseLoading } = useDoc<AppShowcaseConfig>(showcaseRef);
  const { data: hero, isLoading: isHeroLoading } = useDoc<HeroConfig>(heroRef);
  const { data: frontend, isLoading: isFrontLoading } = useDoc<FrontendConfig>(frontendRef);
  const { data: tax, isLoading: isTaxLoading } = useDoc<TaxConfig>(taxRef);
  const { data: finance, isLoading: isFinanceLoading } = useDoc<FinanceConfig>(financeRef);
  const { data: features, isLoading: isFeatLoading } = useCollection<FeatureFlag>(featuresQuery);

  const [localAppName, setLocalAppName] = useState('');
  const [localTaxRate, setLocalTaxRate] = useState<number>(5);
  const [localPayoutFee, setLocalPayoutFee] = useState<number>(2.5);
  const [localLaunchDate, setLocalLaunchDate] = useState('');
  const [localLaunchTitle, setLocalLaunchTitle] = useState('');
  const [localLaunchSubtitle, setLocalLaunchSubtitle] = useState('');

  // Local State Manifests
  const [localShowcase, setLocalShowcase] = useState<Partial<AppShowcaseConfig>>({});
  const [localHero, setLocalHero] = useState<Partial<HeroConfig>>({});

  // Flush & Sync State
  const [isFlushing, setIsFlushing] = useState(false);
  const [flushNote, setFlushNote] = useState('');
  const [lastFlushResult, setLastFlushResult] = useState<{ version: number; pathsFlushed: number; tagsFlushed: number; durationMs: number; } | null>(null);

  useEffect(() => {
      if (launch?.targetDate) {
          const d = launch.targetDate.toDate ? launch.targetDate.toDate() : new Date(launch.targetDate.seconds * 1000);
          setLocalLaunchDate(formatDateForInput(d));
      }
      if (launch) {
          setLocalLaunchTitle(launch.title || '');
          setLocalLaunchSubtitle(launch.subtitle || '');
      }
      if (showcase) {
          setLocalShowcase(showcase);
      }
      if (hero) {
          setLocalHero(hero);
      }
      if (finance) {
          setLocalPayoutFee(finance.payoutFeePercent || 2.5);
      }
      if (tax) {
          setLocalTaxRate(tax.rate || 5);
      }
  }, [launch, showcase, hero, finance, tax]);

  const formatDateForInput = (date: Date) => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      const hours = String(date.getHours()).padStart(2, '0');
      const minutes = String(date.getMinutes()).padStart(2, '0');
      return `${year}-${month}-${day}T${hours}:${minutes}`;
  };

  const handleMaintenanceToggle = (checked: boolean) => {
    if (!maintenanceRef) return;
    setDocumentNonBlocking(maintenanceRef, { enabled: checked, updatedAt: serverTimestamp() }, { merge: true });
    toast({ title: `Platform ${checked ? 'OFFLINE' : 'ONLINE'}`, description: "Maintenance mode state has been synchronized." });
  };

  const handleLaunchToggle = (checked: boolean) => {
      if (!launchRef) return;
      setDocumentNonBlocking(launchRef, { enabled: checked, updatedAt: serverTimestamp() }, { merge: true });
      toast({ title: `Launch Protocol ${checked ? 'ACTIVE' : 'PASSIVE'}`, description: "Countdown terminal visibility updated." });
  };

  const handleSaveLaunchConfig = () => {
      if (!launchRef || !localLaunchDate) return;
      const targetDate = Timestamp.fromDate(new Date(localLaunchDate));
      setDocumentNonBlocking(launchRef, { 
          targetDate, 
          title: localLaunchTitle,
          subtitle: localLaunchSubtitle,
          updatedAt: serverTimestamp() 
      }, { merge: true });
      toast({ title: "Launch Manifest Synced", description: "All protocol parameters have been recalibrated." });
  };

  const handleSaveShowcaseConfig = () => {
      if (!showcaseRef) return;
      setDocumentNonBlocking(showcaseRef, {
          ...localShowcase,
          updatedAt: serverTimestamp()
      }, { merge: true });
      toast({ title: "Showcase Manifest Synced", description: "Visual nodes and content deployed to homepage." });
  };

  const handleSaveHeroConfig = () => {
      if (!heroRef) return;
      setDocumentNonBlocking(heroRef, {
          ...localHero,
          updatedAt: serverTimestamp()
      }, { merge: true });
      toast({ title: "Hero Manifest Synced", description: "Visual nodes and content deployed to mission deck." });
  };

  const handleMediaSync = async (field: string, target: 'showcase' | 'hero', e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const result = await uploadFile(file, 'system');
      if (result) {
          if (target === 'showcase') {
              setLocalShowcase(prev => ({ ...prev, [field]: result.publicUrl }));
          } else {
              setLocalHero(prev => ({ ...prev, [field]: result.publicUrl }));
          }
          toast({ title: "Visual Node Synced" });
      }
  };

  const handleSaveTaxRate = () => {
    if (!taxRef) return;
    setDocumentNonBlocking(taxRef, { rate: Number(localTaxRate), updatedAt: serverTimestamp() }, { merge: true });
    toast({ title: "Tax Rate Adjusted", description: `Global platform charge set to ${localTaxRate}%.` });
  };

  const handleSavePayoutFee = () => {
      if (!financeRef) return;
      setDocumentNonBlocking(financeRef, { payoutFeePercent: Number(localPayoutFee), updatedAt: serverTimestamp() }, { merge: true });
      toast({ title: "Payout Strategy Updated", description: "Universal settlement surcharge synchronized." });
  };

  const handleFeatureToggle = (flagId: string, enabled: boolean) => {
    if (!firestore) return;
    const flagRef = doc(firestore, 'system/settings/features', flagId);
    setDocumentNonBlocking(flagRef, { enabled, updatedAt: serverTimestamp() }, { merge: true });
    toast({ title: "Protocol Adjusted", description: `Feature node ${flagId} has been updated.` });
  };

  const handleFlushAll = async () => {
    setIsFlushing(true);
    setLastFlushResult(null);
    try {
      const token = user ? await user.getIdToken() : '';
      const res = await apiClient('/api/admin/flush', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ triggeredBy: 'admin', note: flushNote || 'Manual full flush from system settings', scope: ['all'] }),
      });
      const data = await res.json();
      if (data.success) {
        setLastFlushResult({ version: data.version, pathsFlushed: data.pathsFlushed, tagsFlushed: data.tagsFlushed, durationMs: data.durationMs });
        setFlushNote('');
        toast({ title: '✅ System Flushed & Synced', description: `All ${data.pathsFlushed} routes revalidated. Version bumped to v${data.version} and broadcasted to all clients.` });
      } else {
        throw new Error(data.message);
      }
    } catch (err: any) {
      toast({ title: 'Flush Failed', description: err.message || 'Could not complete system flush.', variant: 'destructive' });
    } finally {
      setIsFlushing(false);
    }
  };

  if (isMainLoading || isFrontLoading || isFeatLoading || isTaxLoading || isFinanceLoading || isLaunchLoading || isShowcaseLoading || isHeroLoading) return <LoadingSpinner />;

  return (
    <div className="flex-1 flex flex-col space-y-6 p-4 pt-6 md:p-8 animate-in fade-in duration-700">
      <div className="flex items-center justify-between">
        <div>
            <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground">Core Infrastructure</h2>
            <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1">Manage ecosystem availability and feature sets</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-6">
            {/* Hero Manifest Registry */}
            <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2rem]">
                <CardHeader className="bg-[#1c2434] text-white border-b border-border/10 pb-6">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-white/10 flex items-center justify-center text-primary shadow-sm border border-white/5">
                            <Sparkles size={20} className="animate-pulse" />
                        </div>
                        <div>
                            <CardTitle className="text-lg font-black uppercase tracking-tight">Hero Manifest</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1 text-white/40">Primary Mission Deck Design (4-Phone Grid)</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-8 space-y-10">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        {['screen1Url', 'screen2Url', 'screen3Url', 'screen4Url'].map((field, idx) => (
                            <div key={`hero-${field}`} className="space-y-4">
                                <Label className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground ml-1">Screen {idx + 1}</Label>
                                <div className="relative group aspect-[9/19] rounded-xl bg-secondary/50 border-2 border-dashed border-border flex flex-col items-center justify-center overflow-hidden hover:border-primary/30 transition-all">
                                    {localHero[field as keyof HeroConfig] ? (
                                        <Image src={localHero[field as keyof HeroConfig] as string} alt="" fill className="object-cover object-top" unoptimized />
                                    ) : (
                                        <div className="flex flex-col items-center gap-2 opacity-20">
                                            <LayoutGrid size={24} />
                                            <span className="text-[8px] font-black uppercase">No Node</span>
                                        </div>
                                    )}
                                    <input type="file" id={`hero-media-${field}`} className="sr-only" onChange={(e) => handleMediaSync(field as any, 'hero', e)} accept="image/*" disabled={isUploading} />
                                    <Label htmlFor={`hero-media-${field}`} className="absolute inset-0 z-20 cursor-pointer"></Label>
                                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                        {isUploading ? <Loader2 className="animate-spin text-white" /> : <Camera size={20} className="text-white" />}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>

                    <div className="space-y-6">
                        <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Hero Title</Label>
                            <Input 
                                className="h-14 bg-secondary/50 border-none rounded-2xl font-black uppercase tracking-tighter px-6 shadow-inner" 
                                value={localHero.title || ''}
                                onChange={(e) => setLocalHero(prev => ({ ...prev, title: e.target.value }))}
                            />
                        </div>
                        <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Hero Description</Label>
                            <Textarea 
                                className="bg-secondary/50 border-none rounded-2xl font-medium p-6 shadow-inner resize-none" 
                                value={localHero.description || ''}
                                onChange={(e) => setLocalHero(prev => ({ ...prev, description: e.target.value }))}
                                rows={3}
                            />
                        </div>
                        <Button className="w-full h-14 rounded-2xl font-black uppercase tracking-widest text-[10px] gap-2 shadow-xl shadow-primary/20" onClick={handleSaveHeroConfig}>
                            <ShieldCheck size={16} />
                            Commit Hero Manifest
                        </Button>
                    </div>
                </CardContent>
            </Card>

            {/* Feature Access Grid */}
            <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2rem]">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                            <Settings size={20} />
                        </div>
                        <div>
                            <CardTitle className="text-lg font-black uppercase tracking-tight">Feature Protocols</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1 opacity-60">Global logic switches</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-8 space-y-6">
                    {features?.filter(f => f.id !== '_init').map((feature) => (
                        <div key={feature.id} className="flex items-center justify-between p-4 rounded-2xl bg-secondary/30 border border-border/50 transition-all hover:bg-secondary/50">
                            <div className="space-y-1">
                                <p className="text-sm font-black uppercase tracking-tighter text-foreground">{feature.id.replace(/_/g, ' ')}</p>
                                <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest leading-relaxed">{feature.description}</p>
                            </div>
                            <Switch checked={feature.enabled} onCheckedChange={(checked) => handleFeatureToggle(feature.id, checked)} />
                        </div>
                    ))}
                </CardContent>
            </Card>
        </div>

        <div className="space-y-6">
            {/* Financial Protocols */}
            <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2.5rem]">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-primary/5 flex items-center justify-center text-primary shadow-sm border border-primary/10">
                            <CircleDollarSign size={20} />
                        </div>
                        <div>
                            <CardTitle className="text-lg font-black uppercase tracking-tight">Financial Protocols</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Global settlement and payout surcharges</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-8 space-y-8">
                    <div className="space-y-4">
                        <Label className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Universal Payout Fee (%)</Label>
                        <div className="flex gap-3">
                            <Input 
                                type="number" 
                                className="h-14 bg-secondary/50 border-none rounded-2xl font-black text-2xl px-6 shadow-inner focus:ring-1 focus:ring-primary/20" 
                                value={localPayoutFee}
                                onChange={(e) => setLocalPayoutFee(Number(e.target.value))}
                            />
                            <Button className="h-14 px-8 rounded-2xl font-black uppercase tracking-widest text-[10px] shadow-lg shadow-primary/20 transition-all active:scale-95" onClick={handleSavePayoutFee}>
                                Sync Fee
                            </Button>
                        </div>
                        <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest ml-1 opacity-60">
                            This percentage is deducted from every external settlement (Bank/MoMo).
                        </p>
                    </div>
                </CardContent>
            </Card>

            {/* Tax Protocols */}
            <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2.5rem]">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-primary/5 flex items-center justify-center text-primary shadow-sm border border-primary/10">
                            <Percent size={20} />
                        </div>
                        <div>
                            <CardTitle className="text-lg font-black uppercase tracking-tight">Tax Protocols</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Global platform tax rate</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-8 space-y-8">
                    <div className="space-y-4">
                        <Label className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Global Tax Rate (%)</Label>
                        <div className="flex gap-3">
                            <Input 
                                type="number" 
                                className="h-14 bg-secondary/50 border-none rounded-2xl font-black text-2xl px-6 shadow-inner focus:ring-1 focus:ring-primary/20" 
                                value={localTaxRate}
                                onChange={(e) => setLocalTaxRate(Number(e.target.value))}
                            />
                            <Button className="h-14 px-8 rounded-2xl font-black uppercase tracking-widest text-[10px] shadow-lg shadow-primary/20 transition-all active:scale-95" onClick={handleSaveTaxRate}>
                                Sync Tax
                            </Button>
                        </div>
                        <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest ml-1 opacity-60">
                            Applied to every mission subtotal during checkout.
                        </p>
                    </div>
                </CardContent>
            </Card>

            {/* App Showcase Management */}
            <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2rem]">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                            <Smartphone size={20} />
                        </div>
                        <div>
                            <CardTitle className="text-lg font-black uppercase tracking-tight">App Showcase Manifest</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1 opacity-60">Landing Page 3-Phone Section</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-8 space-y-10">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        {['leftScreenUrl', 'centerScreenUrl', 'rightScreenUrl'].map((field) => (
                            <div key={`showcase-${field}`} className="space-y-4">
                                <Label className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground ml-1">{field.replace('ScreenUrl', ' Node')}</Label>
                                <div className="relative group aspect-[9/19] rounded-2xl bg-secondary/50 border-2 border-dashed border-border flex flex-col items-center justify-center overflow-hidden hover:border-primary/30 transition-all">
                                    {localShowcase[field as keyof AppShowcaseConfig] ? (
                                        <Image src={localShowcase[field as keyof AppShowcaseConfig] as string} alt="" fill className="object-cover object-top" unoptimized />
                                    ) : (
                                        <div className="flex flex-col items-center gap-2 opacity-20">
                                            <LayoutGrid size={32} />
                                            <span className="text-[8px] font-black uppercase">No Node</span>
                                        </div>
                                    )}
                                    <input type="file" id={`showcase-media-${field}`} className="sr-only" onChange={(e) => handleMediaSync(field as any, 'showcase', e)} accept="image/*" disabled={isUploading} />
                                    <Label htmlFor={`showcase-media-${field}`} className="absolute inset-0 z-20 cursor-pointer"></Label>
                                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                        {isUploading ? <Loader2 className="animate-spin text-white" /> : <Camera size={24} className="text-white" />}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>

                    <div className="space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">App Store URL (iOS)</Label>
                                <div className="relative group">
                                    <LinkIcon className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-primary opacity-40" />
                                    <Input 
                                        className="h-12 pl-11 bg-secondary/50 border-none rounded-xl font-mono text-xs shadow-inner" 
                                        placeholder="https://apps.apple.com/..." 
                                        value={localShowcase.iosUrl || ''}
                                        onChange={(e) => setLocalShowcase(prev => ({ ...prev, iosUrl: e.target.value }))}
                                    />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Play Store URL (Android)</Label>
                                <div className="relative group">
                                    <SmartphoneNfc className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-primary opacity-40" />
                                    <Input 
                                        className="h-12 pl-11 bg-secondary/50 border-none rounded-xl font-mono text-xs shadow-inner" 
                                        placeholder="https://play.google.com/..." 
                                        value={localShowcase.androidUrl || ''}
                                        onChange={(e) => setLocalShowcase(prev => ({ ...prev, androidUrl: e.target.value }))}
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Showcase Narrative</Label>
                            <Textarea 
                                className="bg-secondary/50 border-none rounded-2xl font-medium p-6 shadow-inner resize-none" 
                                value={localShowcase.description || ''}
                                onChange={(e) => setLocalShowcase(prev => ({ ...prev, description: e.target.value }))}
                                rows={3}
                            />
                        </div>
                        <Button className="w-full h-14 rounded-2xl font-black uppercase tracking-widest text-[10px] gap-2 shadow-xl shadow-primary/20" onClick={handleSaveShowcaseConfig}>
                            <ShieldCheck size={16} />
                            Deploy Showcase Manifest
                        </Button>
                    </div>
                </CardContent>
            </Card>

            {/* Launch Protocol */}
            <Card className="border-primary/20 bg-primary/5 overflow-hidden rounded-[2rem]">
                <CardHeader className="bg-primary/10 border-b border-border/10 pb-6">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-primary/20 flex items-center justify-center text-primary shadow-sm">
                            <Rocket size={20} />
                        </div>
                        <div>
                            <CardTitle className="text-lg font-black uppercase tracking-tight">Launch Protocol</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1 text-primary/60">Cinematic Countdown Terminal</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-8 space-y-8">
                    <div className="flex items-center justify-between p-4 rounded-2xl bg-secondary/30 border border-border/50">
                        <div className="space-y-1">
                            <p className="text-sm font-black uppercase tracking-tighter text-foreground">Broadcast Countdown</p>
                            <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">Toggle launch terminal visibility</p>
                        </div>
                        <Switch checked={launch?.enabled} onCheckedChange={handleLaunchToggle} />
                    </div>

                    <div className="space-y-6">
                        <div className="space-y-3">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Launch Headline</Label>
                            <Input 
                                className="h-14 bg-secondary/50 border-none rounded-2xl font-bold px-6 shadow-inner" 
                                placeholder="e.g. Something Big is Coming" 
                                value={localLaunchTitle}
                                onChange={(e) => setLocalLaunchTitle(e.target.value)}
                            />
                        </div>

                        <div className="space-y-3">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Launch Subtitle</Label>
                            <Textarea 
                                className="bg-secondary/50 border-none rounded-2xl font-medium p-6 shadow-inner resize-none" 
                                placeholder="Detailed anticipation message..." 
                                value={localLaunchSubtitle}
                                onChange={(e) => setLocalLaunchSubtitle(e.target.value)}
                                rows={3}
                            />
                        </div>

                        <div className="space-y-3">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Target Sync Date</Label>
                            <div className="relative group">
                                <Clock className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-primary opacity-40 group-focus-within:text-primary transition-opacity" />
                                <Input 
                                    type="datetime-local"
                                    className="h-14 bg-secondary/50 border-none rounded-2xl font-black text-xs uppercase pl-12 shadow-inner" 
                                    value={localLaunchDate} 
                                    onChange={(e) => setLocalLaunchDate(e.target.value)}
                                />
                            </div>
                        </div>

                        <Button 
                            className="w-full h-14 rounded-2xl font-black uppercase tracking-widest text-[10px] gap-2 shadow-xl shadow-primary/20" 
                            onClick={handleSaveLaunchConfig}
                        >
                            <ShieldCheck size={16} />
                            Synchronize Launch Manifest
                        </Button>
                    </div>
                </CardContent>
            </Card>

            {/* ── Flush & Sync All Changes ─────────────────────────────── */}
            <Card className="border-2 border-primary/20 bg-gradient-to-br from-primary/5 to-transparent rounded-[2.5rem] shadow-xl overflow-hidden">
                <CardHeader className="pb-4 border-b border-primary/10 bg-primary/5">
                    <div className="flex items-center gap-4">
                        <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center">
                            <Zap className="size-6 text-primary" />
                        </div>
                        <div>
                            <CardTitle className="text-lg font-black uppercase tracking-tighter">Flush & Sync All Changes</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-0.5">
                                Revalidate all routes · bump app version · broadcast to all clients
                            </CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-8 space-y-8">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {[
                            { icon: RefreshCw, label: 'Routes Revalidated', desc: 'All public + admin pages purged from ISR cache', color: 'text-blue-500 bg-blue-500/10' },
                            { icon: Activity, label: 'Version Broadcast', desc: 'App version incremented and pushed via WebSocket to every connected client', color: 'text-primary bg-primary/10' },
                            { icon: Database, label: 'Audit Logged', desc: 'Every flush is recorded in Firestore admin_logs for accountability', color: 'text-green-500 bg-green-500/10' },
                        ].map(({ icon: Icon, label, desc, color }) => (
                            <div key={label} className="flex flex-col gap-3 p-5 rounded-2xl bg-secondary/40 border border-border/50">
                                <div className={`size-10 rounded-xl flex items-center justify-center ${color}`}>
                                    <Icon size={18} />
                                </div>
                                <p className="text-[10px] font-black uppercase tracking-widest text-foreground">{label}</p>
                                <p className="text-[10px] text-muted-foreground font-medium leading-relaxed">{desc}</p>
                            </div>
                        ))}
                    </div>

                    <div className="space-y-3">
                        <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Flush Note (optional)</Label>
                        <input
                            type="text"
                            className="w-full h-14 bg-secondary/50 border border-border/50 rounded-2xl font-medium px-6 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 transition-all placeholder:text-muted-foreground/40"
                            placeholder="e.g. After SEO update, promo launch, content change..."
                            value={flushNote}
                            onChange={(e) => setFlushNote(e.target.value)}
                        />
                    </div>

                    {lastFlushResult && (
                        <div className="flex flex-wrap items-center gap-3 p-5 rounded-2xl bg-green-500/10 border border-green-500/20">
                            <CheckCircle2 className="size-5 text-green-500 shrink-0" />
                            <span className="text-[11px] font-black uppercase tracking-widest text-green-600">Last flush successful</span>
                            <div className="flex flex-wrap gap-4 ml-auto text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                                <span>v{lastFlushResult.version}</span>
                                <span>{lastFlushResult.pathsFlushed} routes</span>
                                <span>{lastFlushResult.tagsFlushed} tags</span>
                                <span>{lastFlushResult.durationMs}ms</span>
                            </div>
                        </div>
                    )}

                    <Button
                        onClick={handleFlushAll}
                        disabled={isFlushing}
                        className="w-full h-16 rounded-2xl font-black uppercase tracking-widest text-[11px] gap-3 shadow-2xl shadow-primary/25 bg-primary hover:bg-primary/90 transition-all"
                    >
                        {isFlushing ? (
                            <><Loader2 size={18} className="animate-spin" /> Flushing System...</>
                        ) : (
                            <><Zap size={18} /> Flush & Sync All Changes</>
                        )}
                    </Button>
                    <p className="text-center text-[9px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">
                        Safe to run at any time — no data is deleted. Only page caches are purged.
                    </p>
                </CardContent>
            </Card>
        </div>
      </div>
    </div>
  );
}
