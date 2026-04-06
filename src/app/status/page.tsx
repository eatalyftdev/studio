'use client';

import { apiClient } from '@/lib/api-client';
import { useEffect, useState, useCallback } from 'react';
import { RefreshCw, CheckCircle2, AlertTriangle, XCircle, Activity, Wifi, Clock, ExternalLink } from 'lucide-react';
import Link from 'next/link';

interface ServiceResult {
  status: 'up' | 'down' | 'degraded';
  latencyMs: number;
  message?: string;
}

interface HealthReport {
  status: 'healthy' | 'degraded' | 'down';
  service: string;
  timestamp: string;
  uptimeSeconds: number;
  services: Record<string, ServiceResult>;
}

const SERVICE_LABELS: Record<string, string> = {
  website:      'EataLyft Website',
  firebase:     'Firebase / Firestore',
  payment_api:  'MeSomb Payments',
  dispatch_api: 'Dispatch Engine',
  maps_api:     'Google Maps API',
  rides:        'Ride-Hailing',
  food:         'Food Delivery',
  wallet:       'Wallet System',
  bus:          'Bus Ticketing',
};

const SERVICE_DESCRIPTIONS: Record<string, string> = {
  website:      'Main customer-facing portal',
  firebase:     'Backend database & authentication',
  payment_api:  'Mobile money payment gateway',
  dispatch_api: 'Real-time ride & delivery dispatch',
  maps_api:     'Location & routing engine',
  rides:        'Ride request & matching service',
  food:         'Restaurant orders & delivery',
  wallet:       'In-app balance & transaction ledger',
  bus:          'Inter-city trip & ticket booking',
};

const SERVICE_EMOJI: Record<string, string> = {
  website:      '🌐',
  firebase:     '🔥',
  payment_api:  '💳',
  dispatch_api: '🚗',
  maps_api:     '🗺️',
  rides:        '🏎️',
  food:         '🍔',
  wallet:       '👛',
  bus:          '🚌',
};

const ENDPOINT_MAP: Record<string, string> = {
  website:      '/api/health',
  firebase:     '/api/health/database',
  payment_api:  '/api/health/payments',
  dispatch_api: '/api/health/dispatch',
  maps_api:     '/api/health',
  rides:        '/api/health/rides',
  food:         '/api/health/food',
  wallet:       '/api/health/wallet',
  bus:          '/api/health/bus',
};

const INFRA_SERVICES  = ['website', 'firebase', 'payment_api', 'dispatch_api', 'maps_api'];
const APP_SERVICES    = ['rides', 'food', 'wallet', 'bus'];

function StatusBadge({ status }: { status: 'up' | 'down' | 'degraded' | 'healthy' | 'checking' }) {
  if (status === 'up' || status === 'healthy') {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
        Operational
      </span>
    );
  }
  if (status === 'degraded') {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 text-xs font-semibold">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
        Degraded
      </span>
    );
  }
  if (status === 'checking') {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 text-xs font-semibold">
        <span className="w-1.5 h-1.5 rounded-full bg-zinc-400 animate-pulse" />
        Checking…
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300 text-xs font-semibold">
      <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
      Outage
    </span>
  );
}

