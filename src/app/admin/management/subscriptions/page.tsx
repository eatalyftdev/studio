'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { useAdmin } from '@/hooks/use-admin';
import {
    getSubscriptionPlansAction,
    saveSubscriptionPlanAction,
    deleteSubscriptionPlanAction,
    getAllUserSubscriptionsAction,
    updateSubscriptionStatusAction,
} from '@/app/admin/admin-actions';
import {
    Ticket, Plus, Pencil, Trash2, Users, Car, CheckCircle2, XCircle, Clock, AlertTriangle, Loader2, Star, RefreshCw,
} from 'lucide-react';
import {
    Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import {
    DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { MoreHorizontal } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';

type Plan = {
    id?: string;
    name: string;
    description: string;
    price: number;
    ridesPerMonth: number;
    durationDays: number;
    features: string[];
    isActive: boolean;
    badge?: string;
};

type Subscription = {
    id: string;
    userId: string;
    planId: string;
    planName: string;
    status: 'active' | 'cancelled' | 'expired' | 'pending';
    startDate: any;
    endDate: any;
    ridesRemaining: number;
    totalRides: number;
    userEmail?: string;
    userName?: string;
    createdAt: any;
};

const DEFAULT_PLAN: Plan = {
    name: '',
    description: '',
    price: 5000,
    ridesPerMonth: 20,
    durationDays: 30,
    features: [],
    isActive: true,
    badge: '',
};

const STATUS_CONFIG: Record<string, { color: string; icon: React.ElementType; label: string }> = {
    active:    { color: 'text-green-500 bg-green-500/10 border-green-500/20', icon: CheckCircle2, label: 'Active' },
    cancelled: { color: 'text-red-500 bg-red-500/10 border-red-500/20', icon: XCircle, label: 'Cancelled' },
    expired:   { color: 'text-muted-foreground bg-muted/50 border-border', icon: Clock, label: 'Expired' },
    pending:   { color: 'text-orange-500 bg-orange-500/10 border-orange-500/20', icon: AlertTriangle, label: 'Pending' },
};

export default function SubscriptionsAdminPage() {
    const { toast } = useToast();
    const { isAdmin } = useAdmin();

    const [plans, setPlans] = useState<Plan[]>([]);
    const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [activeTab, setActiveTab] = useState<'plans' | 'subscribers'>('plans');
    const [editingPlan, setEditingPlan] = useState<Plan | null>(null);
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [featuresText, setFeaturesText] = useState('');
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState<string>('all');

    const load = useCallback(async () => {
        setIsLoading(true);
        const [plansRes, subsRes] = await Promise.all([
            getSubscriptionPlansAction(),
            getAllUserSubscriptionsAction(),
        ]);
        if (plansRes.success) setPlans(plansRes.plans as Plan[]);
        if (subsRes.success) setSubscriptions(subsRes.subscriptions as Subscription[]);
        setIsLoading(false);
    }, []);

    useEffect(() => { if (isAdmin) load(); }, [isAdmin, load]);

    const openCreate = () => {
        setEditingPlan({ ...DEFAULT_PLAN });
        setFeaturesText('');
        setIsDialogOpen(true);
    };

    const openEdit = (plan: Plan) => {
        setEditingPlan({ ...plan });
        setFeaturesText(plan.features.join('\n'));
        setIsDialogOpen(true);
    };

    const handleSavePlan = async () => {
        if (!editingPlan) return;
        setIsSaving(true);
        const features = featuresText.split('\n').map(f => f.trim()).filter(Boolean);
        const res = await saveSubscriptionPlanAction({ ...editingPlan, features });
        if (res.success) {
            toast({ title: editingPlan.id ? 'Plan updated' : 'Plan created' });
            setIsDialogOpen(false);
            load();
        } else {
            toast({ variant: 'destructive', title: 'Error', description: (res as any).error });
        }
        setIsSaving(false);
    };

    const handleDeletePlan = async (planId: string) => {
        if (!confirm('Delete this subscription plan? Active subscribers will not be affected.')) return;
        const res = await deleteSubscriptionPlanAction(planId);
        if (res.success) { toast({ title: 'Plan deleted' }); load(); }
        else toast({ variant: 'destructive', title: 'Error', description: (res as any).error });
    };

    const handleUpdateSubStatus = async (id: string, status: 'active' | 'cancelled' | 'expired') => {
        const res = await updateSubscriptionStatusAction(id, status);
        if (res.success) { toast({ title: 'Subscription updated' }); load(); }
        else toast({ variant: 'destructive', title: 'Error', description: (res as any).error });
    };

    const filteredSubs = subscriptions.filter(s => {
        const matchStatus = statusFilter === 'all' || s.status === statusFilter;
        const matchSearch = !search || (s.userName || '').toLowerCase().includes(search.toLowerCase()) ||
            (s.userEmail || '').toLowerCase().includes(search.toLowerCase()) ||
            s.planName?.toLowerCase().includes(search.toLowerCase());
        return matchStatus && matchSearch;
    });

    const activeCount = subscriptions.filter(s => s.status === 'active').length;
    const monthlyRevenue = subscriptions
        .filter(s => s.status === 'active')
        .reduce((sum, s) => {
            const plan = plans.find(p => p.id === s.planId);
            return sum + (plan?.price || 0);
        }, 0);

    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Subscription Hub</span>
                    <h1 className="text-2xl font-black uppercase tracking-tight">Ride Subscriptions</h1>
                    <p className="text-sm text-muted-foreground mt-1">Manage plans and subscriber accounts</p>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={load} className="gap-2">
                        <RefreshCw className="size-4" /> Refresh
                    </Button>
                    {activeTab === 'plans' && (
                        <Button size="sm" onClick={openCreate} className="gap-2">
                            <Plus className="size-4" /> New Plan
                        </Button>
                    )}
                </div>
            </div>

            {/* KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {[
                    { label: 'Total Plans', value: plans.length, icon: Ticket, color: 'bg-primary/10 text-primary' },
                    { label: 'Active Subscribers', value: activeCount, icon: Users, color: 'bg-green-500/10 text-green-500' },
                    { label: 'Monthly Revenue', value: `₣${monthlyRevenue.toLocaleString()}`, icon: Star, color: 'bg-amber-500/10 text-amber-500' },
                    { label: 'Total Subscriptions', value: subscriptions.length, icon: Car, color: 'bg-blue-500/10 text-blue-500' },
                ].map(({ label, value, icon: Icon, color }, i) => (
                    <Card key={i} className="border-none shadow-sm bg-card">
                        <CardContent className="p-4 flex items-center gap-3">
                            <div className={cn('size-10 rounded-xl flex items-center justify-center', color)}>
                                <Icon className="size-5" />
                            </div>
                            <div>
                                <p className="text-xl font-black">{value}</p>
                                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">{label}</p>
                            </div>
                        </CardContent>
                    </Card>
                ))}
            </div>

            {/* Tabs */}
            <div className="flex border-b border-border">
                {(['plans', 'subscribers'] as const).map(tab => (
                    <button
                        key={tab}
                        onClick={() => setActiveTab(tab)}
                        className={cn(
                            'px-6 py-3 text-xs font-black uppercase tracking-widest transition-all',
                            activeTab === tab
                                ? 'border-b-2 border-primary text-primary'
                                : 'text-muted-foreground hover:text-foreground',
                        )}
                    >
                        {tab === 'plans' ? `Plans (${plans.length})` : `Subscribers (${subscriptions.length})`}
                    </button>
                ))}
            </div>

            {isLoading ? (
                <div className="flex items-center justify-center h-48">
                    <Loader2 className="size-8 animate-spin text-primary" />
                </div>
            ) : activeTab === 'plans' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                    {plans.length === 0 ? (
                        <div className="col-span-full flex flex-col items-center justify-center h-48 text-center text-muted-foreground">
                            <Ticket className="size-12 opacity-20 mb-3" />
                            <p className="text-sm font-bold uppercase tracking-widest">No subscription plans yet</p>
                            <Button size="sm" onClick={openCreate} className="mt-4 gap-2"><Plus className="size-4" /> Create first plan</Button>
                        </div>
                    ) : plans.map((plan, i) => (
                        <Card key={plan.id || i} className="border-none shadow-sm bg-card relative overflow-hidden group hover:shadow-md transition-all">
                            {plan.badge && (
                                <div className="absolute top-3 right-3">
                                    <Badge className="bg-primary text-white text-[9px] font-black uppercase">{plan.badge}</Badge>
                                </div>
                            )}
                            <CardContent className="p-6 space-y-4">
                                <div className="flex items-start justify-between">
                                    <div>
                                        <p className="text-[10px] font-black text-primary uppercase tracking-widest">{plan.isActive ? 'Active' : 'Inactive'}</p>
                                        <h3 className="text-xl font-black text-foreground">{plan.name}</h3>
                                        <p className="text-xs text-muted-foreground mt-1">{plan.description}</p>
                                    </div>
                                    <div className="flex gap-1 ml-2 shrink-0">
                                        <Button variant="ghost" size="icon" className="size-8 opacity-0 group-hover:opacity-100 transition-all" onClick={() => openEdit(plan)}>
                                            <Pencil className="size-3.5" />
                                        </Button>
                                        <Button variant="ghost" size="icon" className="size-8 opacity-0 group-hover:opacity-100 transition-all text-destructive" onClick={() => handleDeletePlan(plan.id!)}>
                                            <Trash2 className="size-3.5" />
                                        </Button>
                                    </div>
                                </div>
                                <div className="flex items-end gap-1">
                                    <span className="text-3xl font-black text-foreground">₣{plan.price.toLocaleString()}</span>
                                    <span className="text-xs text-muted-foreground mb-1">/month</span>
                                </div>
                                <div className="p-3 rounded-xl bg-primary/5 border border-primary/10 flex items-center gap-3">
                                    <Car className="size-5 text-primary shrink-0" />
                                    <div>
                                        <p className="text-sm font-black text-foreground">{plan.ridesPerMonth === -1 ? 'Unlimited' : plan.ridesPerMonth} rides</p>
                                        <p className="text-[10px] text-muted-foreground">{plan.durationDays} day validity</p>
                                    </div>
                                </div>
                                {plan.features.length > 0 && (
                                    <ul className="space-y-1.5">
                                        {plan.features.slice(0, 4).map((f, fi) => (
                                            <li key={fi} className="flex items-center gap-2 text-xs text-muted-foreground">
                                                <CheckCircle2 className="size-3.5 text-green-500 shrink-0" /> {f}
                                            </li>
                                        ))}
                                    </ul>
                                )}
                                <div className="flex gap-2 pt-2">
                                    <Button variant="outline" size="sm" className="flex-1 text-xs" onClick={() => openEdit(plan)}>
                                        <Pencil className="size-3 mr-1.5" /> Edit
                                    </Button>
                                    <Button
                                        variant={plan.isActive ? 'destructive' : 'default'}
                                        size="sm"
                                        className="flex-1 text-xs"
                                        onClick={() => saveSubscriptionPlanAction({ ...plan, isActive: !plan.isActive }).then(load)}
                                    >
                                        {plan.isActive ? 'Deactivate' : 'Activate'}
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    ))}
                </div>
            ) : (
                <div className="space-y-4">
                    <div className="flex gap-3 flex-wrap">
                        <Input
                            placeholder="Search by name, email or plan..."
                            className="max-w-xs h-9 text-sm"
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                        />
                        <div className="flex gap-1">
                            {['all', 'active', 'cancelled', 'expired'].map(s => (
                                <Button key={s} variant={statusFilter === s ? 'default' : 'outline'} size="sm" className="text-[10px] uppercase" onClick={() => setStatusFilter(s)}>
                                    {s}
                                </Button>
                            ))}
                        </div>
                    </div>
                    <Card className="border-none shadow-sm bg-card overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b border-border/50 bg-secondary/30">
                                        {['Subscriber', 'Plan', 'Rides Left', 'Status', 'Expires', 'Actions'].map(h => (
                                            <th key={h} className="text-left text-[10px] font-black uppercase tracking-widest text-muted-foreground p-4 whitespace-nowrap">{h}</th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredSubs.length === 0 ? (
                                        <tr><td colSpan={6} className="text-center py-12 text-muted-foreground text-sm">No subscriptions found</td></tr>
                                    ) : filteredSubs.map(sub => {
                                        const cfg = STATUS_CONFIG[sub.status] || STATUS_CONFIG.pending;
                                        const Icon = cfg.icon;
                                        return (
                                            <tr key={sub.id} className="border-b border-border/30 hover:bg-secondary/20 transition-colors">
                                                <td className="p-4">
                                                    <p className="font-bold text-sm">{sub.userName || 'Unknown'}</p>
                                                    <p className="text-[10px] text-muted-foreground">{sub.userEmail || sub.userId.substring(0, 12) + '...'}</p>
                                                </td>
                                                <td className="p-4">
                                                    <p className="font-bold text-sm">{sub.planName || '—'}</p>
                                                    <p className="text-[10px] text-muted-foreground">ID: {sub.planId?.substring(0, 8)}</p>
                                                </td>
                                                <td className="p-4">
                                                    <div className="flex items-center gap-1.5">
                                                        <Car className="size-3.5 text-primary" />
                                                        <span className="font-black text-sm">{sub.ridesRemaining === -1 ? '∞' : sub.ridesRemaining}</span>
                                                        <span className="text-[10px] text-muted-foreground">/ {sub.totalRides === -1 ? '∞' : sub.totalRides}</span>
                                                    </div>
                                                </td>
                                                <td className="p-4">
                                                    <Badge variant="outline" className={cn('text-[9px] font-black uppercase gap-1', cfg.color)}>
                                                        <Icon className="size-3" /> {cfg.label}
                                                    </Badge>
                                                </td>
                                                <td className="p-4">
                                                    <p className="text-sm font-medium">
                                                        {sub.endDate?.seconds ? format(new Date(sub.endDate.seconds * 1000), 'dd MMM yyyy') : '—'}
                                                    </p>
                                                </td>
                                                <td className="p-4">
                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger asChild>
                                                            <Button variant="ghost" size="icon" className="size-8"><MoreHorizontal className="size-4" /></Button>
                                                        </DropdownMenuTrigger>
                                                        <DropdownMenuContent align="end">
                                                            <DropdownMenuLabel className="text-[10px] uppercase tracking-widest">Actions</DropdownMenuLabel>
                                                            <DropdownMenuSeparator />
                                                            <DropdownMenuItem onClick={() => handleUpdateSubStatus(sub.id, 'active')}>
                                                                <CheckCircle2 className="size-4 mr-2 text-green-500" /> Activate
                                                            </DropdownMenuItem>
                                                            <DropdownMenuItem onClick={() => handleUpdateSubStatus(sub.id, 'cancelled')} className="text-destructive">
                                                                <XCircle className="size-4 mr-2" /> Cancel
                                                            </DropdownMenuItem>
                                                            <DropdownMenuItem onClick={() => handleUpdateSubStatus(sub.id, 'expired')}>
                                                                <Clock className="size-4 mr-2" /> Mark Expired
                                                            </DropdownMenuItem>
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </Card>
                </div>
            )}

            {/* Plan Editor Dialog */}
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogContent className="max-w-lg">
                    <DialogHeader>
                        <DialogTitle className="text-lg font-black uppercase tracking-tight">
                            {editingPlan?.id ? 'Edit Plan' : 'New Subscription Plan'}
                        </DialogTitle>
                    </DialogHeader>
                    {editingPlan && (
                        <div className="space-y-4 max-h-[60vh] overflow-y-auto py-2 pr-1">
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <Label className="text-[10px] font-black uppercase tracking-widest">Plan Name</Label>
                                    <Input value={editingPlan.name} onChange={e => setEditingPlan(p => ({ ...p!, name: e.target.value }))} placeholder="e.g. Basic Rider" />
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-[10px] font-black uppercase tracking-widest">Badge (optional)</Label>
                                    <Input value={editingPlan.badge || ''} onChange={e => setEditingPlan(p => ({ ...p!, badge: e.target.value }))} placeholder="e.g. POPULAR" />
                                </div>
                            </div>
                            <div className="space-y-1.5">
                                <Label className="text-[10px] font-black uppercase tracking-widest">Description</Label>
                                <Textarea rows={2} value={editingPlan.description} onChange={e => setEditingPlan(p => ({ ...p!, description: e.target.value }))} placeholder="Brief plan description" />
                            </div>
                            <div className="grid grid-cols-3 gap-3">
                                <div className="space-y-1.5">
                                    <Label className="text-[10px] font-black uppercase tracking-widest">Price (₣)</Label>
                                    <Input type="number" value={editingPlan.price} onChange={e => setEditingPlan(p => ({ ...p!, price: +e.target.value }))} />
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-[10px] font-black uppercase tracking-widest">Rides/month (-1 = ∞)</Label>
                                    <Input type="number" value={editingPlan.ridesPerMonth} onChange={e => setEditingPlan(p => ({ ...p!, ridesPerMonth: +e.target.value }))} />
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-[10px] font-black uppercase tracking-widest">Duration (days)</Label>
                                    <Input type="number" value={editingPlan.durationDays} onChange={e => setEditingPlan(p => ({ ...p!, durationDays: +e.target.value }))} />
                                </div>
                            </div>
                            <div className="space-y-1.5">
                                <Label className="text-[10px] font-black uppercase tracking-widest">Features (one per line)</Label>
                                <Textarea rows={4} value={featuresText} onChange={e => setFeaturesText(e.target.value)} placeholder={"Priority driver matching\nNo surge pricing\nFree cancellations"} />
                            </div>
                            <div className="flex items-center justify-between p-3 rounded-xl bg-secondary/30">
                                <Label className="text-sm font-bold">Active (visible to users)</Label>
                                <Switch checked={editingPlan.isActive} onCheckedChange={v => setEditingPlan(p => ({ ...p!, isActive: v }))} />
                            </div>
                        </div>
                    )}
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleSavePlan} disabled={isSaving} className="gap-2">
                            {isSaving ? <Loader2 className="size-4 animate-spin" /> : null}
                            {editingPlan?.id ? 'Save Changes' : 'Create Plan'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
