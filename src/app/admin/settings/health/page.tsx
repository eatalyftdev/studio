'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, serverTimestamp } from 'firebase/firestore';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import {
    Activity,
    CheckCircle2,
    XCircle,
    AlertTriangle,
    Loader2,
    RefreshCw,
    Plus,
    Trash2,
    ShieldCheck,
    Server,
    Globe,
    Zap,
    Clock,
    Save,
    Radio,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatDistanceToNow } from 'date-fns';
import LoadingSpinner from '@/components/loading-spinner';

type ServiceHealth = {
    name: string;
    url: string;
    description?: string;
    lastChecked?: number;
    status?: 'healthy' | 'degraded' | 'down' | 'unknown';
    responseTime?: number;
    statusCode?: number;
};

type HealthConfig = {
    services: Record<string, ServiceHealth>;
    updatedAt?: any;
};

const DEFAULT_SERVICES: Record<string, ServiceHealth> = {
    'api-gateway': {
        name: 'API Gateway',
        url: '',
        description: 'Main Next.js API server',
    },
    'payment-service': {
        name: 'Payment Service',
        url: 'https://eatapay.eatalyft.cm/api/payments/status',
        description: 'MeSomb payment microservice',
    },
    'websocket': {
        name: 'WebSocket Engine',
        url: '',
        description: 'Real-time Socket.IO server',
    },
    'auth-service': {
        name: 'Auth Service',
        url: 'https://identitytoolkit.googleapis.com',
        description: 'Firebase Authentication',
    },
};

type StatusInfo = {
    icon: React.ElementType;
    label: string;
    className: string;
    dot: string;
};

const STATUS_META: Record<string, StatusInfo> = {
    healthy: { icon: CheckCircle2, label: 'Healthy', className: 'text-emerald-500 bg-emerald-500/10', dot: 'bg-emerald-500' },
    degraded: { icon: AlertTriangle, label: 'Degraded', className: 'text-amber-500 bg-amber-500/10', dot: 'bg-amber-500 animate-pulse' },
    down: { icon: XCircle, label: 'Down', className: 'text-destructive bg-destructive/10', dot: 'bg-destructive animate-pulse' },
    unknown: { icon: Radio, label: 'Unknown', className: 'text-muted-foreground bg-secondary', dot: 'bg-muted-foreground opacity-40' },
};

