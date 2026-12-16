'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import LoadingSpinner from '@/components/loading-spinner';
import { Textarea } from '@/components/ui/textarea';
import { useS3Upload } from '@/hooks/use-s3-upload';
import Image from 'next/image';
import { apiClient } from '@/lib/api-client';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import {
  AlertTriangle, Power, Settings, Globe, Sparkles, Database,
  Percent, ShieldCheck, DollarSign, Rocket, Clock, FileText,
  Camera, Loader2, LayoutGrid, Smartphone, Link as LinkIcon,
  SmartphoneNfc, CircleDollarSign, RefreshCw, Zap,
  CheckCircle2, Activity, AlertCircle, Wifi
} from 'lucide-react';

// ── Feature flag display metadata ─────────────────────────────────────────
const FEATURE_META: Record<string, string> = {
  feature_food_delivery:   'Food ordering vertical — restaurant browse, cart & checkout',
  feature_ride_hailing:    'Ride-hailing vertical — instant & scheduled trips',
  feature_parcel_delivery: 'Parcel delivery vertical — same-day & express',
  feature_bus_booking:     'Inter-city bus booking with seat selection',
  feature_hotel_booking:   'Hotel discovery & booking vertical',
  feature_handyman:        'FixHub handyman & home-services vertical',
  feature_nanny:           'LyftCare nanny & childcare vertical',
  feature_cleaner:         'Cleaning services vertical',
  feature_loyalty_program: 'Stars loyalty rewards accrual & redemption',
  feature_referral_program:'Referral bonus on successful sign-ups',
  feature_whatsapp_notify: 'WhatsApp order & status notifications via Meta Cloud API',
  feature_email_notify:    'Transactional email via Mailgun',
  feature_push_notify:     'FCM push notifications to mobile apps',
};