function OverallStatusBanner({ status }: { status: 'healthy' | 'degraded' | 'down' | 'loading' }) {
  if (status === 'loading') {
    return (
      <div className="rounded-2xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 px-6 py-5 flex items-center gap-4">
        <div className="w-10 h-10 rounded-full bg-zinc-200 dark:bg-zinc-700 animate-pulse" />
        <div className="space-y-2">
          <div className="h-4 w-48 bg-zinc-200 dark:bg-zinc-700 rounded animate-pulse" />
          <div className="h-3 w-32 bg-zinc-200 dark:bg-zinc-700 rounded animate-pulse" />
        </div>
      </div>
    );
  }
  if (status === 'healthy') {
    return (
      <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-6 py-5 flex items-center gap-4">
        <div className="w-10 h-10 rounded-full bg-emerald-100 dark:bg-emerald-900 flex items-center justify-center">
          <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
        </div>
        <div>
          <p className="font-semibold text-emerald-800 dark:text-emerald-200 text-base">All Systems Operational</p>
          <p className="text-sm text-emerald-600 dark:text-emerald-400">EataLyft is running at full capacity.</p>
        </div>
      </div>
    );
  }
  if (status === 'degraded') {
    return (
      <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-6 py-5 flex items-center gap-4">
        <div className="w-10 h-10 rounded-full bg-amber-100 dark:bg-amber-900 flex items-center justify-center">
          <AlertTriangle className="w-6 h-6 text-amber-600 dark:text-amber-400" />
        </div>
        <div>
          <p className="font-semibold text-amber-800 dark:text-amber-200 text-base">Partial Service Disruption</p>
          <p className="text-sm text-amber-600 dark:text-amber-400">Some services may be experiencing issues.</p>
        </div>
      </div>
    );
  }
  return (
    <div className="rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 px-6 py-5 flex items-center gap-4">
      <div className="w-10 h-10 rounded-full bg-red-100 dark:bg-red-900 flex items-center justify-center">
        <XCircle className="w-6 h-6 text-red-600 dark:text-red-400" />
      </div>
      <div>
        <p className="font-semibold text-red-800 dark:text-red-200 text-base">Major Outage Detected</p>
        <p className="text-sm text-red-600 dark:text-red-400">Our team is investigating and working on a fix.</p>
      </div>
    </div>
  );
}

function formatUptime(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return `${h}h ${m}m`;
}