function ServiceRow({
    id,
    service,
    onCheck,
    onUpdate,
    onDelete,
    checking,
}: {
    id: string;
    service: ServiceHealth;
    onCheck: (id: string) => Promise<void>;
    onUpdate: (id: string, updates: Partial<ServiceHealth>) => void;
    onDelete: (id: string) => void;
    checking: boolean;
}) {
    const [editing, setEditing] = useState(false);
    const [localUrl, setLocalUrl] = useState(service.url);
    const [localName, setLocalName] = useState(service.name);
    const [localDesc, setLocalDesc] = useState(service.description || '');

    const status = service.status || 'unknown';
    const meta = STATUS_META[status] ?? STATUS_META.unknown;
    const StatusIcon = meta.icon;

    const handleSave = () => {
        onUpdate(id, { name: localName, url: localUrl, description: localDesc });
        setEditing(false);
    };

    return (
        <div className={cn(
            "p-6 rounded-[2rem] border transition-all duration-300",
            status === 'healthy' ? "border-emerald-500/20 bg-emerald-500/5" :
            status === 'degraded' ? "border-amber-500/20 bg-amber-500/5" :
            status === 'down' ? "border-destructive/20 bg-destructive/5" :
            "border-border/30 bg-secondary/20"
        )}>
            <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-4 flex-1 min-w-0">
                    <div className="mt-1 shrink-0 relative">
                        <div className={cn("size-2.5 rounded-full", meta.dot)} />
                    </div>
                    <div className="flex-1 min-w-0 space-y-1">
                        {editing ? (
                            <div className="space-y-3">
                                <Input
                                    value={localName}
                                    onChange={e => setLocalName(e.target.value)}
                                    placeholder="Service name..."
                                    className="h-10 bg-background border-border/40 rounded-xl text-[11px] font-black"
                                />
                                <Input
                                    value={localUrl}
                                    onChange={e => setLocalUrl(e.target.value)}
                                    placeholder="https://your-service.com/health"
                                    className="h-10 bg-background border-border/40 rounded-xl font-mono text-[11px]"
                                />
                                <Input
                                    value={localDesc}
                                    onChange={e => setLocalDesc(e.target.value)}
                                    placeholder="Description..."
                                    className="h-9 bg-background border-border/40 rounded-xl text-[11px]"
                                />
                            </div>
                        ) : (
                            <>
                                <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-black text-[13px] uppercase tracking-tight">{service.name}</span>
                                    <div className={cn("flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[8px] font-black uppercase tracking-widest", meta.className)}>
                                        <StatusIcon className="size-3" />
                                        {meta.label}
                                    </div>
                                    {service.responseTime !== undefined && (
                                        <span className="text-[9px] font-bold text-muted-foreground opacity-50">
                                            {service.responseTime}ms
                                        </span>
                                    )}
                                </div>
                                <p className="font-mono text-[10px] text-muted-foreground opacity-60 truncate">{service.url || 'No URL configured'}</p>
                                {service.description && (
                                    <p className="text-[10px] text-muted-foreground opacity-50">{service.description}</p>
                                )}
                                {service.lastChecked && (
                                    <p className="text-[9px] text-muted-foreground opacity-40 flex items-center gap-1">
                                        <Clock className="size-2.5" />
                                        Checked {formatDistanceToNow(service.lastChecked, { addSuffix: true })}
                                    </p>
                                )}
                            </>
                        )}
                    </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                    {editing ? (
                        <>
                            <button
                                type="button"
                                onClick={handleSave}
                                className="h-8 px-3 rounded-xl text-[9px] font-black uppercase tracking-widest bg-primary text-white hover:bg-red-600 transition-colors flex items-center gap-1.5"
                            >
                                <Save className="size-3" /> Save
                            </button>
                            <button
                                type="button"
                                onClick={() => setEditing(false)}
                                className="h-8 px-3 rounded-xl text-[9px] font-black uppercase tracking-widest bg-secondary text-foreground hover:bg-secondary/80 transition-colors"
                            >
                                Cancel
                            </button>
                        </>
                    ) : (
                        <>
                            <button
                                type="button"
                                onClick={() => onCheck(id)}
                                disabled={checking}
                                className="h-8 px-3 rounded-xl text-[9px] font-black uppercase tracking-widest bg-secondary hover:bg-secondary/80 text-foreground transition-colors flex items-center gap-1.5 disabled:opacity-40"
                            >
                                {checking ? <Loader2 className="size-3 animate-spin" /> : <Zap className="size-3" />}
                                Ping
                            </button>
                            <button
                                type="button"
                                onClick={() => setEditing(true)}
                                className="h-8 px-3 rounded-xl text-[9px] font-black uppercase tracking-widest bg-secondary hover:bg-secondary/80 text-foreground transition-colors"
                            >
                                Edit
                            </button>
                            <button
                                type="button"
                                onClick={() => onDelete(id)}
                                className="h-8 w-8 rounded-xl text-destructive hover:bg-destructive/10 transition-colors flex items-center justify-center"
                            >
                                <Trash2 className="size-3.5" />
                            </button>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}

export default function SystemHealthPage() {
    const { toast } = useToast();
    const firestore = useFirestore();
    const [checkingId, setCheckingId] = useState<string | null>(null);
    const [checkingAll, setCheckingAll] = useState(false);
    const [showAddForm, setShowAddForm] = useState(false);
    const [newService, setNewService] = useState({ name: '', url: '', description: '' });
    const [services, setServices] = useState<Record<string, ServiceHealth>>(DEFAULT_SERVICES);

    const configRef = useMemoFirebase(() => {
        if (!firestore) return null;
        return doc(firestore, 'system/settings/health_checks', 'services');
    }, [firestore]);

    const { data: config, isLoading } = useDoc<HealthConfig>(configRef);

    useEffect(() => {
        if (config?.services) {
            setServices({ ...DEFAULT_SERVICES, ...config.services });
        }
    }, [config]);

    const persistServices = useCallback((updated: Record<string, ServiceHealth>) => {
        if (!configRef) return;
        setDocumentNonBlocking(configRef, { services: updated, updatedAt: serverTimestamp() }, { merge: true });
    }, [configRef]);

    const checkService = useCallback(async (id: string) => {
        const svc = services[id];
        if (!svc?.url) {
            toast({ variant: 'destructive', title: 'No URL', description: 'Configure a health check URL for this service.' });
            return;
        }
        setCheckingId(id);
        try {
            const res = await fetch(`/api/admin/health-check?url=${encodeURIComponent(svc.url)}`);
            const data = await res.json();
            const updated: Record<string, ServiceHealth> = {
                ...services,
                [id]: {
                    ...services[id],
                    lastChecked: Date.now(),
                    responseTime: data.responseTime,
                    statusCode: data.status,
                    status: (data.healthy ? 'healthy' : data.degraded ? 'degraded' : 'down') as ServiceHealth['status'],
                },
            };
            setServices(updated);
            persistServices(updated);
            toast({
                title: data.healthy ? 'Service Healthy' : 'Service Issue',
                description: `${svc.name}: ${data.statusText} (${data.responseTime}ms)`,
            });
        } catch (e: any) {
            const updated = {
                ...services,
                [id]: { ...services[id], lastChecked: Date.now(), status: 'down' as const, responseTime: 0 },
            };
            setServices(updated);
            persistServices(updated);
            toast({ variant: 'destructive', title: 'Check Failed', description: e.message });
        } finally {
            setCheckingId(null);
        }
    }, [services, persistServices, toast]);

    const checkAll = async () => {
        setCheckingAll(true);
        const serviceIds = Object.keys(services).filter(id => services[id].url);
        await Promise.all(serviceIds.map(id => checkService(id)));
        setCheckingAll(false);
        toast({ title: 'Health Check Complete', description: `Checked ${serviceIds.length} services.` });
    };

    const updateService = (id: string, updates: Partial<ServiceHealth>) => {
        const updated = { ...services, [id]: { ...services[id], ...updates } };
        setServices(updated);
        persistServices(updated);
        toast({ title: 'Service Updated', description: `${services[id].name} configuration saved.` });
    };

    const deleteService = (id: string) => {
        const updated = { ...services };
        delete updated[id];
        setServices(updated);
        persistServices(updated);
        toast({ title: 'Service Removed', description: `${services[id].name} removed from health check.` });
    };

    const addService = () => {
        if (!newService.name || !newService.url) {
            toast({ variant: 'destructive', title: 'Required Fields', description: 'Name and URL are required.' });
            return;
        }
        const id = newService.name.toLowerCase().replace(/\s+/g, '-');
        const updated = {
            ...services,
            [id]: { ...newService, status: 'unknown' as const },
        };
        setServices(updated);
        persistServices(updated);
        setNewService({ name: '', url: '', description: '' });
        setShowAddForm(false);
        toast({ title: 'Service Added', description: `${newService.name} added to health check registry.` });
    };

    const stats = Object.values(services);
    const healthyCount = stats.filter(s => s.status === 'healthy').length;
    const downCount = stats.filter(s => s.status === 'down').length;
    const degradedCount = stats.filter(s => s.status === 'degraded').length;

    if (isLoading) return <LoadingSpinner />;

    return (
        <div className="w-full space-y-10 animate-in fade-in duration-1000 p-6 md:p-10">
            <header className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                <div>
                    <h2 className="text-4xl font-black tracking-tighter uppercase text-foreground leading-none">System Health</h2>
                    <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-3 opacity-60">Real-time service monitoring and status dashboard</p>
                </div>
                <div className="flex items-center gap-3 flex-wrap">
                    <Button onClick={() => setShowAddForm(true)} variant="outline" className="h-12 px-5 rounded-2xl font-black uppercase tracking-widest text-[10px] gap-2">
                        <Plus className="size-4" />
                        Add Service
                    </Button>
                    <Button onClick={checkAll} disabled={checkingAll} className="h-12 px-6 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/20 gap-2">
                        {checkingAll ? <Loader2 className="animate-spin size-4" /> : <RefreshCw className="size-4" />}
                        Check All
                    </Button>
                </div>
            </header>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                    { label: 'Total Services', value: stats.length, color: 'text-foreground', bg: 'bg-secondary/30' },
                    { label: 'Healthy', value: healthyCount, color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
                    { label: 'Degraded', value: degradedCount, color: 'text-amber-500', bg: 'bg-amber-500/10' },
                    { label: 'Down', value: downCount, color: 'text-destructive', bg: 'bg-destructive/10' },
                ].map(stat => (
                    <div key={stat.label} className={cn("rounded-[2rem] p-6 text-center border border-transparent", stat.bg)}>
                        <div className={cn("text-4xl font-black tracking-tighter", stat.color)}>{stat.value}</div>
                        <div className="text-[9px] font-black uppercase tracking-widest text-muted-foreground opacity-60 mt-1">{stat.label}</div>
                    </div>
                ))}
            </div>

            {showAddForm && (
                <Card className="border-none shadow-lg bg-card rounded-[2.5rem] overflow-hidden">
                    <CardHeader className="bg-primary/5 border-b border-border/10 p-8">
                        <CardTitle className="text-lg font-black uppercase tracking-tight flex items-center gap-3">
                            <Plus className="size-5 text-primary" /> Add Service Monitor
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="p-8 space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <label className="text-[10px] font-black uppercase tracking-widest opacity-60">Service Name</label>
                                <Input
                                    value={newService.name}
                                    onChange={e => setNewService(p => ({ ...p, name: e.target.value }))}
                                    placeholder="My API Service"
                                    className="h-12 bg-secondary/50 border-none rounded-2xl text-[11px] shadow-inner"
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-black uppercase tracking-widest opacity-60">Health Check URL</label>
                                <Input
                                    value={newService.url}
                                    onChange={e => setNewService(p => ({ ...p, url: e.target.value }))}
                                    placeholder="https://api.example.com/health"
                                    className="h-12 bg-secondary/50 border-none rounded-2xl font-mono text-[11px] shadow-inner"
                                />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] font-black uppercase tracking-widest opacity-60">Description (optional)</label>
                            <Input
                                value={newService.description}
                                onChange={e => setNewService(p => ({ ...p, description: e.target.value }))}
                                placeholder="What does this service do?"
                                className="h-12 bg-secondary/50 border-none rounded-2xl text-[11px] shadow-inner"
                            />
                        </div>
                        <div className="flex gap-3 pt-2">
                            <Button onClick={addService} className="h-12 px-8 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/20 gap-2">
                                <Plus className="size-4" /> Add Service
                            </Button>
                            <Button variant="outline" onClick={() => setShowAddForm(false)} className="h-12 px-6 rounded-2xl font-black uppercase tracking-widest text-[10px]">
                                Cancel
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            )}

            <div className="space-y-4">
                {Object.entries(services).map(([id, service]) => (
                    <ServiceRow
                        key={id}
                        id={id}
                        service={service}
                        onCheck={checkService}
                        onUpdate={updateService}
                        onDelete={deleteService}
                        checking={checkingId === id}
                    />
                ))}
            </div>

            <div className="p-10 rounded-[3.5rem] bg-secondary/30 border border-border/50 text-center space-y-6 shadow-inner">
                <div className="size-16 rounded-3xl bg-background mx-auto flex items-center justify-center border border-border shadow-sm text-primary">
                    <ShieldCheck size={32} />
                </div>
                <div className="space-y-2">
                    <h4 className="text-lg font-black uppercase tracking-tighter">Live Health Monitoring</h4>
                    <p className="text-[10px] text-muted-foreground font-medium px-10 leading-relaxed uppercase tracking-widest opacity-60">
                        Health check results are persisted in Firestore. Use "Check All" for a full sweep. Individual pings are routed through the server-side proxy to avoid CORS issues.
                    </p>
                </div>
            </div>
        </div>
    );
}