export default function SystemSettingsPage() {
  const { toast } = useToast();
  const { user }  = useUser();
  const { uploadFile, isUploading } = useS3Upload();

  const firestore = useFirestore();
  const settingsRef = useMemoFirebase(() => firestore ? doc(firestore, 'system_settings', 'config') : null, [firestore]);
  const { data: settingsDoc, isLoading: settingsDocLoading } = useDoc(settingsRef);
  const [settings, setSettings] = useState<Record<string, unknown>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setIsLoading(settingsDocLoading);
    if (settingsDoc) {
      const vals: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(settingsDoc)) {
        if (k !== 'createdAt' && k !== 'updatedAt' && k !== 'values') vals[k] = v;
      }
      if (settingsDoc.values && typeof settingsDoc.values === 'object') {
        Object.assign(vals, settingsDoc.values);
      }
      setSettings(vals);
      setError(null);
    } else if (!settingsDocLoading) {
      setError(null);
    }
  }, [settingsDoc, settingsDocLoading]);

  const getSetting = useCallback(<T = unknown>(key: string, defaultVal?: T): T =>
    key in settings ? (settings[key] as T) : (defaultVal as T),
  [settings]);

  const updateSetting = useCallback(async (key: string, value: unknown, description?: string) => {
    if (!firestore) throw new Error('Firestore not available');
    const payload: Record<string, unknown> = { [key]: value, updatedAt: serverTimestamp() };
    if (description) payload.description = description;
    await updateDoc(doc(firestore, 'system_settings', 'config'), payload);
    setSettings(prev => ({ ...prev, [key]: value }));
  }, [firestore]);

  const updateMany = useCallback(async (entries: Record<string, unknown>) => {
    if (!firestore) throw new Error('Firestore not available');
    const payload: Record<string, unknown> = { ...entries, updatedAt: serverTimestamp() };
    await updateDoc(doc(firestore, 'system_settings', 'config'), payload);
    setSettings(prev => ({ ...prev, ...entries }));
  }, [firestore]);

  // ── Local state mirrors ───────────────────────────────────────────────
  const [localHero,     setLocalHero]     = useState<Record<string, string>>({});
  const [localShowcase, setLocalShowcase] = useState<Record<string, string>>({});
  const [localLaunchDate,     setLocalLaunchDate]     = useState('');
  const [localLaunchTitle,    setLocalLaunchTitle]    = useState('');
  const [localLaunchSubtitle, setLocalLaunchSubtitle] = useState('');
  const [localTaxRate,    setLocalTaxRate]    = useState<number>(19.25);
  const [localPayoutFee,  setLocalPayoutFee]  = useState<number>(2.5);
  const [localAppName,    setLocalAppName]    = useState('');
  const [localSupportEmail, setLocalSupportEmail] = useState('');

  // Flush & Sync
  const [isFlushing,      setIsFlushing]      = useState(false);
  const [flushNote,       setFlushNote]       = useState('');
  const [lastFlushResult, setLastFlushResult] = useState<{
    version: number; pathsFlushed: number; tagsFlushed: number; durationMs: number;
  } | null>(null);

  // ── Sync local state when settings load from Supabase ────────────────
  useEffect(() => {
    if (isLoading) return;

    setLocalHero({
      title:       getSetting<string>('hero_title',       ''),
      description: getSetting<string>('hero_description', ''),
      screen1Url:  getSetting<string>('hero_screen1Url',  ''),
      screen2Url:  getSetting<string>('hero_screen2Url',  ''),
      screen3Url:  getSetting<string>('hero_screen3Url',  ''),
      screen4Url:  getSetting<string>('hero_screen4Url',  ''),
    });

    setLocalShowcase({
      title:           getSetting<string>('app_showcase_title',          ''),
      description:     getSetting<string>('app_showcase_description',    ''),
      leftScreenUrl:   getSetting<string>('app_showcase_leftScreenUrl',  ''),
      centerScreenUrl: getSetting<string>('app_showcase_centerScreenUrl',''),
      rightScreenUrl:  getSetting<string>('app_showcase_rightScreenUrl', ''),
      footerText:      getSetting<string>('app_showcase_footerText',     ''),
      iosUrl:          getSetting<string>('app_showcase_iosUrl',         ''),
      androidUrl:      getSetting<string>('app_showcase_androidUrl',     ''),
    });

    const launchTarget = getSetting<string>('launch_targetDate', '');
    if (launchTarget) {
      try {
        const d = new Date(launchTarget);
        const pad = (n: number) => String(n).padStart(2, '0');
        setLocalLaunchDate(
          `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
        );
      } catch { /**/ }
    }
    setLocalLaunchTitle(getSetting<string>('launch_title', ''));
    setLocalLaunchSubtitle(getSetting<string>('launch_subtitle', ''));
    setLocalTaxRate(getSetting<number>('tax_rate', 19.25));
    setLocalPayoutFee(getSetting<number>('finance_payout_fee_percent', 2.5));
    setLocalAppName(getSetting<string>('frontend_app_name', ''));
    setLocalSupportEmail(getSetting<string>('frontend_support_email', ''));
  }, [isLoading, settings]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Feature flags derived from settings map ───────────────────────────
  const featureFlags = Object.entries(settings)
    .filter(([k]) => k.startsWith('feature_'))
    .map(([key, val]) => ({
      id:          key,
      label:       key.replace('feature_', '').replace(/_/g, ' '),
      enabled:     Boolean(val),
      description: FEATURE_META[key] || key,
    }))
    .sort((a, b) => a.id.localeCompare(b.id));

  // ── Save handlers ─────────────────────────────────────────────────────

  const handleMaintenanceToggle = useCallback(async (checked: boolean) => {
    try {
      await updateSetting('maintenance_enabled', checked);
      toast({ title: `Platform ${checked ? 'OFFLINE' : 'ONLINE'}`, description: 'Maintenance mode synchronized with Supabase.' });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Update Failed', description: e.message });
    }
  }, [updateSetting, toast]);

  const handleLaunchToggle = useCallback(async (checked: boolean) => {
    try {
      await updateSetting('launch_enabled', checked);
      toast({ title: `Launch Protocol ${checked ? 'ACTIVE' : 'PASSIVE'}`, description: 'Countdown terminal visibility updated.' });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Update Failed', description: e.message });
    }
  }, [updateSetting, toast]);

  const handleSaveLaunchConfig = useCallback(async () => {
    try {
      await updateMany({
        launch_title:      localLaunchTitle,
        launch_subtitle:   localLaunchSubtitle,
        launch_targetDate: localLaunchDate ? new Date(localLaunchDate).toISOString() : null,
      });
      toast({ title: 'Launch Manifest Synced', description: 'All protocol parameters have been recalibrated.' });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Sync Failed', description: e.message });
    }
  }, [updateMany, localLaunchTitle, localLaunchSubtitle, localLaunchDate, toast]);

  const handleSaveHeroConfig = useCallback(async () => {
    try {
      await updateMany({
        hero_title:       localHero.title,
        hero_description: localHero.description,
        hero_screen1Url:  localHero.screen1Url,
        hero_screen2Url:  localHero.screen2Url,
        hero_screen3Url:  localHero.screen3Url,
        hero_screen4Url:  localHero.screen4Url,
      });
      toast({ title: 'Hero Manifest Synced', description: 'Visual nodes deployed to mission deck.' });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Sync Failed', description: e.message });
    }
  }, [updateMany, localHero, toast]);

  const handleSaveShowcaseConfig = useCallback(async () => {
    try {
      await updateMany({
        app_showcase_title:           localShowcase.title,
        app_showcase_description:     localShowcase.description,
        app_showcase_leftScreenUrl:   localShowcase.leftScreenUrl,
        app_showcase_centerScreenUrl: localShowcase.centerScreenUrl,
        app_showcase_rightScreenUrl:  localShowcase.rightScreenUrl,
        app_showcase_footerText:      localShowcase.footerText,
        app_showcase_iosUrl:          localShowcase.iosUrl,
        app_showcase_androidUrl:      localShowcase.androidUrl,
      });
      toast({ title: 'Showcase Manifest Synced', description: 'Visual nodes and content deployed to homepage.' });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Sync Failed', description: e.message });
    }
  }, [updateMany, localShowcase, toast]);

  const handleSaveTaxRate = useCallback(async () => {
    try {
      await updateSetting('tax_rate', Number(localTaxRate));
      toast({ title: 'Tax Rate Adjusted', description: `Global platform charge set to ${localTaxRate}%.` });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Sync Failed', description: e.message });
    }
  }, [updateSetting, localTaxRate, toast]);

  const handleSavePayoutFee = useCallback(async () => {
    try {
      await updateSetting('finance_payout_fee_percent', Number(localPayoutFee));
      toast({ title: 'Payout Strategy Updated', description: 'Universal settlement surcharge synchronized.' });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Sync Failed', description: e.message });
    }
  }, [updateSetting, localPayoutFee, toast]);

  const handleSaveFrontend = useCallback(async () => {
    try {
      await updateMany({
        frontend_app_name:      localAppName,
        frontend_support_email: localSupportEmail,
      });
      toast({ title: 'Frontend Config Saved', description: 'App identity synchronized.' });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Sync Failed', description: e.message });
    }
  }, [updateMany, localAppName, localSupportEmail, toast]);

  const handleFeatureToggle = useCallback(async (flagId: string, enabled: boolean) => {
    try {
      await updateSetting(flagId, enabled);
      toast({ title: 'Protocol Adjusted', description: `Feature ${flagId.replace('feature_', '').replace(/_/g, ' ')} updated.` });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Update Failed', description: e.message });
    }
  }, [updateSetting, toast]);

  const handleMediaSync = useCallback(async (
    field: string,
    target: 'hero' | 'showcase',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const result = await uploadFile(file, 'system');
    if (result) {
      if (target === 'hero') {
        setLocalHero(prev => ({ ...prev, [field]: result.publicUrl }));
      } else {
        setLocalShowcase(prev => ({ ...prev, [field]: result.publicUrl }));
      }
      toast({ title: 'Visual Node Synced', description: 'Image uploaded — commit manifest to save.' });
    }
  }, [uploadFile, toast]);

  const handleFlushAll = useCallback(async () => {
    setIsFlushing(true);
    setLastFlushResult(null);
    try {
      const token = user ? await user.getIdToken() : '';
      const res = await apiClient('/api/admin/flush', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          triggeredBy: 'admin',
          note: flushNote || 'Manual full flush from system settings',
          scope: ['all'],
        }),
      });
      const data = await res.json();
      if (data.success) {
        setLastFlushResult({ version: data.version, pathsFlushed: data.pathsFlushed, tagsFlushed: data.tagsFlushed, durationMs: data.durationMs });
        setFlushNote('');
        toast({ title: '✅ System Flushed & Synced', description: `All ${data.pathsFlushed} routes revalidated. Version bumped to v${data.version}.` });
      } else {
        throw new Error(data.message);
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Flush Failed', description: err.message || 'Could not complete system flush.' });
    } finally {
      setIsFlushing(false);
    }
  }, [user, flushNote, toast]);

  // ── Render guards ─────────────────────────────────────────────────────
  if (isLoading) return <LoadingSpinner />;

  if (error) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-6 p-8 text-center">
        <div className="size-16 rounded-3xl bg-destructive/10 flex items-center justify-center">
          <AlertTriangle className="size-8 text-destructive" />
        </div>
        <div className="space-y-2">
          <h3 className="text-xl font-black uppercase tracking-tighter">Settings Load Failed</h3>
          <p className="text-sm text-muted-foreground">{error}</p>
          <p className="text-xs text-muted-foreground opacity-60 mt-2">Check that Firestore is configured and the system_settings document exists.</p>
        </div>
      </div>
    );
  }

  const maintenanceEnabled = getSetting<boolean>('maintenance_enabled', false);
  const launchEnabled      = getSetting<boolean>('launch_enabled', false);

  return (
    <div className="flex-1 flex flex-col space-y-6 p-4 pt-6 md:p-8 animate-in fade-in duration-700">

      {/* ── Header ──────────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground">Core Infrastructure</h2>
          <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1">Manage ecosystem availability and feature sets</p>
        </div>
        {/* Firebase source badge */}
        <div className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400 shrink-0">
          <Wifi size={13} className="animate-pulse" />
          <span className="text-[10px] font-black uppercase tracking-widest">Firebase Live</span>
        </div>
      </div>

      {/* ── Maintenance Banner ───────────────────────────────────────────── */}
      {maintenanceEnabled && (
        <div className="flex items-center gap-3 p-4 rounded-2xl bg-destructive/10 border border-destructive/20 text-destructive">
          <AlertTriangle size={16} className="shrink-0" />
          <p className="text-xs font-black uppercase tracking-widest">Platform is currently in maintenance mode — users see the maintenance page</p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* ════════════════════════════════════════════════════════════════
            LEFT COLUMN
        ════════════════════════════════════════════════════════════════ */}
        <div className="space-y-6">

          {/* ── Hero Manifest ──────────────────────────────────────────── */}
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
              {/* 4-phone grid */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {(['screen1Url','screen2Url','screen3Url','screen4Url'] as const).map((field, idx) => (
                  <div key={field} className="space-y-4">
                    <Label className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground ml-1">Screen {idx+1}</Label>
                    <div className="relative group aspect-[9/19] rounded-xl bg-secondary/50 border-2 border-dashed border-border flex flex-col items-center justify-center overflow-hidden hover:border-primary/30 transition-all">
                      {localHero[field] ? (
                        <Image src={localHero[field]} alt="" fill className="object-cover object-top" unoptimized />
                      ) : (
                        <div className="flex flex-col items-center gap-2 opacity-20">
                          <LayoutGrid size={24} />
                          <span className="text-[8px] font-black uppercase">No Node</span>
                        </div>
                      )}
                      <input
                        type="file"
                        id={`hero-media-${field}`}
                        className="sr-only"
                        onChange={e => handleMediaSync(field, 'hero', e)}
                        accept="image/*"
                        disabled={isUploading}
                      />
                      <Label htmlFor={`hero-media-${field}`} className="absolute inset-0 z-20 cursor-pointer" />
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
                    onChange={e => setLocalHero(p => ({ ...p, title: e.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Hero Description</Label>
                  <Textarea
                    className="bg-secondary/50 border-none rounded-2xl font-medium p-6 shadow-inner resize-none"
                    value={localHero.description || ''}
                    onChange={e => setLocalHero(p => ({ ...p, description: e.target.value }))}
                    rows={3}
                  />
                </div>
                <Button
                  className="w-full h-14 rounded-2xl font-black uppercase tracking-widest text-[10px] gap-2 shadow-xl shadow-primary/20"
                  onClick={handleSaveHeroConfig}
                >
                  <ShieldCheck size={16} />
                  Commit Hero Manifest
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* ── Feature Protocols ──────────────────────────────────────── */}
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
            <CardContent className="p-8 space-y-4">
              {featureFlags.length === 0 && (
                <p className="text-xs text-muted-foreground text-center py-6 opacity-60">
                  No feature flags found in app_settings. Run migrations to seed defaults.
                </p>
              )}
              {featureFlags.map(flag => (
                <div key={flag.id} className="flex items-center justify-between p-4 rounded-2xl bg-secondary/30 border border-border/50 transition-all hover:bg-secondary/50">
                  <div className="space-y-1 mr-4">
                    <p className="text-sm font-black uppercase tracking-tighter text-foreground">{flag.label}</p>
                    <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest leading-relaxed">{flag.description}</p>
                  </div>
                  <Switch
                    checked={flag.enabled}
                    onCheckedChange={checked => handleFeatureToggle(flag.id, checked)}
                  />
                </div>
              ))}
            </CardContent>
          </Card>

          {/* ── Maintenance ────────────────────────────────────────────── */}
          <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2rem]">
            <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
              <div className="flex items-center gap-3">
                <div className="size-10 rounded-xl bg-destructive/10 flex items-center justify-center text-destructive shadow-sm">
                  <Power size={20} />
                </div>
                <div>
                  <CardTitle className="text-lg font-black uppercase tracking-tight">Platform Availability</CardTitle>
                  <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1 opacity-60">Maintenance mode &amp; status messaging</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-8 space-y-6">
              <div className="flex items-center justify-between p-4 rounded-2xl bg-secondary/30 border border-border/50">
                <div className="space-y-1">
                  <p className="text-sm font-black uppercase tracking-tighter">Maintenance Mode</p>
                  <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">All users see the maintenance page when ON</p>
                </div>
                <Switch
                  checked={Boolean(maintenanceEnabled)}
                  onCheckedChange={handleMaintenanceToggle}
                />
              </div>
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Maintenance Message</Label>
                <Textarea
                  className="bg-secondary/50 border-none rounded-2xl font-medium p-4 shadow-inner resize-none"
                  value={getSetting<string>('maintenance_message', '')}
                  onChange={async e => {
                    try { await updateSetting('maintenance_message', e.target.value); }
                    catch { /* debounce save handled on blur */ }
                  }}
                  onBlur={async e => {
                    try { await updateSetting('maintenance_message', e.target.value); }
                    catch { /**/ }
                  }}
                  rows={2}
                  placeholder="Platform undergoing scheduled maintenance. Back shortly."
                />
              </div>
            </CardContent>
          </Card>

          {/* ── Frontend / Branding ────────────────────────────────────── */}
          <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2rem]">
            <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
              <div className="flex items-center gap-3">
                <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                  <Globe size={20} />
                </div>
                <div>
                  <CardTitle className="text-lg font-black uppercase tracking-tight">App Identity</CardTitle>
                  <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1 opacity-60">Name, support contact, branding</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-8 space-y-6">
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">App Name</Label>
                <Input
                  className="h-14 bg-secondary/50 border-none rounded-2xl font-black uppercase tracking-tighter px-6 shadow-inner"
                  value={localAppName}
                  onChange={e => setLocalAppName(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Support Email</Label>
                <Input
                  type="email"
                  className="h-14 bg-secondary/50 border-none rounded-2xl font-mono text-sm px-6 shadow-inner"
                  value={localSupportEmail}
                  onChange={e => setLocalSupportEmail(e.target.value)}
                />
              </div>
              <Button
                className="w-full h-14 rounded-2xl font-black uppercase tracking-widest text-[10px] gap-2 shadow-xl shadow-primary/20"
                onClick={handleSaveFrontend}
              >
                <ShieldCheck size={16} />
                Save Identity Config
              </Button>
            </CardContent>
          </Card>

        </div>

        {/* ════════════════════════════════════════════════════════════════
            RIGHT COLUMN
        ════════════════════════════════════════════════════════════════ */}
        <div className="space-y-6">

          {/* ── Financial Protocols ─────────────────────────────────────── */}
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
                    onChange={e => setLocalPayoutFee(Number(e.target.value))}
                  />
                  <Button
                    className="h-14 px-8 rounded-2xl font-black uppercase tracking-widest text-[10px] shadow-lg shadow-primary/20 transition-all active:scale-95"
                    onClick={handleSavePayoutFee}
                  >
                    Sync Fee
                  </Button>
                </div>
                <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest ml-1 opacity-60">
                  This percentage is deducted from every external settlement (Bank/MoMo).
                </p>
              </div>
              <div className="space-y-4">
                <Label className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Minimum Payout Amount (XAF)</Label>
                <div className="flex gap-3">
                  <Input
                    type="number"
                    className="h-14 bg-secondary/50 border-none rounded-2xl font-black text-2xl px-6 shadow-inner focus:ring-1 focus:ring-primary/20"
                    defaultValue={getSetting<number>('finance_min_payout_amount', 1000)}
                    onBlur={async e => {
                      try { await updateSetting('finance_min_payout_amount', Number(e.target.value)); }
                      catch { /**/ }
                    }}
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* ── Tax Protocols ────────────────────────────────────────────── */}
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
              <div className="flex items-center justify-between p-4 rounded-2xl bg-secondary/30 border border-border/50 mb-4">
                <div className="space-y-1">
                  <p className="text-sm font-black uppercase tracking-tighter">Apply Tax to Orders</p>
                  <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">Toggle VAT/tax application at checkout</p>
                </div>
                <Switch
                  checked={Boolean(getSetting<boolean>('tax_enabled', false))}
                  onCheckedChange={async checked => {
                    try { await updateSetting('tax_enabled', checked); }
                    catch { /**/ }
                  }}
                />
              </div>
              <div className="space-y-4">
                <Label className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Global Tax Rate (%)</Label>
                <div className="flex gap-3">
                  <Input
                    type="number"
                    className="h-14 bg-secondary/50 border-none rounded-2xl font-black text-2xl px-6 shadow-inner focus:ring-1 focus:ring-primary/20"
                    value={localTaxRate}
                    onChange={e => setLocalTaxRate(Number(e.target.value))}
                  />
                  <Button
                    className="h-14 px-8 rounded-2xl font-black uppercase tracking-widest text-[10px] shadow-lg shadow-primary/20 transition-all active:scale-95"
                    onClick={handleSaveTaxRate}
                  >
                    Sync Tax
                  </Button>
                </div>
                <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest ml-1 opacity-60">
                  Applied to every mission subtotal during checkout.
                </p>
              </div>
            </CardContent>
          </Card>

          {/* ── App Showcase Manifest ─────────────────────────────────── */}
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
                {(['leftScreenUrl','centerScreenUrl','rightScreenUrl'] as const).map(field => (
                  <div key={field} className="space-y-4">
                    <Label className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground ml-1">{field.replace('ScreenUrl', ' Node')}</Label>
                    <div className="relative group aspect-[9/19] rounded-2xl bg-secondary/50 border-2 border-dashed border-border flex flex-col items-center justify-center overflow-hidden hover:border-primary/30 transition-all">
                      {localShowcase[field] ? (
                        <Image src={localShowcase[field]} alt="" fill className="object-cover object-top" unoptimized />
                      ) : (
                        <div className="flex flex-col items-center gap-2 opacity-20">
                          <LayoutGrid size={32} />
                          <span className="text-[8px] font-black uppercase">No Node</span>
                        </div>
                      )}
                      <input
                        type="file"
                        id={`showcase-media-${field}`}
                        className="sr-only"
                        onChange={e => handleMediaSync(field, 'showcase', e)}
                        accept="image/*"
                        disabled={isUploading}
                      />
                      <Label htmlFor={`showcase-media-${field}`} className="absolute inset-0 z-20 cursor-pointer" />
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
                        onChange={e => setLocalShowcase(p => ({ ...p, iosUrl: e.target.value }))}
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
                        onChange={e => setLocalShowcase(p => ({ ...p, androidUrl: e.target.value }))}
                      />
                    </div>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Showcase Narrative</Label>
                  <Textarea
                    className="bg-secondary/50 border-none rounded-2xl font-medium p-6 shadow-inner resize-none"
                    value={localShowcase.description || ''}
                    onChange={e => setLocalShowcase(p => ({ ...p, description: e.target.value }))}
                    rows={3}
                  />
                </div>
                <Button
                  className="w-full h-14 rounded-2xl font-black uppercase tracking-widest text-[10px] gap-2 shadow-xl shadow-primary/20"
                  onClick={handleSaveShowcaseConfig}
                >
                  <ShieldCheck size={16} />
                  Deploy Showcase Manifest
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* ── Launch Protocol ──────────────────────────────────────────── */}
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
                <Switch checked={Boolean(launchEnabled)} onCheckedChange={handleLaunchToggle} />
              </div>
              <div className="space-y-6">
                <div className="space-y-3">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Launch Headline</Label>
                  <Input
                    className="h-14 bg-secondary/50 border-none rounded-2xl font-bold px-6 shadow-inner"
                    placeholder="e.g. Something Big is Coming"
                    value={localLaunchTitle}
                    onChange={e => setLocalLaunchTitle(e.target.value)}
                  />
                </div>
                <div className="space-y-3">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Launch Subtitle</Label>
                  <Textarea
                    className="bg-secondary/50 border-none rounded-2xl font-medium p-6 shadow-inner resize-none"
                    placeholder="Detailed anticipation message..."
                    value={localLaunchSubtitle}
                    onChange={e => setLocalLaunchSubtitle(e.target.value)}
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
                      onChange={e => setLocalLaunchDate(e.target.value)}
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
                  { icon: RefreshCw,  label: 'Routes Revalidated', desc: 'All public + admin pages purged from ISR cache', color: 'text-blue-500 bg-blue-500/10' },
                  { icon: Activity,   label: 'Version Broadcast',  desc: 'App version incremented and pushed via WebSocket to every connected client', color: 'text-primary bg-primary/10' },
                  { icon: Database,   label: 'Audit Logged',       desc: 'Every flush is recorded in admin_audit_logs for accountability', color: 'text-green-500 bg-green-500/10' },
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
                  onChange={e => setFlushNote(e.target.value)}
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
