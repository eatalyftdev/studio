'use client';

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, serverTimestamp } from 'firebase/firestore';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import {
    CreditCard,
    MapPin,
    Mail,
    MessageSquare,
    Cloud,
    Zap,
    Activity,
    CheckCircle2,
    XCircle,
    Save,
    Loader2,
    Eye,
    EyeOff,
    RefreshCw,
    AlertTriangle,
    ShieldCheck,
    Link as LinkIcon,
    Key,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import LoadingSpinner from '@/components/loading-spinner';

type ServiceStatus = 'connected' | 'failed' | 'unknown';

type ServiceConfig = {
    enabled: boolean;
    apiKey?: string;
    webhookUrl?: string;
    endpoint?: string;
    accountSid?: string;
    authToken?: string;
    fromNumber?: string;
    domain?: string;
    region?: string;
    bucket?: string;
    accessKeyId?: string;
    secretAccessKey?: string;
    mapId?: string;
};

type IntegrationsConfig = {
    payments?: ServiceConfig;
    maps?: ServiceConfig;
    email?: ServiceConfig;
    sms?: ServiceConfig;
    storage?: ServiceConfig;
    updatedAt?: any;
};

const SERVICES = [
    {
        id: 'payments',
        name: 'Flutterwave',
        sub: 'Payment Gateway',
        icon: CreditCard,
        color: 'text-amber-500',
        bg: 'bg-amber-500/10',
        hoverBg: 'group-hover:bg-amber-500',
        fields: [
            { key: 'apiKey', label: 'Public API Key', sensitive: true, placeholder: 'FLWPUBK_...' },
            { key: 'webhookUrl', label: 'Webhook URL', sensitive: false, placeholder: 'https://...' },
            { key: 'endpoint', label: 'API Endpoint', sensitive: false, placeholder: 'https://api.flutterwave.com/v3' },
        ],
    },
    {
        id: 'maps',
        name: 'Google Maps',
        sub: 'Geospatial Protocol',
        icon: MapPin,
        color: 'text-blue-500',
        bg: 'bg-blue-500/10',
        hoverBg: 'group-hover:bg-blue-500',
        fields: [
            { key: 'apiKey', label: 'Maps API Key', sensitive: true, placeholder: 'AIzaSy...' },
            { key: 'mapId', label: 'Map ID (optional)', sensitive: false, placeholder: 'map-id' },
        ],
    },
    {
        id: 'email',
        name: 'Mailgun',
        sub: 'Email Service Provider',
        icon: Mail,
        color: 'text-emerald-500',
        bg: 'bg-emerald-500/10',
        hoverBg: 'group-hover:bg-emerald-500',
        fields: [
            { key: 'apiKey', label: 'Mailgun API Key', sensitive: true, placeholder: 'key-...' },
            { key: 'domain', label: 'Mailgun Domain', sensitive: false, placeholder: 'mg.yourdomain.com' },
            { key: 'endpoint', label: 'API Endpoint', sensitive: false, placeholder: 'https://api.eu.mailgun.net' },
        ],
    },
    {
        id: 'sms',
        name: 'Twilio',
        sub: 'WhatsApp & SMS Gateway',
        icon: MessageSquare,
        color: 'text-red-500',
        bg: 'bg-red-500/10',
        hoverBg: 'group-hover:bg-red-500',
        fields: [
            { key: 'accountSid', label: 'Account SID', sensitive: true, placeholder: 'AC...' },
            { key: 'authToken', label: 'Auth Token', sensitive: true, placeholder: '...' },
            { key: 'fromNumber', label: 'WhatsApp From Number', sensitive: false, placeholder: 'whatsapp:+1...' },
        ],
    },
    {
        id: 'storage',
        name: 'AWS S3',
        sub: 'Object Storage Service',
        icon: Cloud,
        color: 'text-orange-500',
        bg: 'bg-orange-500/10',
        hoverBg: 'group-hover:bg-orange-500',
        fields: [
            { key: 'accessKeyId', label: 'Access Key ID', sensitive: true, placeholder: 'AKIA...' },
            { key: 'secretAccessKey', label: 'Secret Access Key', sensitive: true, placeholder: '...' },
            { key: 'bucket', label: 'Bucket Name', sensitive: false, placeholder: 'my-bucket' },
            { key: 'region', label: 'Region', sensitive: false, placeholder: 'us-east-1' },
        ],
    },
];

function ServiceCard({
    service,
    config,
    onSave,
    onTest,
    testingId,
    testResults,
}: {
    service: (typeof SERVICES)[0];
    config: ServiceConfig;
    onSave: (id: string, updates: Partial<ServiceConfig>) => Promise<void>;
    onTest: (id: string, endpoint?: string) => Promise<void>;
    testingId: string | null;
    testResults: Record<string, ServiceStatus>;
}) {
    const Icon = service.icon;
    const [local, setLocal] = useState<ServiceConfig>(config);
    const [revealed, setRevealed] = useState<Record<string, boolean>>({});
    const [saving, setSaving] = useState(false);

    useEffect(() => { setLocal(config); }, [config]);

    const handleSave = async () => {
        setSaving(true);
        await onSave(service.id, local);
        setSaving(false);
    };

    const status = testResults[service.id] ?? 'unknown';

    return (
        <Card className="border-none shadow-sm bg-card rounded-[3rem] overflow-hidden group">
            <CardHeader className="bg-secondary/30 border-b border-border/10 p-8 flex flex-row items-center justify-between">
                <div className="flex items-center gap-5">
                    <div className={cn(
                        "size-14 rounded-[1.5rem] flex items-center justify-center border border-border/50 shadow-sm transition-all duration-500",
                        service.bg, service.color, `${service.hoverBg} group-hover:text-white group-hover:border-transparent`
                    )}>
                        <Icon size={26} />
                    </div>
                    <div>
                        <CardTitle className="text-lg font-black uppercase tracking-tight">{service.name}</CardTitle>
                        <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1 opacity-60">{service.sub}</CardDescription>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <div className={cn(
                        "flex items-center gap-2 px-3 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-widest",
                        status === 'connected' ? "bg-emerald-500/10 text-emerald-500" :
                        status === 'failed' ? "bg-destructive/10 text-destructive" :
                        "bg-secondary text-muted-foreground opacity-60"
                    )}>
                        {status === 'connected' ? <CheckCircle2 className="size-3" /> : status === 'failed' ? <XCircle className="size-3" /> : <Activity className="size-3" />}
                        {status === 'connected' ? 'Connected' : status === 'failed' ? 'Failed' : 'Unknown'}
                    </div>
                    <div className="flex items-center gap-2 bg-background/50 px-4 py-2.5 rounded-2xl border border-border/50 shadow-inner">
                        <span className={cn("text-[9px] font-black uppercase tracking-widest", local.enabled ? "text-primary" : "text-muted-foreground opacity-40")}>
                            {local.enabled ? 'ACTIVE' : 'PASSIVE'}
                        </span>
                        <Switch checked={local.enabled} onCheckedChange={v => setLocal(p => ({ ...p, enabled: v }))} />
                    </div>
                </div>
            </CardHeader>
            <CardContent className="p-8 space-y-5">
                {service.fields.map(field => (
                    <div key={field.key} className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1 flex items-center gap-2">
                            {field.sensitive && <Key className="size-3 text-primary" />}
                            {field.label}
                        </label>
                        <div className="relative group/input">
                            <Input
                                type={field.sensitive && !revealed[field.key] ? 'password' : 'text'}
                                value={(local as any)[field.key] || ''}
                                onChange={e => setLocal(p => ({ ...p, [field.key]: e.target.value }))}
                                placeholder={field.placeholder}
                                className="h-12 bg-secondary/50 border-none rounded-2xl font-mono text-[11px] shadow-inner pr-12"
                            />
                            {field.sensitive && (
                                <button
                                    type="button"
                                    onClick={() => setRevealed(p => ({ ...p, [field.key]: !p[field.key] }))}
                                    className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary transition-colors"
                                >
                                    {revealed[field.key] ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                                </button>
                            )}
                        </div>
                    </div>
                ))}

                <div className="flex items-center gap-3 pt-4">
                    <Button
                        onClick={handleSave}
                        disabled={saving}
                        className="flex-1 h-12 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/20 gap-2"
                    >
                        {saving ? <Loader2 className="animate-spin size-4" /> : <Save className="size-4" />}
                        Save Configuration
                    </Button>
                    <Button
                        variant="outline"
                        onClick={() => onTest(service.id, (local as any).endpoint || (local as any).webhookUrl)}
                        disabled={testingId === service.id}
                        className="h-12 px-6 rounded-2xl font-black uppercase tracking-widest text-[10px] gap-2"
                    >
                        {testingId === service.id ? <Loader2 className="animate-spin size-4" /> : <Zap className="size-4" />}
                        Test
                    </Button>
                </div>
            </CardContent>
        </Card>
    );
}

