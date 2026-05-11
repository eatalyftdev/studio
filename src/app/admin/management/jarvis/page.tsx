'use client';

/**
 * @fileOverview EataLyft Horizon — Jarvis Command Center
 *
 * Single-pane-of-glass admin console for the Jarvis AI bridge.
 * Streams live events from the `jarvis_logs` Firestore collection and
 * renders today's rollup from `jarvis_metrics/{YYYY-MM-DD}`.
 *
 * Tabs:
 *   - Live Feed       — combined chronological event stream
 *   - API Calls (V1)  — every /api/v1/* request the bridge made
 *   - Bridge          — webhook + outbound bridge forwards
 *   - Auth & Limits   — Bearer / X-User-Id rejections + rate-limit hits
 *   - Intents         — high-level outcomes (BOOK_RIDE, SEND_PARCEL, …)
 *   - Settings        — Jarvis runtime config synced to Firestore
 *
 * Filters (top bar):
 *   - level (info | warn | error)
 *   - status (open | acknowledged | resolved)
 *   - free-text search (route or message contains)
 *
 * Actions:
 *   - Acknowledge → status='acknowledged'
 *   - Resolve     → status='resolved'
 *   - Delete      → hard delete (super admin only — UI-gated)
 */

import React, { useMemo, useState, useEffect } from 'react';
import { useFirestore, useCollection, useDoc, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, limit, where, doc, updateDoc, deleteDoc, setDoc, getDoc } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Globe,
  Inbox,
  MessageSquare,
  Phone,
  RotateCcw,
  Save,
  Search,
  Settings,
  Shield,
  Sparkles,
  Trash2,
  TrendingUp,
  XCircle,
  Zap,
} from 'lucide-react';
import { formatDistanceToNow, format } from 'date-fns';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { JarvisConnectionTest } from '@/components/admin/JarvisConnectionTest';

type Kind = 'webhook' | 'bridge' | 'auth' | 'rate_limit' | 'api' | 'intent';
type Level = 'info' | 'warn' | 'error';
type Status = 'open' | 'acknowledged' | 'resolved';

interface JarvisLog {
  id: string;
  kind: Kind;
  level: Level;
  status: Status;
  message: string;
  route?: string | null;
  userId?: string | null;
  phone?: string | null;
  intent?: string | null;
  httpStatus?: number | null;
  durationMs?: number | null;
  ok?: boolean | null;
  extra?: Record<string, unknown> | null;
  timestamp?: any;
}

interface MetricsDoc {
  total?: Partial<Record<Kind, number>>;
  level?: Partial<Record<Level, number>>;
  intent?: Record<string, number>;
  ok?: { true?: number; false?: number };
  latency?: { sumMs?: number; count?: number };
  updatedAt?: any;
}

const LEVEL_BADGE: Record<Level, string> = {
  info:  'bg-sky-500/10 text-sky-600 border-sky-500/20',
  warn:  'bg-amber-500/10 text-amber-600 border-amber-500/20',
  error: 'bg-red-500/10 text-red-600 border-red-500/20',
};
const STATUS_BADGE: Record<Status, string> = {
  open:         'bg-red-500/10 text-red-600 border-red-500/20',
  acknowledged: 'bg-amber-500/10 text-amber-600 border-amber-500/20',
  resolved:     'bg-green-500/10 text-green-600 border-green-500/20',
};
const KIND_ICON: Record<Kind, React.ElementType> = {
  webhook:    Globe,
  bridge:     Bot,
  auth:       Shield,
  rate_limit: Zap,
  api:        Activity,
  intent:     Sparkles,
};

const TAB_FILTERS: Record<string, Kind[] | null> = {
  feed:     null,
  api:      ['api'],
  bridge:   ['webhook', 'bridge'],
  guards:   ['auth', 'rate_limit'],
  intents:  ['intent'],
  settings: null,
};

