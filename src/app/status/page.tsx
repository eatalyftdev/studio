'use client';

import { useEffect, useState, useCallback } from 'react';
import { RefreshCw, CheckCircle2, AlertTriangle, XCircle, Clock, HelpCircle, Loader2, Siren, ChevronDown, ChevronUp } from 'lucide-react';
import { formatDistanceToNow, format } from 'date-fns';

type IncidentStatus = 'investigating' | 'identified' | 'monitoring' | 'resolved';

interface IncidentUpdate {
    message: string;
    status: IncidentStatus;
    timestamp: number;
}

interface Incident {
    id: string;
    title: string;
    description: string;
    status: IncidentStatus;
    impact: 'none' | 'minor' | 'major' | 'critical';
    affectedServices: string[];
    updates: IncidentUpdate[];
    createdAt: number;
    resolvedAt?: number;
}

const INCIDENT_STATUS_CONFIG: Record<IncidentStatus, { label: string; class: string; dot: string }> = {
    investigating: { label: 'Investigating', class: 'text-red-700 bg-red-50 border-red-200', dot: 'bg-red-500 animate-pulse' },
    identified: { label: 'Identified', class: 'text-amber-700 bg-amber-50 border-amber-200', dot: 'bg-amber-500' },
    monitoring: { label: 'Monitoring', class: 'text-blue-700 bg-blue-50 border-blue-200', dot: 'bg-blue-500' },
    resolved: { label: 'Resolved', class: 'text-emerald-700 bg-emerald-50 border-emerald-200', dot: 'bg-emerald-500' },
};