function formatLatency(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function ServiceCard({ svcKey, svc, loading }: { svcKey: string; svc?: ServiceResult; loading: boolean }) {
  const status = loading ? 'checking' : svc?.status ?? 'down';
  return (
    <div className="bg-card border border-border rounded-xl px-5 py-4 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex-shrink-0 w-9 h-9 rounded-lg bg-muted flex items-center justify-center text-lg">
          {SERVICE_EMOJI[svcKey] ?? '⚙️'}
        </div>
        <div className="min-w-0">
          <p className="font-medium text-foreground text-sm truncate">{SERVICE_LABELS[svcKey]}</p>
          <p className="text-xs text-muted-foreground hidden sm:block">{SERVICE_DESCRIPTIONS[svcKey]}</p>
          {svc?.message && status === 'down' && (
            <p className="text-xs text-red-500 mt-0.5 truncate">{svc.message}</p>
          )}
        </div>
      </div>
      <div className="flex-shrink-0 flex items-center gap-3">
        {svc?.latencyMs !== undefined && status === 'up' && (
          <span className="text-xs text-muted-foreground hidden sm:block">{formatLatency(svc.latencyMs)}</span>
        )}
        <StatusBadge status={status as any} />
      </div>
    </div>
  );
}

const UPTIME_ENDPOINTS = [
  { path: '/api/health',          label: 'Full system health',         method: 'GET' },
  { path: '/api/health/rides',    label: 'Ride-hailing service',       method: 'GET' },
  { path: '/api/health/food',     label: 'Food delivery service',      method: 'GET' },
  { path: '/api/health/wallet',   label: 'Wallet / ledger service',    method: 'GET' },
  { path: '/api/health/bus',      label: 'Bus ticketing service',      method: 'GET' },
  { path: '/api/health/payments', label: 'Payment API health',         method: 'GET' },
  { path: '/api/health/dispatch', label: 'Dispatch engine health',     method: 'GET' },
  { path: '/api/health/database', label: 'Firebase / Firestore',       method: 'GET' },
];

export default function StatusPage() {
  const [report, setReport] = useState<HealthReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastChecked, setLastChecked] = useState<Date | null>(null);
  const [countdown, setCountdown] = useState(60);

  const fetchHealth = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const res = await apiClient('/api/health', { cache: 'no-store' });
      const data: HealthReport = await res.json();
      setReport(data);
      setLastChecked(new Date());
      setCountdown(60);
    } catch {
      // keep last known state on network error
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchHealth();
    const interval = setInterval(() => fetchHealth(), 60_000);
    return () => clearInterval(interval);
  }, [fetchHealth]);

  useEffect(() => {
    const tick = setInterval(() => setCountdown((c) => (c > 0 ? c - 1 : 0)), 1000);
    return () => clearInterval(tick);
  }, []);

  const services = report?.services ?? {};
  const upCount = Object.values(services).filter((s) => s.status === 'up').length;
  const totalCount = Object.keys(services).length;

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src="/favicon.png" alt="EataLyft" className="w-8 h-8 rounded-lg" />
            <div>
              <h1 className="font-bold text-foreground text-sm sm:text-base">EataLyft Status</h1>
              <p className="text-xs text-muted-foreground hidden sm:block">System health dashboard</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {report && (
              <span className="text-xs text-muted-foreground hidden sm:flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                Refreshes in {countdown}s
              </span>
            )}
            <button
              onClick={() => fetchHealth(true)}
              disabled={refreshing}
              className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors border border-border rounded-lg px-3 py-1.5 bg-background hover:bg-muted disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Overall Status Banner */}
        <OverallStatusBanner status={loading ? 'loading' : report?.status ?? 'down'} />

        {/* Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          <div className="bg-card border border-border rounded-xl p-4">
            <p className="text-xs text-muted-foreground mb-1">Server Uptime</p>
            <p className="font-bold text-foreground text-lg">
              {report ? formatUptime(report.uptimeSeconds) : '—'}
            </p>
          </div>
          <div className="bg-card border border-border rounded-xl p-4">
            <p className="text-xs text-muted-foreground mb-1">Services Up</p>
            <p className="font-bold text-foreground text-lg">
              {loading ? '—' : upCount}
              <span className="text-muted-foreground font-normal text-sm"> / {loading ? '—' : totalCount}</span>
            </p>
          </div>
          <div className="bg-card border border-border rounded-xl p-4 col-span-2 sm:col-span-1">
            <p className="text-xs text-muted-foreground mb-1">Last Checked</p>
            <p className="font-bold text-foreground text-sm">
              {lastChecked
                ? lastChecked.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
                : '—'}
            </p>
          </div>
        </div>

        {/* Infrastructure Services */}
        <section>
          <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest mb-3">
            Infrastructure
          </h2>
          <div className="space-y-3">
            {INFRA_SERVICES.map((key) => (
              <ServiceCard key={key} svcKey={key} svc={services[key]} loading={loading} />
            ))}
          </div>
        </section>

        {/* Application Services */}
        <section>
          <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest mb-3">
            Application Services
          </h2>
          <div className="space-y-3">
            {APP_SERVICES.map((key) => (
              <ServiceCard key={key} svcKey={key} svc={services[key]} loading={loading} />
            ))}
          </div>
        </section>

        {/* UptimeRobot endpoints */}
        <section className="bg-card border border-border rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-border">
            <h2 className="font-semibold text-foreground text-sm">UptimeRobot Monitor Endpoints</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Add these to UptimeRobot with a 1-minute check interval. Expect HTTP 200.
            </p>
          </div>
          <div className="divide-y divide-border">
            {UPTIME_ENDPOINTS.map(({ path, label, method }) => (
              <div key={path} className="px-5 py-3 flex items-center justify-between gap-4 flex-wrap">
                <div>
                  <code className="text-xs font-mono text-primary bg-primary/10 px-2 py-0.5 rounded">
                    {method} {path}
                  </code>
                  <p className="text-xs text-muted-foreground mt-1">{label}</p>
                </div>
                <span className="text-xs text-emerald-600 dark:text-emerald-400 font-mono bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded">
                  200 OK
                </span>
              </div>
            ))}
          </div>
        </section>

        <p className="text-center text-xs text-muted-foreground pb-4">
          EataLyft Technologies Ltd · Auto-refreshes every 60 seconds
        </p>
      </main>
    </div>
  );
}