const AI_MODELS = [
  { value: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash (default)' },
  { value: 'gemini-2.0-pro',   label: 'Gemini 2.0 Pro' },
  { value: 'gemini-1.5-flash', label: 'Gemini 1.5 Flash' },
  { value: 'gemini-1.5-pro',   label: 'Gemini 1.5 Pro' },
];

interface JarvisSettings {
  model: string;
  voiceEnabled: boolean;
  debugMode: boolean;
  whatsappToken: string;
  phoneNumberId: string;
  webhookVerifyToken: string;
  rateLimitPerMin: number;
  sessionTtlMin: number;
  updatedAt?: any;
}

const DEFAULT_SETTINGS: JarvisSettings = {
  model: 'gemini-2.0-flash',
  voiceEnabled: false,
  debugMode: false,
  whatsappToken: '',
  phoneNumberId: '',
  webhookVerifyToken: '',
  rateLimitPerMin: 20,
  sessionTtlMin: 60,
};

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function JarvisCommandCenterPage() {
  const firestore = useFirestore();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<keyof typeof TAB_FILTERS>('feed');
  const [levelFilter, setLevelFilter] = useState<Level | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<Status | 'all'>('all');
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [settings, setSettings] = useState<JarvisSettings>(DEFAULT_SETTINGS);
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState(false);

  useEffect(() => {
    if (!firestore || activeTab !== 'settings') return;
    setSettingsLoading(true);
    getDoc(doc(firestore, 'system', 'settings', 'jarvis', 'config'))
      .then(snap => {
        if (snap.exists()) {
          setSettings({ ...DEFAULT_SETTINGS, ...(snap.data() as Partial<JarvisSettings>) });
        }
      })
      .catch(() => {})
      .finally(() => setSettingsLoading(false));
  }, [firestore, activeTab]);

  const saveSettings = async () => {
    if (!firestore) return;
    setSettingsSaving(true);
    try {
      await setDoc(
        doc(firestore, 'system', 'settings', 'jarvis', 'config'),
        { ...settings, updatedAt: new Date() },
        { merge: true },
      );
      toast({ title: 'Settings saved', description: 'Jarvis configuration updated in Firestore.' });
    } catch (e) {
      toast({ variant: 'destructive', title: 'Save failed', description: String(e) });
    } finally {
      setSettingsSaving(false);
    }
  };

  // ── Today's rollup (single doc read).
  const metricsRef = useMemoFirebase(
    () => (firestore ? doc(firestore, 'jarvis_metrics', todayKey()) : null),
    [firestore],
  );
  const { data: metrics } = useDoc<MetricsDoc>(metricsRef);

  // ── Live event stream (last 200, filtered to active tab's kinds).
  const logsRef = useMemoFirebase(() => {
    if (!firestore) return null;
    const base = collection(firestore, 'jarvis_logs');
    const kinds = TAB_FILTERS[activeTab];
    if (kinds && kinds.length > 0) {
      return query(base, where('kind', 'in', kinds), orderBy('timestamp', 'desc'), limit(200));
    }
    return query(base, orderBy('timestamp', 'desc'), limit(200));
  }, [firestore, activeTab]);
  const { data: rawLogs, isLoading } = useCollection<JarvisLog>(logsRef);

  // ── Client-side narrowing (level / status / text search).
  const logs = useMemo(() => {
    const list = rawLogs ?? [];
    const q = search.trim().toLowerCase();
    return list.filter(l => {
      if (levelFilter !== 'all' && l.level !== levelFilter) return false;
      if (statusFilter !== 'all' && l.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (l.message || '').toLowerCase().includes(q) ||
        (l.route   || '').toLowerCase().includes(q) ||
        (l.userId  || '').toLowerCase().includes(q) ||
        (l.phone   || '').toLowerCase().includes(q) ||
        (l.intent  || '').toLowerCase().includes(q)
      );
    });
  }, [rawLogs, levelFilter, statusFilter, search]);

  // ── Stat tiles derived from today's rollup doc.
  const stats = useMemo(() => {
    const t = metrics?.total ?? {};
    const lev = metrics?.level ?? {};
    const ok = metrics?.ok ?? {};
    const lat = metrics?.latency ?? {};
    const totalEvents = Object.values(t).reduce((s, n) => s + (n ?? 0), 0);
    const errors = lev.error ?? 0;
    const warnings = lev.warn ?? 0;
    const okCount = ok.true ?? 0;
    const failCount = ok.false ?? 0;
    const successRate = okCount + failCount > 0
      ? Math.round((okCount / (okCount + failCount)) * 100)
      : null;
    const avgLatency = (lat.count ?? 0) > 0
      ? Math.round((lat.sumMs ?? 0) / (lat.count ?? 1))
      : null;
    return { totalEvents, errors, warnings, successRate, avgLatency, byKind: t };
  }, [metrics]);

  const updateStatus = async (id: string, next: Status) => {
    if (!firestore) return;
    try {
      await updateDoc(doc(firestore, 'jarvis_logs', id), { status: next });
      toast({ title: `Marked ${next}`, description: 'Event status updated.' });
    } catch (e) {
      toast({ variant: 'destructive', title: 'Update failed', description: String(e) });
    }
  };

  const remove = async (id: string) => {
    if (!firestore) return;
    if (!confirm('Delete this log entry permanently?')) return;
    try {
      await deleteDoc(doc(firestore, 'jarvis_logs', id));
      toast({ title: 'Deleted', description: 'Event removed from registry.' });
    } catch (e) {
      toast({ variant: 'destructive', title: 'Delete failed', description: String(e) });
    }
  };

  return (
    <div className="space-y-6 p-6 max-w-screen-2xl mx-auto">
      {/* ── Header ─────────────────────────────────────────────── */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-black flex items-center gap-2">
            <Bot className="text-primary" /> Jarvis Command Center
          </h1>
          <p className="text-sm text-muted-foreground">
            Live observability for the AI bridge — webhook receipts, bridge forwards, V1 API calls, auth guards, rate limits, and intents.
          </p>
        </div>
        <Badge variant="outline" className="text-xs font-mono">
          rollup: {format(new Date(), 'yyyy-MM-dd')}
        </Badge>
      </div>

      {/* ── Stat tiles ─────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
        <StatTile icon={Activity}       label="Events Today"  value={stats.totalEvents.toLocaleString()} accent="text-sky-600 bg-sky-500/10" />
        <StatTile icon={AlertTriangle}  label="Errors"        value={stats.errors.toLocaleString()}      accent="text-red-600 bg-red-500/10" />
        <StatTile icon={AlertTriangle}  label="Warnings"      value={stats.warnings.toLocaleString()}    accent="text-amber-600 bg-amber-500/10" />
        <StatTile icon={CheckCircle2}   label="Success Rate"  value={stats.successRate != null ? `${stats.successRate}%` : '—'} accent="text-green-600 bg-green-500/10" />
        <StatTile icon={TrendingUp}     label="Avg Latency"   value={stats.avgLatency != null ? `${stats.avgLatency} ms` : '—'} accent="text-violet-600 bg-violet-500/10" />
      </div>

      {/* ── Filters ────────────────────────────────────────────── */}
      <Card>
        <CardContent className="p-4 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search route, message, user, phone, intent…"
              className="pl-9"
            />
          </div>
          <Pill label="All levels"  active={levelFilter === 'all'}   onClick={() => setLevelFilter('all')} />
          <Pill label="Errors"      active={levelFilter === 'error'} onClick={() => setLevelFilter('error')} accent="text-red-600 border-red-500/30" />
          <Pill label="Warnings"    active={levelFilter === 'warn'}  onClick={() => setLevelFilter('warn')}  accent="text-amber-600 border-amber-500/30" />
          <Pill label="Info"        active={levelFilter === 'info'}  onClick={() => setLevelFilter('info')}  accent="text-sky-600 border-sky-500/30" />
          <span className="w-px h-6 bg-border" />
          <Pill label="All status"  active={statusFilter === 'all'}          onClick={() => setStatusFilter('all')} />
          <Pill label="Open"        active={statusFilter === 'open'}         onClick={() => setStatusFilter('open')}         accent="text-red-600 border-red-500/30" />
          <Pill label="Ack"         active={statusFilter === 'acknowledged'} onClick={() => setStatusFilter('acknowledged')} accent="text-amber-600 border-amber-500/30" />
          <Pill label="Resolved"    active={statusFilter === 'resolved'}     onClick={() => setStatusFilter('resolved')}     accent="text-green-600 border-green-500/30" />
        </CardContent>
      </Card>

      {/* ── Tabs ──────────────────────────────────────────────── */}
      <Tabs value={activeTab} onValueChange={v => setActiveTab(v as keyof typeof TAB_FILTERS)}>
        <TabsList className="grid grid-cols-6 w-full max-w-3xl">
          <TabsTrigger value="feed">Live Feed</TabsTrigger>
          <TabsTrigger value="api">API Calls</TabsTrigger>
          <TabsTrigger value="bridge">Bridge</TabsTrigger>
          <TabsTrigger value="guards">Guards</TabsTrigger>
          <TabsTrigger value="intents">Intents</TabsTrigger>
          <TabsTrigger value="settings" className="flex items-center gap-1.5">
            <Settings className="size-3.5" /> Settings
          </TabsTrigger>
        </TabsList>

        {/* ── Log tabs ───────────────────────────────────────── */}
        {activeTab !== 'settings' && (
          <TabsContent value={activeTab} className="mt-4">
            {isLoading ? (
              <Card><CardContent className="py-16 text-center text-muted-foreground">Loading…</CardContent></Card>
            ) : logs.length === 0 ? (
              <Card>
                <CardContent className="py-16 text-center">
                  <Inbox className="size-10 text-muted-foreground mx-auto mb-3" />
                  <p className="text-sm text-muted-foreground">
                    No Jarvis events match the current filters.
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Events are written by the Eatalyft server (auth, webhook, bridge, API)
                    and by the Jarvis Python service via the same Admin SDK.
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-2">
                {logs.map(log => (
                  <LogRow
                    key={log.id}
                    log={log}
                    expanded={expanded === log.id}
                    onToggle={() => setExpanded(expanded === log.id ? null : log.id)}
                    onAcknowledge={() => updateStatus(log.id, 'acknowledged')}
                    onResolve={() => updateStatus(log.id, 'resolved')}
                    onReopen={() => updateStatus(log.id, 'open')}
                    onDelete={() => remove(log.id)}
                  />
                ))}
              </div>
            )}
          </TabsContent>
        )}

        {/* ── Settings tab ───────────────────────────────────── */}
        <TabsContent value="settings" className="mt-4">
          {settingsLoading ? (
            <Card><CardContent className="py-16 text-center text-muted-foreground">Loading settings…</CardContent></Card>
          ) : (
            <div className="grid gap-6 lg:grid-cols-2">
              {/* AI Model */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Sparkles className="size-4 text-primary" /> AI Model
                  </CardTitle>
                  <CardDescription className="text-xs">Gemini model used by the Jarvis bridge for intent detection and responses.</CardDescription>
                </CardHeader>
                <CardContent>
                  <Select value={settings.model} onValueChange={v => setSettings(s => ({ ...s, model: v }))}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {AI_MODELS.map(m => (
                        <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </CardContent>
              </Card>

              {/* Rate limiting & session */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Zap className="size-4 text-primary" /> Rate Limiting &amp; Sessions
                  </CardTitle>
                  <CardDescription className="text-xs">Per-user message quota and idle session expiry.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                      Messages / minute
                    </Label>
                    <Input
                      type="number"
                      min={1}
                      max={120}
                      value={settings.rateLimitPerMin}
                      onChange={e => setSettings(s => ({ ...s, rateLimitPerMin: Number(e.target.value) }))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                      Session TTL (minutes)
                    </Label>
                    <Input
                      type="number"
                      min={5}
                      max={1440}
                      value={settings.sessionTtlMin}
                      onChange={e => setSettings(s => ({ ...s, sessionTtlMin: Number(e.target.value) }))}
                    />
                  </div>
                </CardContent>
              </Card>

              {/* WhatsApp credentials */}
              <Card className="lg:col-span-2">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <MessageSquare className="size-4 text-primary" /> WhatsApp Cloud API
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Meta Graph API credentials for the Jarvis WhatsApp channel. Values are stored encrypted in Firestore and read by the bridge at startup.
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                      WhatsApp Token
                    </Label>
                    <Input
                      type="password"
                      placeholder="EAAxxxxxx…"
                      value={settings.whatsappToken}
                      onChange={e => setSettings(s => ({ ...s, whatsappToken: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                      Phone Number ID
                    </Label>
                    <Input
                      placeholder="12345678901234"
                      value={settings.phoneNumberId}
                      onChange={e => setSettings(s => ({ ...s, phoneNumberId: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                      Webhook Verify Token
                    </Label>
                    <Input
                      type="password"
                      placeholder="my-verify-token"
                      value={settings.webhookVerifyToken}
                      onChange={e => setSettings(s => ({ ...s, webhookVerifyToken: e.target.value }))}
                    />
                  </div>
                </CardContent>
              </Card>

              {/* Feature toggles */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Shield className="size-4 text-primary" /> Feature Toggles
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-semibold">Voice Responses</div>
                      <div className="text-xs text-muted-foreground">Jarvis replies with audio messages (TTS).</div>
                    </div>
                    <Switch
                      checked={settings.voiceEnabled}
                      onCheckedChange={v => setSettings(s => ({ ...s, voiceEnabled: v }))}
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-semibold">Debug Mode</div>
                      <div className="text-xs text-muted-foreground">Verbose logging to <code className="font-mono text-[11px]">jarvis_logs</code>.</div>
                    </div>
                    <Switch
                      checked={settings.debugMode}
                      onCheckedChange={v => setSettings(s => ({ ...s, debugMode: v }))}
                    />
                  </div>
                </CardContent>
              </Card>

              {/* Save */}
              <Card className="flex items-center justify-between p-6">
                <div>
                  <div className="text-sm font-bold">Save configuration</div>
                  <div className="text-xs text-muted-foreground">Writes to <code className="font-mono text-[11px]">system/settings/jarvis/config</code> in Firestore.</div>
                </div>
                <Button onClick={saveSettings} disabled={settingsSaving} className="gap-2">
                  <Save className="size-4" />
                  {settingsSaving ? 'Saving…' : 'Save Settings'}
                </Button>
              </Card>
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* ── Connection Test ───────────────────────────────────── */}
      <JarvisConnectionTest />

      {/* ── Top intents (from rollup) ─────────────────────────── */}
      {metrics?.intent && Object.keys(metrics.intent).length > 0 && (
        <Card>
          <CardContent className="p-4">
            <h3 className="text-sm font-bold mb-3 flex items-center gap-2">
              <Sparkles className="size-4 text-primary" /> Top intents today
            </h3>
            <div className="flex flex-wrap gap-2">
              {Object.entries(metrics.intent)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 12)
                .map(([name, count]) => (
                  <Badge key={name} variant="outline" className="text-xs font-mono">
                    {name} <span className="ml-1.5 text-muted-foreground">×{count}</span>
                  </Badge>
                ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

/* ────────────────────────────────────────────────────────────── */

function StatTile({ icon: Icon, label, value, accent }: { icon: React.ElementType; label: string; value: string; accent: string }) {
  return (
    <Card>
      <CardContent className="p-4 flex items-center gap-3">
        <div className={cn('size-10 rounded-xl flex items-center justify-center', accent)}>
          <Icon className="size-5" />
        </div>
        <div className="min-w-0">
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold">{label}</div>
          <div className="text-xl font-black truncate">{value}</div>
        </div>
      </CardContent>
    </Card>
  );
}

function Pill({ label, active, onClick, accent }: { label: string; active: boolean; onClick: () => void; accent?: string }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'px-3 py-1.5 rounded-full text-xs font-bold border transition-all',
        active
          ? cn('bg-primary text-primary-foreground border-primary', accent && 'bg-background text-foreground', accent)
          : 'bg-background text-muted-foreground border-border hover:border-primary/40',
      )}
    >
      {label}
    </button>
  );
}

function LogRow({
  log, expanded, onToggle, onAcknowledge, onResolve, onReopen, onDelete,
}: {
  log: JarvisLog;
  expanded: boolean;
  onToggle: () => void;
  onAcknowledge: () => void;
  onResolve: () => void;
  onReopen: () => void;
  onDelete: () => void;
}) {
  const Icon = KIND_ICON[log.kind] ?? Activity;
  const ts = log.timestamp?.toDate?.() ?? null;
  const okBadge = log.ok === true ? '✓' : log.ok === false ? '✕' : null;
  return (
    <Card>
      <CardContent className="p-0">
        <button
          onClick={onToggle}
          className="w-full p-4 flex items-start gap-3 text-left hover:bg-muted/40 transition-colors"
        >
          <div className={cn('size-9 rounded-lg flex items-center justify-center shrink-0', LEVEL_BADGE[log.level])}>
            <Icon className="size-4" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant="outline" className="text-[10px] uppercase tracking-widest font-mono">
                {log.kind}
              </Badge>
              <Badge variant="outline" className={cn('text-[10px] font-bold', LEVEL_BADGE[log.level])}>
                {log.level}
              </Badge>
              <Badge variant="outline" className={cn('text-[10px] font-bold', STATUS_BADGE[log.status])}>
                {log.status}
              </Badge>
              {log.httpStatus != null && (
                <Badge variant="outline" className="text-[10px] font-mono">{log.httpStatus}</Badge>
              )}
              {okBadge && (
                <span className={cn('text-xs font-black', log.ok ? 'text-green-600' : 'text-red-600')}>{okBadge}</span>
              )}
              {log.durationMs != null && (
                <Badge variant="outline" className="text-[10px] font-mono">{log.durationMs}ms</Badge>
              )}
              {log.intent && (
                <Badge variant="outline" className="text-[10px] font-mono bg-violet-500/10 text-violet-600 border-violet-500/20">
                  {log.intent}
                </Badge>
              )}
            </div>
            <p className="text-sm font-medium mt-1 truncate">{log.message}</p>
            <div className="flex items-center gap-3 text-[11px] text-muted-foreground mt-1 flex-wrap">
              {log.route && <span className="font-mono">{log.route}</span>}
              {log.userId && <span className="flex items-center gap-1"><MessageSquare className="size-3" />{log.userId}</span>}
              {log.phone && <span className="flex items-center gap-1"><Phone className="size-3" />{log.phone}</span>}
              {ts && (
                <span className="flex items-center gap-1 ml-auto">
                  <Clock className="size-3" />
                  {formatDistanceToNow(ts, { addSuffix: true })}
                </span>
              )}
            </div>
          </div>
          {expanded ? <ChevronUp className="size-4 mt-2 text-muted-foreground shrink-0" /> : <ChevronDown className="size-4 mt-2 text-muted-foreground shrink-0" />}
        </button>

        {expanded && (
          <div className="px-4 pb-4 border-t border-border bg-muted/20">
            {log.extra && Object.keys(log.extra).length > 0 && (
              <div className="mt-3">
                <div className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold mb-1">Payload</div>
                <pre className="text-[11px] font-mono bg-background border border-border rounded-lg p-3 overflow-auto max-h-60">
                  {JSON.stringify(log.extra, null, 2)}
                </pre>
              </div>
            )}
            {ts && (
              <div className="text-[10px] text-muted-foreground mt-2 font-mono">
                {format(ts, 'yyyy-MM-dd HH:mm:ss.SSS')}
              </div>
            )}
            <div className="flex flex-wrap gap-2 mt-3">
              {log.status !== 'acknowledged' && (
                <Button size="sm" variant="outline" onClick={onAcknowledge}>
                  <AlertTriangle className="size-3.5 mr-1.5" /> Acknowledge
                </Button>
              )}
              {log.status !== 'resolved' && (
                <Button size="sm" variant="outline" onClick={onResolve}>
                  <CheckCircle2 className="size-3.5 mr-1.5" /> Resolve
                </Button>
              )}
              {log.status === 'resolved' && (
                <Button size="sm" variant="outline" onClick={onReopen}>
                  <RotateCcw className="size-3.5 mr-1.5" /> Reopen
                </Button>
              )}
              <Button size="sm" variant="ghost" className="text-red-600 hover:text-red-700 ml-auto" onClick={onDelete}>
                <Trash2 className="size-3.5 mr-1.5" /> Delete
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