function IncidentItem({ incident }: { incident: Incident }) {
    const [expanded, setExpanded] = useState(false);
    const cfg = INCIDENT_STATUS_CONFIG[incident.status];
    const latestUpdate = incident.updates?.slice(-1)[0];
    return (
        <div className={`rounded-xl border px-4 py-3 ${cfg.class}`}>
            <div className="flex items-start justify-between gap-3 cursor-pointer" onClick={() => setExpanded(e => !e)}>
                <div className="flex items-start gap-2 min-w-0">
                    <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${cfg.dot}`} />
                    <div className="min-w-0">
                        <p className="font-semibold text-sm leading-tight">{incident.title}</p>
                        {latestUpdate && !expanded && (
                            <p className="text-xs opacity-80 mt-0.5 truncate">{latestUpdate.message}</p>
                        )}
                    </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-semibold opacity-70">
                        {formatDistanceToNow(new Date(incident.createdAt), { addSuffix: true })}
                    </span>
                    {expanded ? <ChevronUp className="w-3.5 h-3.5 opacity-60" /> : <ChevronDown className="w-3.5 h-3.5 opacity-60" />}
                </div>
            </div>
            {expanded && (
                <div className="mt-3 pt-3 border-t border-current/10 space-y-2">
                    {incident.description && (
                        <p className="text-sm opacity-90">{incident.description}</p>
                    )}
                    {incident.affectedServices?.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                            {incident.affectedServices.map(s => (
                                <span key={s} className="text-xs px-2 py-0.5 rounded-full bg-white/50 font-medium">{s}</span>
                            ))}
                        </div>
                    )}
                    <div className="space-y-1.5 mt-2">
                        {[...(incident.updates || [])].reverse().map((upd, i) => (
                            <div key={i} className="text-xs flex gap-2">
                                <span className="opacity-60 shrink-0">{format(new Date(upd.timestamp), 'MMM d, HH:mm')}</span>
                                <span className="opacity-90">{upd.message}</span>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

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

type AdminServiceStatus = 'healthy' | 'degraded' | 'down' | 'unknown';

interface AdminServiceHealth {
    name: string;
    url: string;
    description?: string;
    lastChecked?: number;
    status?: AdminServiceStatus;
    responseTime?: number;
    statusCode?: number;
}

interface AdminStatusData {
    overallStatus: 'operational' | 'partialOutage' | 'majorOutage' | 'unknown';
    summary: { total: number; healthy: number; degraded: number; down: number; unknown: number };
    services: Record<string, AdminServiceHealth>;
    lastUpdated: string | null;
}

const SERVICE_LABELS: Record<string, string> = {
    website: 'EataLyft Website',
    firebase: 'Firebase / Firestore',
    auth: 'Authentication',
    database: 'Database (Supabase)',
    gateway: 'Payment Gateway Layer',
    notchpay: 'Notch Pay',
    mesomb: 'MeSomb (fallback)',
    maps_api: 'Location Services',
    hotel: 'Hotel Booking',
    handyman: 'Handyman Services',
    nanny: 'Nanny & Care',
    agent: 'Agent Fulfillment',
    wallet: 'EataPay Wallet',
    ledger: 'Wallet / Ledger',
    withdrawals: 'Withdrawals',
    bus: 'Bus Ticketing',
    chat: 'Chat / Realtime',
    push: 'Push Notifications',
    hotels_listings: 'Hotels & Listings',
    whatsapp: 'WhatsApp OTP',
    kyc: 'KYC (Didit)',
    s3: 'Storage',
};

const SERVICE_DESCRIPTIONS: Record<string, string> = {
    website: 'Main customer-facing portal',
    firebase: 'Backend database & authentication',
    auth: 'Firebase session auth for all panels',
    database: 'Supabase Postgres — system of record',
    gateway: 'Notch Pay primary → MeSomb fallback routing',
    notchpay: 'Primary gateway: MTN/Orange/cards/wallets',
    mesomb: 'Fallback gateway for mobile money',
    maps_api: 'Location context for active service requests',
    hotel: 'Hotel discovery and reservation service',
    handyman: 'Verified repair and maintenance requests',
    nanny: 'Verified nanny and home-care requests',
    agent: 'Agent delivery and shopping fulfillment',
    wallet: 'XAF wallet and payment ledger',
    ledger: 'Double-entry ledger + nightly reconciliation',
    withdrawals: 'Wallet → MoMo/Orange payouts',
    bus: 'Inter-city trip and ticket booking',
    chat: 'In-app conversations + realtime delivery',
    push: 'Web Push, FCM and Expo push channels',
    hotels_listings: 'Hotel properties + realtor marketplace',
    whatsapp: 'Meta Cloud API OTP + notifications',
    kyc: 'Didit identity verification',
    s3: 'File and media storage',
};

const SERVICE_EMOJI: Record<string, string> = {
    website: '🌐',
    firebase: '🔥',
    auth: '🔐',
    database: '🗄️',
    gateway: '🔀',
    notchpay: '💳',
    mesomb: '📲',
    maps_api: '🗺️',
    rides: '🏎️',
    food: '🍔',
    wallet: '👛',
    ledger: '📒',
    withdrawals: '💸',
    bus: '🚌',
    chat: '💬',
    push: '🔔',
    hotels_listings: '🏨',
    whatsapp: '✅',
    kyc: '🪪',
    s3: '🗂️',
};

const INFRA_SERVICES = ['website', 'firebase', 'auth', 'database', 'maps_api', 's3'];
const APP_SERVICES = ['rides', 'food', 'wallet', 'bus'];
const PAYMENT_SERVICES = ['gateway', 'notchpay', 'mesomb', 'ledger', 'withdrawals'];
const COMMS_SERVICES = ['chat', 'push', 'whatsapp', 'kyc', 'hotels_listings'];

const UPTIME_ENDPOINTS = [
    { path: '/api/health', label: 'Full system health', method: 'GET' },
    { path: '/api/health/rides', label: 'Ride-hailing service', method: 'GET' },
    { path: '/api/health/food', label: 'Food delivery service', method: 'GET' },
    { path: '/api/health/wallet', label: 'Wallet / ledger service', method: 'GET' },
    { path: '/api/health/bus', label: 'Bus ticketing service', method: 'GET' },
    { path: '/api/health/payments', label: 'Payment API health', method: 'GET' },
    { path: '/api/health/dispatch', label: 'Dispatch engine health', method: 'GET' },
    { path: '/api/health/database', label: 'Firebase / Firestore', method: 'GET' },
];

function StatusBadge({
    status,
}: {
    status: 'up' | 'down' | 'degraded' | 'healthy' | 'checking' | 'unknown';
}) {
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
    if (status === 'unknown') {
        return (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 text-xs font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" />
                Unknown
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

function OverallStatusBanner({
    status,
}: {
    status: 'healthy' | 'degraded' | 'down' | 'loading';
}) {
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
                    <p className="font-semibold text-emerald-800 dark:text-emerald-200 text-base">
                        All Systems Operational
                    </p>
                    <p className="text-sm text-emerald-600 dark:text-emerald-400">
                        EataLyft is running at full capacity.
                    </p>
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
                    <p className="font-semibold text-amber-800 dark:text-amber-200 text-base">
                        Partial Service Disruption
                    </p>
                    <p className="text-sm text-amber-600 dark:text-amber-400">
                        Some services may be experiencing issues.
                    </p>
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
                <p className="font-semibold text-red-800 dark:text-red-200 text-base">
                    Major Outage Detected
                </p>
                <p className="text-sm text-red-600 dark:text-red-400">
                    Our team is investigating and working on a fix.
                </p>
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

function ServiceCard({
    svcKey,
    svc,
    loading,
}: {
    svcKey: string;
    svc?: ServiceResult;
    loading: boolean;
}) {
    const status = loading ? 'checking' : (svc?.status ?? 'down');
    return (
        <div className="bg-card border border-border rounded-xl px-5 py-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
                <div className="flex-shrink-0 w-9 h-9 rounded-lg bg-muted flex items-center justify-center text-lg">
                    {SERVICE_EMOJI[svcKey] ?? '⚙️'}
                </div>
                <div className="min-w-0">
                    <p className="font-medium text-foreground text-sm truncate">
                        {SERVICE_LABELS[svcKey]}
                    </p>
                    <p className="text-xs text-muted-foreground hidden sm:block">
                        {SERVICE_DESCRIPTIONS[svcKey]}
                    </p>
                    {svc?.message && status !== 'up' && (
                        <p className={`text-xs mt-0.5 truncate ${status === 'down' ? 'text-red-500' : 'text-amber-600'}`}>{svc.message}</p>
                    )}
                </div>
            </div>
            <div className="flex-shrink-0 flex items-center gap-3">
                {svc?.latencyMs !== undefined && status === 'up' && (
                    <span className="text-xs text-muted-foreground hidden sm:block">
                        {formatLatency(svc.latencyMs)}
                    </span>
                )}
                <StatusBadge status={status as any} />
            </div>
        </div>
    );
}

function AdminServiceRow({ service }: { service: AdminServiceHealth }) {
    const status = service.status ?? 'unknown';
    return (
        <div className="bg-card border border-border rounded-xl px-5 py-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
                <div className="flex-shrink-0 w-9 h-9 rounded-lg bg-muted flex items-center justify-center text-lg">
                    ⚙️
                </div>
                <div className="min-w-0">
                    <p className="font-medium text-foreground text-sm truncate">{service.name}</p>
                    {service.description && (
                        <p className="text-xs text-muted-foreground hidden sm:block">
                            {service.description}
                        </p>
                    )}
                    {service.lastChecked && (
                        <p className="text-xs text-muted-foreground mt-0.5">
                            Last checked{' '}
                            {formatDistanceToNow(new Date(service.lastChecked), { addSuffix: true })}
                        </p>
                    )}
                </div>
            </div>
            <div className="flex-shrink-0 flex items-center gap-3">
                {service.responseTime !== undefined && status !== 'unknown' && (
                    <span className="text-xs text-muted-foreground hidden sm:block">
                        {service.responseTime}ms
                    </span>
                )}
                <StatusBadge status={status as any} />
            </div>
        </div>
    );
}

export default function StatusPage() {
    const [report, setReport] = useState<HealthReport | null>(null);
    const [adminStatus, setAdminStatus] = useState<AdminStatusData | null>(null);
    const [incidents, setIncidents] = useState<Incident[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [lastChecked, setLastChecked] = useState<Date | null>(null);
    const [countdown, setCountdown] = useState(60);

    const fetchAll = useCallback(async (isManual = false) => {
        if (isManual) setRefreshing(true);
        try {
            const [healthRes, statusRes, incidentsRes] = await Promise.allSettled([
                fetch('/api/health', { cache: 'no-store' }),
                fetch('/api/status', { cache: 'no-store' }),
                fetch('/api/public/incidents', { cache: 'no-store' }),
            ]);

            if (healthRes.status === 'fulfilled' && healthRes.value.ok) {
                const data: HealthReport = await healthRes.value.json();
                setReport(data);
            }

            if (statusRes.status === 'fulfilled' && statusRes.value.ok) {
                const data: AdminStatusData = await statusRes.value.json();
                setAdminStatus(data);
            }

            if (incidentsRes.status === 'fulfilled' && incidentsRes.value.ok) {
                const data = await incidentsRes.value.json();
                setIncidents(data.incidents || []);
            }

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
        fetchAll();
        const interval = setInterval(() => fetchAll(), 60_000);
        return () => clearInterval(interval);
    }, [fetchAll]);

    useEffect(() => {
        const tick = setInterval(() => setCountdown((c) => (c > 0 ? c - 1 : 0)), 1000);
        return () => clearInterval(tick);
    }, []);

    const services = report?.services ?? {};
    const upCount = Object.values(services).filter((s) => s.status === 'up').length;
    const totalCount = Object.keys(services).length;

    const adminServices = adminStatus?.services ?? {};
    const inactiveFrontendServices = new Set(['rides', 'food', 'driver_rides', 'driver_food_delivery', 'driver_parcel_delivery']);
    const adminServiceEntries = Object.entries(adminServices).filter(([key]) => !inactiveFrontendServices.has(key)).sort(([, a], [, b]) => {
        const order: Record<string, number> = { down: 0, degraded: 1, unknown: 2, healthy: 3 };
        return (order[a.status ?? 'unknown'] ?? 2) - (order[b.status ?? 'unknown'] ?? 2);
    });

    return (
        <div className="min-h-screen bg-background">
            <header className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-10">
                <div className="max-w-3xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <img src="/favicon.png" alt="EataLyft" className="w-8 h-8 rounded-lg" />
                        <div>
                            <h1 className="font-bold text-foreground text-sm sm:text-base">
                                EataLyft Status
                            </h1>
                            <p className="text-xs text-muted-foreground hidden sm:block">
                                System health dashboard
                            </p>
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
                            onClick={() => fetchAll(true)}
                            disabled={refreshing}
                            className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors border border-border rounded-lg px-3 py-1.5 bg-background hover:bg-muted disabled:opacity-50"
                        >
                            {refreshing ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                                <RefreshCw className="w-3.5 h-3.5" />
                            )}
                            Refresh
                        </button>
                    </div>
                </div>
            </header>

            <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
                <OverallStatusBanner status={loading ? 'loading' : report?.status ?? 'down'} />

                {incidents.length > 0 && (
                    <div className="space-y-2">
                        <div className="flex items-center gap-2 mb-3">
                            <Siren className="w-4 h-4 text-red-500" />
                            <h2 className="font-bold text-foreground text-sm uppercase tracking-wide">
                                Active Incidents
                            </h2>
                            <span className="text-xs bg-red-100 text-red-700 border border-red-200 rounded-full px-2 py-0.5 font-semibold">
                                {incidents.filter(i => i.status !== 'resolved').length} active
                            </span>
                        </div>
                        {incidents.map(incident => (
                            <IncidentItem key={incident.id} incident={incident} />
                        ))}
                    </div>
                )}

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
                            <span className="text-muted-foreground font-normal text-sm">
                                {' '}/ {loading ? '—' : totalCount}
                            </span>
                        </p>
                    </div>
                    <div className="bg-card border border-border rounded-xl p-4 col-span-2 sm:col-span-1">
                        <p className="text-xs text-muted-foreground mb-1">Last Checked</p>
                        <p className="font-bold text-foreground text-sm">
                            {lastChecked
                                ? lastChecked.toLocaleTimeString([], {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                      second: '2-digit',
                                  })
                                : '—'}
                        </p>
                    </div>
                </div>

                <section>
                    <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest mb-3">
                        Infrastructure
                    </h2>
                    <div className="space-y-3">
                        {INFRA_SERVICES.map((key) => (
                            <ServiceCard
                                key={key}
                                svcKey={key}
                                svc={services[key]}
                                loading={loading}
                            />
                        ))}
                    </div>
                </section>

                <section>
                    <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest mb-3">
                        Application Services
                    </h2>
                    <div className="space-y-3">
                        {APP_SERVICES.map((key) => (
                            <ServiceCard
                                key={key}
                                svcKey={key}
                                svc={services[key]}
                                loading={loading}
                            />
                        ))}
                    </div>
                </section>

                <section>
                    <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest mb-3">
                        Payments & Money
                    </h2>
                    <div className="space-y-3">
                        {PAYMENT_SERVICES.map((key) => (
                            <ServiceCard
                                key={key}
                                svcKey={key}
                                svc={services[key]}
                                loading={loading}
                            />
                        ))}
                    </div>
                </section>

                <section>
                    <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest mb-3">
                        Comms & Marketplace
                    </h2>
                    <div className="space-y-3">
                        {COMMS_SERVICES.map((key) => (
                            <ServiceCard
                                key={key}
                                svcKey={key}
                                svc={services[key]}
                                loading={loading}
                            />
                        ))}
                    </div>
                </section>

                {adminServiceEntries.length > 0 && (
                    <section>
                        <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest mb-3">
                            Monitored Services
                        </h2>
                        <div className="space-y-3">
                            {adminServiceEntries.map(([id, service]) => (
                                <AdminServiceRow key={id} service={service} />
                            ))}
                        </div>
                        {adminStatus?.lastUpdated && (
                            <p className="text-xs text-muted-foreground mt-2 px-1">
                                Last pinged{' '}
                                {formatDistanceToNow(new Date(adminStatus.lastUpdated), {
                                    addSuffix: true,
                                })}
                            </p>
                        )}
                    </section>
                )}

                <section className="bg-card border border-border rounded-xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-border">
                        <h2 className="font-semibold text-foreground text-sm">
                            UptimeRobot Monitor Endpoints
                        </h2>
                        <p className="text-xs text-muted-foreground mt-0.5">
                            Add these to UptimeRobot with a 1-minute check interval. Expect HTTP 200.
                        </p>
                    </div>
                    <div className="divide-y divide-border">
                        {UPTIME_ENDPOINTS.map(({ path, label, method }) => (
                            <div
                                key={path}
                                className="px-5 py-3 flex items-center justify-between gap-4 flex-wrap"
                            >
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