export default function IntegrationsPage() {
    const { toast } = useToast();
    const firestore = useFirestore();
    const [testingId, setTestingId] = useState<string | null>(null);
    const [testResults, setTestResults] = useState<Record<string, ServiceStatus>>({});

    const configRef = useMemoFirebase(() => {
        if (!firestore) return null;
        return doc(firestore, 'system/settings/integrations', 'config');
    }, [firestore]);

    const { data: config, isLoading } = useDoc<IntegrationsConfig>(configRef);

    const getServiceConfig = (id: string): ServiceConfig => {
        return (config as any)?.[id] || { enabled: false };
    };

    const handleSave = async (id: string, updates: Partial<ServiceConfig>) => {
        if (!configRef) return;
        try {
            setDocumentNonBlocking(configRef, {
                [id]: updates,
                updatedAt: serverTimestamp(),
            }, { merge: true });
            toast({ title: `${id} Updated`, description: 'Integration configuration saved.' });
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Save Failed', description: e.message });
        }
    };

    const handleTest = async (id: string, endpoint?: string) => {
        setTestingId(id);
        try {
            if (!endpoint) {
                setTestResults(p => ({ ...p, [id]: 'unknown' }));
                toast({ title: 'No Endpoint', description: 'Configure an endpoint URL to test the connection.' });
                return;
            }
            const res = await fetch(`/api/admin/health-check?url=${encodeURIComponent(endpoint)}`);
            const data = await res.json();
            if (data.healthy) {
                setTestResults(p => ({ ...p, [id]: 'connected' }));
                toast({ title: 'Connection Successful', description: `${id} responded in ${data.responseTime}ms.` });
            } else {
                setTestResults(p => ({ ...p, [id]: 'failed' }));
                toast({ variant: 'destructive', title: 'Connection Failed', description: data.statusText || 'Service unreachable.' });
            }
        } catch (e: any) {
            setTestResults(p => ({ ...p, [id]: 'failed' }));
            toast({ variant: 'destructive', title: 'Test Failed', description: e.message });
        } finally {
            setTestingId(null);
        }
    };

    if (isLoading) return <LoadingSpinner />;

    return (
        <div className="w-full space-y-10 animate-in fade-in duration-1000 p-6 md:p-10">
            <header className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                <div>
                    <h2 className="text-4xl font-black tracking-tighter uppercase text-foreground leading-none">Integrations Manager</h2>
                    <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-3 opacity-60">External service connections and API management</p>
                </div>
                <Badge variant="outline" className="h-12 px-5 rounded-2xl font-black text-[9px] uppercase tracking-[0.3em] bg-background border-primary/20 text-primary animate-pulse">
                    <Activity className="size-3.5 mr-2" /> Live Service Registry
                </Badge>
            </header>

            <div className="p-5 rounded-[1.5rem] bg-blue-500/5 border border-blue-500/20 flex items-start gap-4">
                <AlertTriangle className="size-5 text-blue-500 shrink-0 mt-0.5" />
                <p className="text-[10px] font-bold text-muted-foreground leading-relaxed uppercase tracking-widest opacity-70">
                    Integration credentials are stored securely in Firestore. For highest security, system-critical keys (Firebase, MeSomb) are managed via server environment variables in the Env Manager.
                </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {SERVICES.map(service => (
                    <ServiceCard
                        key={service.id}
                        service={service}
                        config={getServiceConfig(service.id)}
                        onSave={handleSave}
                        onTest={handleTest}
                        testingId={testingId}
                        testResults={testResults}
                    />
                ))}
            </div>

            <div className="p-10 rounded-[3.5rem] bg-secondary/30 border border-border/50 text-center space-y-6 shadow-inner">
                <div className="size-16 rounded-3xl bg-background mx-auto flex items-center justify-center border border-border shadow-sm text-primary">
                    <ShieldCheck size={32} />
                </div>
                <div className="space-y-2">
                    <h4 className="text-lg font-black uppercase tracking-tighter">Secure Integration Layer</h4>
                    <p className="text-[10px] text-muted-foreground font-medium px-10 leading-relaxed uppercase tracking-widest opacity-60">
                        All integration configurations are end-to-end encrypted in transit. API keys are masked in the UI and stored in admin-only Firestore paths.
                    </p>
                </div>
            </div>
        </div>
    );
}
