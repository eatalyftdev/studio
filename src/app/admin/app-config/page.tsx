'use client';

import { useState, useEffect, useCallback } from 'react';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import {
  Settings, Megaphone, Wrench, Car, Package, Phone,
  Code, Loader2, CheckCircle, RefreshCw, Smartphone, Shield,
} from 'lucide-react';

interface ConfigEntry {
  id: string;
  configKey: string;
  configValue: any;
  description?: string;
  updatedBy?: string;
  updatedAt?: any;
}

function useSaveConfig() {
  const { toast } = useToast();
  const [saving, setSaving] = useState<string | null>(null);

  const save = useCallback(async (configKey: string, configValue: any) => {
    setSaving(configKey);
    try {
      const res = await fetch('/api/admin/app-config', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ configKey, configValue }),
      });
      if (!res.ok) throw new Error('Save failed');
      toast({ title: 'Published', description: `${configKey} updated.` });
    } catch {
      toast({ title: 'Error', description: 'Failed to save config.', variant: 'destructive' });
    } finally {
      setSaving(null);
    }
  }, [toast]);

  return { save, saving };
}

export default function AppConfigPage() {
  const { toast } = useToast();
  const { save, saving } = useSaveConfig();
  const [configs, setConfigs]   = useState<Record<string, any>>({});
  const [loading, setLoading]   = useState(true);
  const [rawKey,  setRawKey]    = useState('');
  const [rawVal,  setRawVal]    = useState('');
  const [rawErr,  setRawErr]    = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res  = await fetch('/api/admin/app-config');
      const data = await res.json();
      const map: Record<string, any> = {};
      (data.configs ?? []).forEach((c: ConfigEntry) => { map[c.configKey] = c.configValue; });
      setConfigs(map);
    } catch {
      toast({ title: 'Error', description: 'Could not load config.', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  const cfg = (key: string, def: any = {}) => configs[key] ?? def;
  const patch = (key: string, patch: any) =>
    setConfigs(prev => ({ ...prev, [key]: { ...(prev[key] ?? {}), ...patch } }));

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="animate-spin size-8 text-primary" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto p-4 md:p-6 lg:p-8 space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black tracking-tight">App Remote Config</h1>
          <p className="text-sm text-muted-foreground mt-1">Push settings to all mobile apps instantly.</p>
        </div>
        <Button variant="outline" size="sm" onClick={load} className="gap-2">
          <RefreshCw size={14} /> Refresh
        </Button>
      </div>

      <Separator />

      {/* ── Maintenance Mode ─────────────────────────────────────── */}
      <Section icon={Wrench} title="Maintenance Mode" badge={cfg('maintenance_mode').enabled ? 'ACTIVE' : undefined} badgeVariant="destructive">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <Label className="font-semibold">Enable maintenance mode</Label>
            <Switch
              checked={!!cfg('maintenance_mode').enabled}
              onCheckedChange={(v) => patch('maintenance_mode', { enabled: v })}
            />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Message shown to users</Label>
            <Textarea
              value={cfg('maintenance_mode').message ?? ''}
              onChange={(e) => patch('maintenance_mode', { message: e.target.value })}
              className="resize-none"
              rows={2}
            />
          </div>
          <SaveButton configKey="maintenance_mode" value={cfg('maintenance_mode')} save={save} saving={saving} />
        </div>
      </Section>

      {/* ── Feature Flags ─────────────────────────────────────────── */}
      <Section icon={Settings} title="Feature Flags">
        <div className="space-y-3">
          {Object.entries(cfg('feature_flags', { new_chat_ui: false, parcel_v2: true })).map(([flag, enabled]) => (
            <div key={flag} className="flex items-center justify-between py-2 border-b border-border/50 last:border-0">
              <code className="text-sm font-mono text-foreground">{flag}</code>
              <Switch
                checked={!!enabled}
                onCheckedChange={(v) => patch('feature_flags', { [flag]: v })}
              />
            </div>
          ))}
          <SaveButton configKey="feature_flags" value={cfg('feature_flags')} save={save} saving={saving} />
        </div>
      </Section>

      {/* ── App Banner ────────────────────────────────────────────── */}
      <Section icon={Megaphone} title="Promotional Banner">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <Label className="font-semibold">Show banner</Label>
            <Switch
              checked={!!cfg('app_banner').show}
              onCheckedChange={(v) => patch('app_banner', { show: v })}
            />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Banner text</Label>
            <Input value={cfg('app_banner').text ?? ''} onChange={(e) => patch('app_banner', { text: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Color</Label>
              <div className="flex gap-2 items-center">
                <input type="color" value={cfg('app_banner').color ?? '#E53935'}
                  onChange={(e) => patch('app_banner', { color: e.target.value })}
                  className="h-9 w-14 rounded border cursor-pointer" />
                <Input value={cfg('app_banner').color ?? ''} onChange={(e) => patch('app_banner', { color: e.target.value })} className="font-mono text-sm" />
              </div>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Link URL</Label>
              <Input value={cfg('app_banner').url ?? ''} onChange={(e) => patch('app_banner', { url: e.target.value })} placeholder="https://..." />
            </div>
          </div>
          <SaveButton configKey="app_banner" value={cfg('app_banner')} save={save} saving={saving} />
        </div>
      </Section>

      {/* ── Pricing Config ────────────────────────────────────────── */}
      <Section icon={Car} title="Ride Pricing">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Base fare (XAF)</Label>
            <Input type="number" value={cfg('ride_config').base_fare ?? 500}
              onChange={(e) => patch('ride_config', { base_fare: Number(e.target.value) })} />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Per km (XAF)</Label>
            <Input type="number" value={cfg('ride_config').per_km ?? 150}
              onChange={(e) => patch('ride_config', { per_km: Number(e.target.value) })} />
          </div>
        </div>
        <div className="mt-4">
          <SaveButton configKey="ride_config" value={cfg('ride_config')} save={save} saving={saving} />
        </div>
      </Section>

      <Section icon={Package} title="Delivery Config">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Min order (XAF)</Label>
            <Input type="number" value={cfg('delivery_config').min_order ?? 1000}
              onChange={(e) => patch('delivery_config', { min_order: Number(e.target.value) })} />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Base delivery fee (XAF)</Label>
            <Input type="number" value={cfg('delivery_config').delivery_fee_base ?? 500}
              onChange={(e) => patch('delivery_config', { delivery_fee_base: Number(e.target.value) })} />
          </div>
        </div>
        <div className="mt-4">
          <SaveButton configKey="delivery_config" value={cfg('delivery_config')} save={save} saving={saving} />
        </div>
      </Section>

      {/* ── Force Update ──────────────────────────────────────────── */}
      <Section icon={Smartphone} title="Minimum App Versions">
        <div className="grid grid-cols-2 gap-4">
          {['user', 'driver', 'agent', 'vendor'].map((app) => (
            <div key={app}>
              <Label className="text-xs text-muted-foreground mb-1 block capitalize">{app} app</Label>
              <Input value={cfg('min_app_version')[app] ?? '1.0.0'}
                onChange={(e) => patch('min_app_version', { [app]: e.target.value })}
                placeholder="1.0.0" />
            </div>
          ))}
        </div>
        <div className="mt-4">
          <SaveButton configKey="min_app_version" value={cfg('min_app_version')} save={save} saving={saving} />
        </div>
      </Section>

      {/* ── Support Contact ───────────────────────────────────────── */}
      <Section icon={Phone} title="Support Contacts">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Phone</Label>
            <Input value={cfg('support_contact').phone ?? ''} onChange={(e) => patch('support_contact', { phone: e.target.value })} placeholder="+237..." />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">WhatsApp</Label>
            <Input value={cfg('support_contact').whatsapp ?? ''} onChange={(e) => patch('support_contact', { whatsapp: e.target.value })} placeholder="+237..." />
          </div>
        </div>
        <div className="mt-4">
          <SaveButton configKey="support_contact" value={cfg('support_contact')} save={save} saving={saving} />
        </div>
      </Section>

      {/* ── Raw Config Editor (superadmin only) ───────────────────── */}
      <Section icon={Code} title="Raw Config Editor" badge="Advanced">
        <div className="space-y-3">
          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Config key</Label>
            <Input value={rawKey} onChange={(e) => setRawKey(e.target.value)} placeholder="my_config_key" className="font-mono" />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Value (JSON)</Label>
            <Textarea
              value={rawVal}
              onChange={(e) => { setRawVal(e.target.value); setRawErr(''); }}
              className="font-mono text-sm resize-none"
              rows={5}
              placeholder='{"key": "value"}'
            />
            {rawErr && <p className="text-destructive text-xs mt-1">{rawErr}</p>}
          </div>
          <Button
            size="sm"
            disabled={!!saving || !rawKey}
            onClick={async () => {
              try {
                const parsed = JSON.parse(rawVal);
                await save(rawKey, parsed);
                setRawKey(''); setRawVal('');
              } catch {
                setRawErr('Invalid JSON — please fix before saving.');
              }
            }}
            className="gap-2"
          >
            {saving === rawKey ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle size={14} />}
            Save & Publish
          </Button>
        </div>
      </Section>

      {/* Seed defaults */}
      <div className="border border-dashed border-border rounded-xl p-4 text-center space-y-2">
        <p className="text-sm text-muted-foreground">Missing config keys? Seed all defaults into Firestore.</p>
        <Button variant="outline" size="sm" onClick={async () => {
          const res = await fetch('/api/admin/seed-app-config', { method: 'POST' });
          const data = await res.json();
          toast({ title: 'Seeded', description: data.message });
          load();
        }}>
          <Shield size={14} className="mr-2" /> Seed Default Configs
        </Button>
      </div>
    </div>
  );
}

function Section({ icon: Icon, title, badge, badgeVariant = 'secondary', children }: {
  icon: any; title: string; badge?: string; badgeVariant?: any; children: React.ReactNode;
}) {
  return (
    <div className="border border-border rounded-xl p-5 space-y-4 bg-card/50">
      <div className="flex items-center gap-3">
        <div className="size-9 rounded-lg bg-primary/10 flex items-center justify-center">
          <Icon size={18} className="text-primary" />
        </div>
        <h2 className="font-black text-sm uppercase tracking-wider flex-1">{title}</h2>
        {badge && <Badge variant={badgeVariant} className="text-[10px]">{badge}</Badge>}
      </div>
      {children}
    </div>
  );
}

function SaveButton({ configKey, value, save, saving }: {
  configKey: string; value: any; save: (k: string, v: any) => Promise<void>; saving: string | null;
}) {
  const isSaving = saving === configKey;
  return (
    <Button size="sm" onClick={() => save(configKey, value)} disabled={!!saving} className="gap-2">
      {isSaving ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle size={14} />}
      {isSaving ? 'Saving…' : 'Save & Publish'}
    </Button>
  );
}
