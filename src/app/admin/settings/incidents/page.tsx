'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { apiClient } from '@/lib/api-client';
import {
    AlertTriangle,
    AlertOctagon,
    CheckCircle2,
    Clock,
    Plus,
    Trash2,
    ChevronDown,
    ChevronUp,
    Send,
    Siren,
    Loader2,
    RefreshCw,
    Shield,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatDistanceToNow, format } from 'date-fns';

type IncidentStatus = 'investigating' | 'identified' | 'monitoring' | 'resolved';
type IncidentImpact = 'none' | 'minor' | 'major' | 'critical';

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
    impact: IncidentImpact;
    affectedServices: string[];
    updates: IncidentUpdate[];
    createdAt: number;
    updatedAt: number;
    resolvedAt?: number;
}

const STATUS_CONFIG: Record<IncidentStatus, { label: string; icon: React.ElementType; class: string; badge: string }> = {
    investigating: { label: 'Investigating', icon: AlertOctagon, class: 'text-red-600', badge: 'bg-red-100 text-red-700 border-red-200' },
    identified: { label: 'Identified', icon: AlertTriangle, class: 'text-amber-600', badge: 'bg-amber-100 text-amber-700 border-amber-200' },
    monitoring: { label: 'Monitoring', icon: Clock, class: 'text-blue-600', badge: 'bg-blue-100 text-blue-700 border-blue-200' },
    resolved: { label: 'Resolved', icon: CheckCircle2, class: 'text-emerald-600', badge: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
};

const IMPACT_CONFIG: Record<IncidentImpact, { label: string; class: string }> = {
    none: { label: 'No Impact', class: 'bg-slate-100 text-slate-600' },
    minor: { label: 'Minor', class: 'bg-yellow-100 text-yellow-700' },
    major: { label: 'Major', class: 'bg-orange-100 text-orange-700' },
    critical: { label: 'Critical', class: 'bg-red-100 text-red-700' },
};

const KNOWN_SERVICES = [
    'API Gateway', 'Payment Service', 'WebSocket Engine', 'Firebase / Firestore',
    'Ride-Hailing', 'Food Delivery', 'Parcel Delivery', 'Wallet / EataPay',
    'Bus Ticketing', 'Handyman (FixHub)', 'Nanny (LyftCare)', 'Google Maps',
];

const BLANK_FORM = { title: '', description: '', status: 'investigating' as IncidentStatus, impact: 'minor' as IncidentImpact, affectedServices: [] as string[] };

export default function IncidentsPage() {
    const { toast } = useToast();
    const [incidents, setIncidents] = useState<Incident[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [expandedId, setExpandedId] = useState<string | null>(null);
    const [showCreate, setShowCreate] = useState(false);
    const [form, setForm] = useState(BLANK_FORM);
    const [updateDrafts, setUpdateDrafts] = useState<Record<string, { message: string; status: IncidentStatus }>>({});

    const fetchIncidents = useCallback(async () => {
        try {
            const res = await apiClient('/api/admin/incidents');
            const data = await res.json();
            setIncidents(data.incidents || []);
        } catch {
            toast({ variant: 'destructive', title: 'Failed to load incidents' });
        } finally {
            setLoading(false);
        }
    }, [toast]);

    useEffect(() => { fetchIncidents(); }, [fetchIncidents]);

    const handleCreate = async () => {
        if (!form.title.trim()) {
            toast({ variant: 'destructive', title: 'Title required' });
            return;
        }
        setSaving(true);
        try {
            const res = await apiClient('/api/admin/incidents', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(form),
            });
            if (!res.ok) throw new Error((await res.json()).error);
            toast({ title: 'Incident created', description: form.title });
            setForm(BLANK_FORM);
            setShowCreate(false);
            fetchIncidents();
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Create failed', description: e.message });
        } finally {
            setSaving(false);
        }
    };

    const handleUpdate = async (id: string) => {
        const draft = updateDrafts[id];
        if (!draft?.message?.trim()) {
            toast({ variant: 'destructive', title: 'Update message required' });
            return;
        }
        setSaving(true);
        try {
            const res = await apiClient('/api/admin/incidents', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id, status: draft.status, update: draft.message }),
            });
            if (!res.ok) throw new Error((await res.json()).error);
            toast({ title: 'Incident updated' });
            setUpdateDrafts(prev => ({ ...prev, [id]: { message: '', status: draft.status } }));
            fetchIncidents();
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Update failed', description: e.message });
        } finally {
            setSaving(false);
        }
    };

    const handleResolve = async (id: string) => {
        setSaving(true);
        try {
            const res = await apiClient('/api/admin/incidents', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id, status: 'resolved', update: 'This incident has been resolved.' }),
            });
            if (!res.ok) throw new Error((await res.json()).error);
            toast({ title: 'Incident resolved' });
            fetchIncidents();
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Failed', description: e.message });
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm('Delete this incident? This cannot be undone.')) return;
        try {
            const res = await apiClient(`/api/admin/incidents?id=${id}`, { method: 'DELETE' });
            if (!res.ok) throw new Error((await res.json()).error);
            toast({ title: 'Incident deleted' });
            fetchIncidents();
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Delete failed', description: e.message });
        }
    };

    const toggleService = (service: string) => {
        setForm(prev => ({
            ...prev,
            affectedServices: prev.affectedServices.includes(service)
                ? prev.affectedServices.filter(s => s !== service)
                : [...prev.affectedServices, service],
        }));
    };

    const activeIncidents = incidents.filter(i => i.status !== 'resolved');
    const resolvedIncidents = incidents.filter(i => i.status === 'resolved');

    return (
        <div className="p-6 max-w-4xl mx-auto space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-black uppercase tracking-tighter flex items-center gap-2">
                        <Siren className="w-6 h-6 text-primary" /> Incident Manager
                    </h1>
                    <p className="text-sm text-muted-foreground mt-0.5">
                        Manage platform incidents and communicate status to users.
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" className="rounded-xl" onClick={fetchIncidents}>
                        <RefreshCw className="w-4 h-4" />
                    </Button>
                    <Button className="rounded-2xl font-black uppercase tracking-widest" onClick={() => setShowCreate(true)}>
                        <Plus className="w-4 h-4 mr-1" /> New Incident
                    </Button>
                </div>
            </div>

            {showCreate && (
                <Card className="rounded-[2rem] border-2 border-primary/20 shadow-lg">
                    <CardHeader className="bg-secondary/30 rounded-t-[2rem] px-6 py-5">
                        <CardTitle className="text-base font-black uppercase tracking-wider flex items-center gap-2">
                            <AlertOctagon className="w-4 h-4 text-primary" /> Create New Incident
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="p-6 space-y-4">
                        <Input
                            placeholder="Incident title (e.g. Payment failures on MTN network)"
                            value={form.title}
                            onChange={e => setForm(p => ({ ...p, title: e.target.value }))}
                            className="rounded-xl h-12"
                        />
                        <Textarea
                            placeholder="Description — what is happening and what is affected?"
                            value={form.description}
                            onChange={e => setForm(p => ({ ...p, description: e.target.value }))}
                            className="rounded-xl min-h-[80px]"
                        />
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2">Status</p>
                                <Select value={form.status} onValueChange={v => setForm(p => ({ ...p, status: v as IncidentStatus }))}>
                                    <SelectTrigger className="rounded-xl h-10">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {(Object.keys(STATUS_CONFIG) as IncidentStatus[]).map(s => (
                                            <SelectItem key={s} value={s}>{STATUS_CONFIG[s].label}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div>
                                <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2">Impact</p>
                                <Select value={form.impact} onValueChange={v => setForm(p => ({ ...p, impact: v as IncidentImpact }))}>
                                    <SelectTrigger className="rounded-xl h-10">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {(Object.keys(IMPACT_CONFIG) as IncidentImpact[]).map(i => (
                                            <SelectItem key={i} value={i}>{IMPACT_CONFIG[i].label}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                        <div>
                            <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2">Affected Services</p>
                            <div className="flex flex-wrap gap-2">
                                {KNOWN_SERVICES.map(svc => (
                                    <button
                                        key={svc}
                                        type="button"
                                        onClick={() => toggleService(svc)}
                                        className={cn(
                                            'text-xs px-3 py-1.5 rounded-full border font-semibold transition-colors',
                                            form.affectedServices.includes(svc)
                                                ? 'bg-primary text-white border-primary'
                                                : 'bg-secondary text-muted-foreground border-border hover:border-primary/50'
                                        )}
                                    >
                                        {svc}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div className="flex gap-3 pt-2">
                            <Button variant="outline" className="rounded-2xl flex-1" onClick={() => setShowCreate(false)}>
                                Cancel
                            </Button>
                            <Button className="rounded-2xl flex-1 font-black uppercase" onClick={handleCreate} disabled={saving}>
                                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Create Incident'}
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            )}

            {loading ? (
                <div className="py-20 flex items-center justify-center gap-2 text-muted-foreground">
                    <Loader2 className="w-5 h-5 animate-spin" /> Loading incidents…
                </div>
            ) : (
                <>
                    {activeIncidents.length === 0 && !showCreate && (
                        <Card className="rounded-[2rem]">
                            <CardContent className="py-16 text-center">
                                <Shield className="w-10 h-10 text-emerald-500 mx-auto mb-3" />
                                <p className="font-black text-lg uppercase tracking-tighter">All Systems Operational</p>
                                <p className="text-sm text-muted-foreground mt-1">No active incidents. Create one to alert users.</p>
                            </CardContent>
                        </Card>
                    )}

                    {activeIncidents.length > 0 && (
                        <div className="space-y-3">
                            <p className="text-xs font-black uppercase tracking-widest text-muted-foreground px-1">
                                Active Incidents ({activeIncidents.length})
                            </p>
                            {activeIncidents.map(incident => (
                                <IncidentCard
                                    key={incident.id}
                                    incident={incident}
                                    expanded={expandedId === incident.id}
                                    onToggle={() => setExpandedId(expandedId === incident.id ? null : incident.id)}
                                    updateDraft={updateDrafts[incident.id]}
                                    onDraftChange={(d) => setUpdateDrafts(p => ({ ...p, [incident.id]: d }))}
                                    onUpdate={() => handleUpdate(incident.id)}
                                    onResolve={() => handleResolve(incident.id)}
                                    onDelete={() => handleDelete(incident.id)}
                                    saving={saving}
                                />
                            ))}
                        </div>
                    )}

                    {resolvedIncidents.length > 0 && (
                        <div className="space-y-3">
                            <p className="text-xs font-black uppercase tracking-widest text-muted-foreground px-1">
                                Resolved ({resolvedIncidents.length})
                            </p>
                            {resolvedIncidents.map(incident => (
                                <IncidentCard
                                    key={incident.id}
                                    incident={incident}
                                    expanded={expandedId === incident.id}
                                    onToggle={() => setExpandedId(expandedId === incident.id ? null : incident.id)}
                                    updateDraft={updateDrafts[incident.id]}
                                    onDraftChange={(d) => setUpdateDrafts(p => ({ ...p, [incident.id]: d }))}
                                    onUpdate={() => handleUpdate(incident.id)}
                                    onResolve={() => handleResolve(incident.id)}
                                    onDelete={() => handleDelete(incident.id)}
                                    saving={saving}
                                />
                            ))}
                        </div>
                    )}
                </>
            )}
        </div>
    );
}

function IncidentCard({
    incident,
    expanded,
    onToggle,
    updateDraft,
    onDraftChange,
    onUpdate,
    onResolve,
    onDelete,
    saving,
}: {
    incident: Incident;
    expanded: boolean;
    onToggle: () => void;
    updateDraft?: { message: string; status: IncidentStatus };
    onDraftChange: (d: { message: string; status: IncidentStatus }) => void;
    onUpdate: () => void;
    onResolve: () => void;
    onDelete: () => void;
    saving: boolean;
}) {
    const statusCfg = STATUS_CONFIG[incident.status];
    const impactCfg = IMPACT_CONFIG[incident.impact];
    const StatusIcon = statusCfg.icon;
    const isResolved = incident.status === 'resolved';
    const draft = updateDraft || { message: '', status: incident.status };

    return (
        <Card className={cn('rounded-2xl border transition-shadow', expanded && 'shadow-md')}>
            <div className="px-5 py-4 flex items-start justify-between gap-4 cursor-pointer" onClick={onToggle}>
                <div className="flex items-start gap-3 min-w-0">
                    <StatusIcon className={cn('w-5 h-5 mt-0.5 shrink-0', statusCfg.class)} />
                    <div className="min-w-0">
                        <p className="font-bold text-foreground truncate">{incident.title}</p>
                        <div className="flex items-center gap-2 mt-1 flex-wrap">
                            <span className={cn('text-xs px-2 py-0.5 rounded-full border font-semibold', statusCfg.badge)}>
                                {statusCfg.label}
                            </span>
                            <span className={cn('text-xs px-2 py-0.5 rounded-full font-semibold', impactCfg.class)}>
                                {impactCfg.label}
                            </span>
                            <span className="text-xs text-muted-foreground">
                                {formatDistanceToNow(new Date(incident.createdAt), { addSuffix: true })}
                            </span>
                        </div>
                    </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                    <button
                        onClick={(e) => { e.stopPropagation(); onDelete(); }}
                        className="text-muted-foreground hover:text-destructive transition-colors p-1"
                    >
                        <Trash2 className="w-4 h-4" />
                    </button>
                    {expanded ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                </div>
            </div>

            {expanded && (
                <div className="border-t px-5 pb-5 pt-4 space-y-4">
                    {incident.description && (
                        <p className="text-sm text-muted-foreground">{incident.description}</p>
                    )}

                    {incident.affectedServices.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                            {incident.affectedServices.map(svc => (
                                <span key={svc} className="text-xs bg-secondary px-2.5 py-1 rounded-full font-semibold">
                                    {svc}
                                </span>
                            ))}
                        </div>
                    )}

                    <div className="space-y-2">
                        <p className="text-xs font-black uppercase tracking-widest text-muted-foreground">Update Log</p>
                        {[...(incident.updates || [])].reverse().map((upd, i) => (
                            <div key={i} className="flex gap-3 items-start">
                                <div className="w-2 h-2 rounded-full bg-border mt-1.5 shrink-0" />
                                <div className="flex-1">
                                    <p className="text-sm">{upd.message}</p>
                                    <p className="text-xs text-muted-foreground mt-0.5">
                                        {format(new Date(upd.timestamp), 'MMM d, HH:mm')} · {STATUS_CONFIG[upd.status]?.label}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>

                    {!isResolved && (
                        <div className="space-y-3 pt-2 border-t">
                            <p className="text-xs font-black uppercase tracking-widest text-muted-foreground">Post Update</p>
                            <Select
                                value={draft.status}
                                onValueChange={v => onDraftChange({ ...draft, status: v as IncidentStatus })}
                            >
                                <SelectTrigger className="rounded-xl h-9">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {(Object.keys(STATUS_CONFIG) as IncidentStatus[]).map(s => (
                                        <SelectItem key={s} value={s}>{STATUS_CONFIG[s].label}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <div className="flex gap-2">
                                <Textarea
                                    placeholder="What's the latest update?"
                                    className="rounded-xl min-h-[64px] text-sm flex-1"
                                    value={draft.message}
                                    onChange={e => onDraftChange({ ...draft, message: e.target.value })}
                                />
                            </div>
                            <div className="flex gap-2">
                                <Button
                                    variant="outline"
                                    className="rounded-2xl flex-1 font-black uppercase text-xs"
                                    onClick={onResolve}
                                    disabled={saving}
                                >
                                    <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Mark Resolved
                                </Button>
                                <Button
                                    className="rounded-2xl flex-1 font-black uppercase text-xs"
                                    onClick={onUpdate}
                                    disabled={saving || !draft.message.trim()}
                                >
                                    {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <><Send className="w-3.5 h-3.5 mr-1" /> Post Update</>}
                                </Button>
                            </div>
                        </div>
                    )}

                    {isResolved && incident.resolvedAt && (
                        <p className="text-xs text-emerald-600 font-semibold">
                            Resolved {format(new Date(incident.resolvedAt), 'MMM d, yyyy HH:mm')}
                        </p>
                    )}
                </div>
            )}
        </Card>
    );
}
