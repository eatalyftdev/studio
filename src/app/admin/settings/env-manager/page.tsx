'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { apiClient } from '@/lib/api-client';
import {
    KeyRound,
    Eye,
    EyeOff,
    Plus,
    Trash2,
    Save,
    RefreshCw,
    ShieldCheck,
    Lock,
    CheckCircle2,
    XCircle,
    Loader2,
    Search,
    ChevronDown,
    ChevronRight,
    AlertTriangle,
    Server,
    CreditCard,
    Globe,
    Zap,
    Shield,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const CATEGORIES = ['SYSTEM', 'AUTH', 'PAYMENTS', 'THIRD_PARTY', 'SERVICES'] as const;

const CATEGORY_META: Record<string, { label: string; icon: React.ElementType; color: string }> = {
    SYSTEM: { label: 'System', icon: Server, color: 'text-blue-500' },
    AUTH: { label: 'Authentication', icon: Shield, color: 'text-purple-500' },
    PAYMENTS: { label: 'Payments', icon: CreditCard, color: 'text-emerald-500' },
    THIRD_PARTY: { label: 'Third Party', icon: Globe, color: 'text-amber-500' },
    SERVICES: { label: 'Services', icon: Zap, color: 'text-primary' },
};

type EnvEntry = {
    key: string;
    value: string;
    description: string;
    category: string;
    required: boolean;
    configured: boolean;
    masked: boolean;
    source: 'system' | 'firestore';
    canEdit: boolean;
    updatedAt?: string;
    updatedBy?: string;
};

type NewVar = {
    key: string;
    value: string;
    description: string;
    category: string;
};

function EnvRow({ entry, onSave, onDelete }: { entry: EnvEntry; onSave: (e: EnvEntry, val: string, desc: string) => Promise<void>; onDelete: (key: string) => Promise<void> }) {
    const [revealed, setRevealed] = useState(false);
    const [editing, setEditing] = useState(false);
    const [val, setVal] = useState(entry.value);
    const [desc, setDesc] = useState(entry.description);
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState(false);

    const handleSave = async () => {
        setSaving(true);
        await onSave(entry, val, desc);
        setEditing(false);
        setSaving(false);
    };

    const handleDelete = async () => {
        setDeleting(true);
        await onDelete(entry.key);
        setDeleting(false);
    };

    return (
        <div className={cn(
            "p-6 rounded-[1.5rem] border transition-all duration-300",
            editing ? "border-primary/30 bg-primary/5" : "border-border/30 bg-secondary/20 hover:border-border/60"
        )}>
            <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-4 flex-1 min-w-0">
                    <div className={cn(
                        "size-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5",
                        entry.configured ? "bg-emerald-500/10" : "bg-destructive/10"
                    )}>
                        {entry.configured
                            ? <CheckCircle2 className="size-4 text-emerald-500" />
                            : <XCircle className="size-4 text-destructive" />
                        }
                    </div>
                    <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-[11px] font-black text-foreground uppercase tracking-tight">{entry.key}</span>
                            {entry.required && (
                                <Badge variant="outline" className="text-[8px] font-black uppercase tracking-widest px-2 border-primary/30 text-primary">Required</Badge>
                            )}
                            {entry.source === 'firestore' && (
                                <Badge variant="outline" className="text-[8px] font-black uppercase tracking-widest px-2 border-emerald-500/30 text-emerald-500">Custom</Badge>
                            )}
                        </div>
                        <p className="text-[10px] text-muted-foreground font-medium mt-1 opacity-60">{entry.description}</p>
                        {!editing && (
                            <div className="flex items-center gap-2 mt-3">
                                <div className="flex-1 font-mono text-[10px] bg-background/50 border border-border/30 rounded-xl px-4 py-2 text-muted-foreground">
                                    {entry.configured
                                        ? (revealed ? entry.value : entry.value)
                                        : <span className="opacity-30 italic">Not configured</span>
                                    }
                                </div>
                                {entry.configured && entry.masked && (
                                    <button
                                        type="button"
                                        onClick={() => setRevealed(!revealed)}
                                        className="p-2 rounded-xl hover:bg-secondary transition-colors text-muted-foreground"
                                    >
                                        {revealed ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                                    </button>
                                )}
                            </div>
                        )}
                        {editing && (
                            <div className="space-y-3 mt-3">
                                <Input
                                    value={val}
                                    onChange={e => setVal(e.target.value)}
                                    placeholder="Enter value..."
                                    className="h-10 bg-background font-mono text-[11px] rounded-xl border-border/40"
                                    type={entry.masked ? 'password' : 'text'}
                                />
                                <Input
                                    value={desc}
                                    onChange={e => setDesc(e.target.value)}
                                    placeholder="Description..."
                                    className="h-9 bg-background text-[11px] rounded-xl border-border/40"
                                />
                            </div>
                        )}
                    </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                    {entry.canEdit && !editing && (
                        <button
                            type="button"
                            onClick={() => setEditing(true)}
                            className="h-8 px-3 rounded-xl text-[9px] font-black uppercase tracking-widest bg-secondary hover:bg-secondary/80 text-foreground transition-colors"
                        >
                            Edit
                        </button>
                    )}
                    {editing && (
                        <>
                            <button
                                type="button"
                                onClick={handleSave}
                                disabled={saving}
                                className="h-8 px-3 rounded-xl text-[9px] font-black uppercase tracking-widest bg-primary text-white hover:bg-red-600 transition-colors flex items-center gap-1.5"
                            >
                                {saving ? <Loader2 className="size-3 animate-spin" /> : <Save className="size-3" />}
                                Save
                            </button>
                            <button
                                type="button"
                                onClick={() => { setEditing(false); setVal(entry.value); setDesc(entry.description); }}
                                className="h-8 px-3 rounded-xl text-[9px] font-black uppercase tracking-widest bg-secondary text-foreground hover:bg-secondary/80 transition-colors"
                            >
                                Cancel
                            </button>
                        </>
                    )}
                    {entry.canEdit && !editing && (
                        <button
                            type="button"
                            onClick={handleDelete}
                            disabled={deleting}
                            className="h-8 w-8 rounded-xl text-destructive hover:bg-destructive/10 transition-colors flex items-center justify-center"
                        >
                            {deleting ? <Loader2 className="size-3 animate-spin" /> : <Trash2 className="size-3.5" />}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}

export default function EnvManagerPage() {
    const { toast } = useToast();
    const [entries, setEntries] = useState<EnvEntry[]>([]);
    const [custom, setCustom] = useState<EnvEntry[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [activeCategory, setActiveCategory] = useState<string>('ALL');
    const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set(CATEGORIES));
    const [showAddForm, setShowAddForm] = useState(false);
    const [newVar, setNewVar] = useState<NewVar>({ key: '', value: '', description: '', category: 'SYSTEM' });
    const [isSavingNew, setIsSavingNew] = useState(false);

    const fetchVars = useCallback(async () => {
        setIsLoading(true);
        try {
            const res = await apiClient('/api/admin/env-vars');
            if (!res.ok) throw new Error('Failed to load');
            const data = await res.json();
            setEntries(data.entries || []);
            setCustom(data.custom || []);
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Load Failure', description: e.message });
        } finally {
            setIsLoading(false);
        }
    }, [toast]);

    useEffect(() => { fetchVars(); }, [fetchVars]);

    const handleSave = async (entry: EnvEntry, val: string, desc: string) => {
        try {
            const res = await apiClient('/api/admin/env-vars', {
                method: 'POST',
                body: JSON.stringify({ key: entry.key, value: val, description: desc, category: entry.category }),
            });
            if (!res.ok) throw new Error('Save failed');
            toast({ title: 'Variable Updated', description: `${entry.key} has been updated.` });
            await fetchVars();
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Update Failed', description: e.message });
        }
    };

    const handleDelete = async (key: string) => {
        try {
            const res = await apiClient('/api/admin/env-vars', {
                method: 'POST',
                body: JSON.stringify({ key, action: 'delete' }),
            });
            if (!res.ok) throw new Error('Delete failed');
            toast({ title: 'Variable Removed', description: `${key} has been deleted.` });
            await fetchVars();
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Delete Failed', description: e.message });
        }
    };

    const handleAddNew = async () => {
        if (!newVar.key.trim()) {
            toast({ variant: 'destructive', title: 'Key Required', description: 'Please enter a variable key.' });
            return;
        }
        setIsSavingNew(true);
        try {
            const res = await apiClient('/api/admin/env-vars', {
                method: 'POST',
                body: JSON.stringify(newVar),
            });
            if (!res.ok) throw new Error('Create failed');
            toast({ title: 'Variable Created', description: `${newVar.key} has been added.` });
            setNewVar({ key: '', value: '', description: '', category: 'SYSTEM' });
            setShowAddForm(false);
            await fetchVars();
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Create Failed', description: e.message });
        } finally {
            setIsSavingNew(false);
        }
    };

    const allEntries = [...entries, ...custom];
    const filtered = allEntries.filter(e => {
        const matchSearch = !search || e.key.toLowerCase().includes(search.toLowerCase()) || e.description.toLowerCase().includes(search.toLowerCase());
        const matchCat = activeCategory === 'ALL' || e.category === activeCategory;
        return matchSearch && matchCat;
    });

    const grouped = CATEGORIES.reduce<Record<string, EnvEntry[]>>((acc, cat) => {
        acc[cat] = filtered.filter(e => e.category === cat);
        return acc;
    }, {} as Record<string, EnvEntry[]>);

    const toggleCategory = (cat: string) => {
        setExpandedCategories(prev => {
            const next = new Set(prev);
            if (next.has(cat)) next.delete(cat);
            else next.add(cat);
            return next;
        });
    };

    const configuredCount = allEntries.filter(e => e.configured).length;

    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-96">
                <Loader2 className="size-8 animate-spin text-primary" />
            </div>
        );
    }

    return (
        <div className="w-full space-y-10 animate-in fade-in duration-1000 p-6 md:p-10">
            <header className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                <div>
                    <h2 className="text-4xl font-black tracking-tighter uppercase text-foreground leading-none">Environment Manager</h2>
                    <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-3 opacity-60">Secure runtime configuration and variable registry</p>
                </div>
                <div className="flex items-center gap-3 w-full sm:w-auto">
                    <Badge variant="outline" className="h-12 px-5 rounded-2xl font-black text-[9px] uppercase tracking-[0.3em] bg-background border-primary/20 text-primary">
                        <CheckCircle2 className="size-3.5 mr-2 text-emerald-500" />
                        {configuredCount}/{allEntries.length} Configured
                    </Badge>
                    <Button onClick={fetchVars} variant="outline" className="h-12 px-5 rounded-2xl font-black uppercase tracking-widest text-[10px] gap-2">
                        <RefreshCw className="size-4" />
                        Refresh
                    </Button>
                    <Button onClick={() => setShowAddForm(true)} className="h-12 px-6 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/20 gap-2">
                        <Plus className="size-4" />
                        Add Variable
                    </Button>
                </div>
            </header>

            <div className="p-5 rounded-[1.5rem] bg-amber-500/5 border border-amber-500/20 flex items-start gap-4">
                <AlertTriangle className="size-5 text-amber-500 shrink-0 mt-0.5" />
                <div className="space-y-1">
                    <p className="text-[11px] font-black uppercase tracking-widest text-amber-600">Security Notice</p>
                    <p className="text-[10px] text-muted-foreground font-medium leading-relaxed opacity-70">
                        System variables are read-only and managed via server environment. Only custom variables stored in Firestore can be edited here. Sensitive values are always masked in transit.
                    </p>
                </div>
            </div>

            {showAddForm && (
                <Card className="border-none shadow-lg bg-card rounded-[2.5rem] overflow-hidden">
                    <CardHeader className="bg-primary/5 border-b border-border/10 p-8">
                        <CardTitle className="text-xl font-black uppercase tracking-tight flex items-center gap-3">
                            <Plus className="size-5 text-primary" />
                            New Environment Variable
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="p-8 space-y-5">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <label className="text-[10px] font-black uppercase tracking-widest opacity-60">Key Name</label>
                                <Input
                                    value={newVar.key}
                                    onChange={e => setNewVar(p => ({ ...p, key: e.target.value.toUpperCase().replace(/\s/g, '_') }))}
                                    placeholder="MY_CUSTOM_KEY"
                                    className="h-12 bg-secondary/50 border-none rounded-2xl font-mono text-[11px] shadow-inner"
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-black uppercase tracking-widest opacity-60">Category</label>
                                <Select value={newVar.category} onValueChange={v => setNewVar(p => ({ ...p, category: v }))}>
                                    <SelectTrigger className="h-12 bg-secondary/50 border-none rounded-2xl font-black text-[11px] shadow-inner">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {CATEGORIES.map(c => (
                                            <SelectItem key={c} value={c}>{CATEGORY_META[c].label}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] font-black uppercase tracking-widest opacity-60">Value</label>
                            <Input
                                value={newVar.value}
                                onChange={e => setNewVar(p => ({ ...p, value: e.target.value }))}
                                placeholder="Enter value..."
                                className="h-12 bg-secondary/50 border-none rounded-2xl font-mono text-[11px] shadow-inner"
                                type="password"
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] font-black uppercase tracking-widest opacity-60">Description</label>
                            <Input
                                value={newVar.description}
                                onChange={e => setNewVar(p => ({ ...p, description: e.target.value }))}
                                placeholder="What does this variable do?"
                                className="h-12 bg-secondary/50 border-none rounded-2xl text-[11px] shadow-inner"
                            />
                        </div>
                        <div className="flex items-center gap-3 pt-2">
                            <Button onClick={handleAddNew} disabled={isSavingNew} className="h-12 px-8 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/20 gap-2">
                                {isSavingNew ? <Loader2 className="animate-spin size-4" /> : <Save className="size-4" />}
                                Create Variable
                            </Button>
                            <Button variant="outline" onClick={() => setShowAddForm(false)} className="h-12 px-6 rounded-2xl font-black uppercase tracking-widest text-[10px]">
                                Cancel
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            )}

            <div className="flex flex-col sm:flex-row gap-4 items-center">
                <div className="relative flex-1 w-full">
                    <Search className="absolute left-5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground opacity-40" />
                    <Input
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        placeholder="Search variables..."
                        className="h-12 pl-12 bg-secondary/50 border-none rounded-2xl text-[11px] shadow-inner w-full"
                    />
                </div>
                <div className="flex gap-2 flex-wrap">
                    {['ALL', ...CATEGORIES].map(cat => (
                        <button
                            key={cat}
                            onClick={() => setActiveCategory(cat)}
                            className={cn(
                                "h-10 px-4 rounded-2xl text-[9px] font-black uppercase tracking-widest transition-all",
                                activeCategory === cat
                                    ? "bg-primary text-white shadow-lg shadow-primary/20"
                                    : "bg-secondary text-muted-foreground hover:bg-secondary/80"
                            )}
                        >
                            {cat === 'ALL' ? 'All' : (CATEGORY_META[cat]?.label || cat)}
                        </button>
                    ))}
                </div>
            </div>

            <div className="space-y-8">
                {CATEGORIES.map(cat => {
                    const catEntries = grouped[cat];
                    if (catEntries.length === 0) return null;
                    const meta = CATEGORY_META[cat];
                    const Icon = meta.icon;
                    const isExpanded = expandedCategories.has(cat);
                    const configuredInCat = catEntries.filter(e => e.configured).length;

                    return (
                        <div key={cat} className="space-y-3">
                            <button
                                type="button"
                                onClick={() => toggleCategory(cat)}
                                className="w-full flex items-center justify-between px-2 py-1 hover:opacity-80 transition-opacity"
                            >
                                <div className="flex items-center gap-3">
                                    <Icon className={cn("size-4", meta.color)} />
                                    <span className="font-black text-[11px] uppercase tracking-[0.3em] text-foreground">{meta.label}</span>
                                    <span className="text-[9px] font-bold text-muted-foreground opacity-50">{configuredInCat}/{catEntries.length}</span>
                                </div>
                                {isExpanded ? <ChevronDown className="size-4 text-muted-foreground opacity-40" /> : <ChevronRight className="size-4 text-muted-foreground opacity-40" />}
                            </button>
                            {isExpanded && (
                                <div className="space-y-3 pl-2">
                                    {catEntries.map(entry => (
                                        <EnvRow key={entry.key} entry={entry} onSave={handleSave} onDelete={handleDelete} />
                                    ))}
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            <div className="p-10 rounded-[3.5rem] bg-secondary/30 border border-border/50 text-center space-y-6 shadow-inner mt-10">
                <div className="size-16 rounded-3xl bg-background mx-auto flex items-center justify-center border border-border shadow-sm text-primary">
                    <ShieldCheck size={32} />
                </div>
                <div className="space-y-2">
                    <h4 className="text-lg font-black uppercase tracking-tighter">Secure Variable Registry</h4>
                    <p className="text-[10px] text-muted-foreground font-medium px-10 leading-relaxed uppercase tracking-widest opacity-60">
                        System variables are read from runtime environment. Custom variables are stored encrypted in Firestore. All modifications are audit-logged.
                    </p>
                </div>
            </div>
        </div>
    );
}
