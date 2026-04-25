'use client';

import React, { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { useFirestore, useCollection, useMemoFirebase, useUser, useAuth } from '@/firebase';
import {
  collection, updateDoc, deleteDoc, doc, query, where, serverTimestamp, orderBy
} from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription
} from '@/components/ui/dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  ArrowLeft, Plus, Users, Building2, Phone, Mail, Search, Trash2,
  MoreHorizontal, CheckCircle2, UserX, UserCheck, ShieldCheck, Activity,
  QrCode, Zap, Eye, Lock, Unlock
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import Link from 'next/link';

type SubAgent = {
  id: string;
  name?: string;
  displayName?: string;
  email?: string;
  phoneNumber?: string;
  stationName?: string;
  managedAgencyId?: string;
  role: string;
  status?: 'active' | 'suspended' | 'inactive';
  createdAt?: any;
  updatedAt?: any;
};

type CreateForm = {
  email: string;
  password: string;
  name: string;
  agencyId: string;
  stationName: string;
  phoneNumber: string;
};

const defaultCreate: CreateForm = { email: '', password: '', name: '', agencyId: '', stationName: '', phoneNumber: '' };

export default function SubAgentsManagementPage() {
  const firestore = useFirestore();
  const { user } = useUser();
  const auth = useAuth();
  const { toast } = useToast();

  const [search, setSearch] = useState('');
  const [agencyFilter, setAgencyFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [createForm, setCreateForm] = useState<CreateForm>(defaultCreate);
  const [actionId, setActionId] = useState<string | null>(null);
  const [viewAgent, setViewAgent] = useState<SubAgent | null>(null);

  const subAgentsRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'users'), where('role', '==', 'sub_agent'));
  }, [firestore]);

  const agenciesRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'agencies'));
  }, [firestore]);

  const { data: rawAgents, isLoading } = useCollection<SubAgent>(subAgentsRef);
  const { data: rawAgencies } = useCollection<{ id: string; name?: string; isVerified?: boolean; status?: string }>(agenciesRef);
  const allAgents = useMemo(() => (rawAgents || []).filter(a => a.id !== '_init'), [rawAgents]);
  const allAgencies = useMemo(
    () => (rawAgencies || [])
      .filter(a => a.id !== '_init')
      .sort((a, b) => (a.name || '').localeCompare(b.name || '')),
    [rawAgencies],
  );
  const agencyNameById = useMemo(() => {
    const map: Record<string, string> = {};
    allAgencies.forEach(a => { if (a.name) map[a.id] = a.name; });
    return map;
  }, [allAgencies]);

  const uniqueAgencies = useMemo(() => [...new Set(allAgents.map(a => a.managedAgencyId).filter(Boolean))], [allAgents]);

  const filtered = useMemo(() => allAgents.filter(a => {
    const name = a.name || a.displayName || '';
    const matchSearch = !search ||
      name.toLowerCase().includes(search.toLowerCase()) ||
      a.email?.toLowerCase().includes(search.toLowerCase()) ||
      a.stationName?.toLowerCase().includes(search.toLowerCase()) ||
      a.managedAgencyId?.toLowerCase().includes(search.toLowerCase());
    const matchAgency = agencyFilter === 'all' || a.managedAgencyId === agencyFilter;
    const matchStatus = statusFilter === 'all' ||
      (statusFilter === 'active' && a.status !== 'suspended') ||
      (statusFilter === 'suspended' && a.status === 'suspended');
    return matchSearch && matchAgency && matchStatus;
  }), [allAgents, search, agencyFilter, statusFilter]);

  const total = allAgents.length;
  const active = allAgents.filter(a => a.status !== 'suspended').length;
  const suspended = allAgents.filter(a => a.status === 'suspended').length;
  const agencies = uniqueAgencies.length;

  const handleSuspend = async (agent: SubAgent, suspend: boolean) => {
    if (!firestore) return;
    setActionId(agent.id);
    try {
      await updateDoc(doc(firestore, 'users', agent.id), {
        status: suspend ? 'suspended' : 'active',
        updatedAt: serverTimestamp(),
      });
      toast({ title: suspend ? 'Account Suspended' : 'Account Reactivated', description: `${agent.name || agent.email} has been ${suspend ? 'suspended from scanning tickets' : 'reactivated'}.` });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    } finally { setActionId(null); }
  };

  const handleDelete = async (agent: SubAgent) => {
    if (!firestore) return;
    setActionId(agent.id);
    try {
      await deleteDoc(doc(firestore, 'users', agent.id));
      toast({ title: 'Sub-Agent Removed', description: `${agent.name || agent.email} has been permanently removed.` });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    } finally { setActionId(null); }
  };

  const handleCreate = async () => {
    if (!user || !auth?.currentUser) return;
    if (!createForm.email || !createForm.password || !createForm.name || !createForm.agencyId || !createForm.stationName) {
      toast({ variant: 'destructive', title: 'Missing Fields', description: 'All fields except phone are required.' });
      return;
    }
    setIsCreating(true);
    try {
      const idToken = await auth.currentUser!.getIdToken();
      const res = await fetch('/api/agency/create-sub-manager', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${idToken}` },
        body: JSON.stringify({
          email: createForm.email,
          password: createForm.password,
          name: createForm.name,
          agencyId: createForm.agencyId,
          stationName: createForm.stationName,
          phoneNumber: createForm.phoneNumber,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to create sub-agent');
      toast({ title: 'Sub-Agent Created', description: `${createForm.name} can now log in and scan tickets.` });
      setCreateForm(defaultCreate);
      setIsCreateOpen(false);
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Creation Failed', description: e.message });
    } finally { setIsCreating(false); }
  };

  const formChange = (key: keyof CreateForm, value: string) => setCreateForm(prev => ({ ...prev, [key]: value }));

  return (
    <div className="w-full space-y-8 animate-in fade-in duration-700">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link href="/admin/management/stations">
            <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50"><ArrowLeft size={18} /></Button>
          </Link>
          <div className="size-14 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-xl shadow-primary/5 border border-primary/10">
            <Users size={28} />
          </div>
          <div>
            <h2 className="text-3xl font-black uppercase tracking-tighter">Sub-Agent Registry</h2>
            <p className="text-xs font-bold uppercase tracking-widest mt-1 opacity-60">Station managers & ticket validators across all agencies</p>
          </div>
        </div>
        <Button onClick={() => setIsCreateOpen(true)} className="h-12 px-8 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-sm shadow-xl shadow-primary/20 gap-3 transition-all active:scale-[0.98]">
          <Plus size={18} /> Create Sub-Agent
        </Button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Total Sub-Agents', value: total, color: 'text-foreground', bg: 'bg-secondary/50' },
          { label: 'Active Validators', value: active, color: 'text-emerald-600', bg: 'bg-emerald-500/10' },
          { label: 'Suspended', value: suspended, color: 'text-red-600', bg: 'bg-red-500/10' },
          { label: 'Agencies Covered', value: agencies, color: 'text-primary', bg: 'bg-primary/10' },
        ].map(stat => (
          <div key={stat.label} className={cn('rounded-2xl p-5 border border-border/50', stat.bg)}>
            <p className={cn('text-3xl font-black tracking-tighter leading-none', stat.color)}>{stat.value}</p>
            <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground mt-2">{stat.label}</p>
          </div>
        ))}
      </div>

      {/* Notice */}
      <div className="flex items-start gap-4 p-5 rounded-2xl bg-primary/5 border border-primary/20">
        <div className="size-9 rounded-xl bg-primary/15 flex items-center justify-center text-primary shrink-0"><QrCode size={18} /></div>
        <div>
          <p className="text-xs font-black uppercase tracking-widest text-foreground">Sub-agents log in via the Agency portal and scan tickets at <code className="bg-secondary px-1.5 py-0.5 rounded-lg text-[10px]">/agency/scan</code></p>
          <p className="text-[10px] text-muted-foreground mt-1 font-bold">Their scanning permission is tied to their account status — suspending an account immediately revokes scanner access.</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Search by name, email, station, or agency..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9 h-11 rounded-xl bg-card border-border/50 text-sm font-medium" />
        </div>
        {uniqueAgencies.length > 0 && (
          <Select value={agencyFilter} onValueChange={setAgencyFilter}>
            <SelectTrigger className="h-11 w-auto min-w-[200px] rounded-xl bg-card border-border/50 font-bold text-xs"><SelectValue placeholder="All Agencies" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Agencies</SelectItem>
              {uniqueAgencies.map(id => (
                <SelectItem key={id!} value={id!}>
                  {agencyNameById[id!] || `Agency ···${id!.slice(-6)}`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <div className="flex gap-2">
          {(['all', 'active', 'suspended'] as const).map(s => (
            <Button key={s} size="sm" onClick={() => setStatusFilter(s)} className={cn('h-11 rounded-xl text-[10px] font-black uppercase tracking-widest px-4', statusFilter === s ? 'bg-primary text-white shadow-lg shadow-primary/20' : 'bg-card border border-border/50 text-muted-foreground hover:border-primary/30')}>{s}</Button>
          ))}
        </div>
      </div>

      {/* Table */}
      <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2.5rem]">
        <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6 px-8">
          <CardTitle className="text-xl font-black uppercase tracking-tight flex items-center gap-3">
            <UserCheck size={20} className="text-primary" /> Agents ({filtered.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-20 flex justify-center"><LoadingSpinner /></div>
          ) : filtered.length === 0 ? (
            <div className="py-24 flex flex-col items-center gap-4 opacity-30">
              <Users size={48} />
              <p className="text-xs font-black uppercase tracking-widest">No sub-agents found</p>
              <p className="text-[10px] text-muted-foreground text-center max-w-xs">Sub-agents are created by agency managers or directly here by admins</p>
            </div>
          ) : (
            <div className="divide-y divide-border/30">
              {filtered.map(agent => {
                const name = agent.name || agent.displayName || 'Unknown';
                const isSuspended = agent.status === 'suspended';
                const createdAt = agent.createdAt?.toDate ? agent.createdAt.toDate() : null;
                return (
                  <div key={agent.id} className="flex items-center gap-4 p-5 hover:bg-secondary/20 transition-all group">
                    <div className={cn(
                      'size-12 rounded-2xl flex items-center justify-center shrink-0 font-black text-base border',
                      isSuspended
                        ? 'bg-red-500/10 text-red-500 border-red-500/20'
                        : 'bg-gradient-to-br from-primary/20 to-primary/10 text-primary border-primary/20'
                    )}>
                      {name.charAt(0).toUpperCase()}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="font-black text-sm">{name}</span>
                        <Badge className={cn('text-[8px] font-black uppercase h-5 px-2 border-none', isSuspended ? 'bg-red-500/15 text-red-600' : 'bg-emerald-500/15 text-emerald-600')}>
                          {isSuspended ? <Lock size={8} className="mr-1" /> : <QrCode size={8} className="mr-1" />}
                          {isSuspended ? 'Suspended' : 'Scanner Active'}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-muted-foreground font-bold">
                        {agent.email && <span className="flex items-center gap-1"><Mail size={9} />{agent.email}</span>}
                        {agent.phoneNumber && <span className="flex items-center gap-1"><Phone size={9} />{agent.phoneNumber}</span>}
                        {agent.stationName && (
                          <span className="flex items-center gap-1 text-primary font-black"><Building2 size={9} />{agent.stationName}</span>
                        )}
                        {agent.managedAgencyId && (
                          <span className="opacity-70 font-bold">
                            <Building2 size={9} className="inline mr-1" />
                            {agencyNameById[agent.managedAgencyId] || `Agency ···${agent.managedAgencyId.slice(-8)}`}
                          </span>
                        )}
                        {createdAt && <span className="opacity-40">Joined {format(createdAt, 'MMM d, yyyy')}</span>}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 w-8 p-0 rounded-xl opacity-0 group-hover:opacity-100 transition-all"
                        onClick={() => setViewAgent(agent)}
                      >
                        <Eye size={14} />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={actionId === agent.id}
                        onClick={() => handleSuspend(agent, !isSuspended)}
                        className={cn('h-8 px-3 rounded-xl text-[9px] font-black uppercase opacity-0 group-hover:opacity-100 transition-all', isSuspended ? 'text-emerald-600 border-emerald-500/30 hover:bg-emerald-500/10' : 'text-amber-600 border-amber-500/30 hover:bg-amber-500/10')}
                      >
                        {isSuspended ? <><Unlock size={10} className="mr-1" />Activate</> : <><Lock size={10} className="mr-1" />Suspend</>}
                      </Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" className="h-8 w-8 p-0 hover:bg-secondary rounded-xl opacity-0 group-hover:opacity-100 transition-all"><MoreHorizontal size={16} /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-52 rounded-2xl p-2 shadow-2xl border-border/50">
                          <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground px-3 py-2">Agent Actions</DropdownMenuLabel>
                          <DropdownMenuItem onSelect={() => setViewAgent(agent)} className="gap-3 py-3 px-3 rounded-xl cursor-pointer font-bold"><Eye size={14} /> View Profile</DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => handleSuspend(agent, !isSuspended)} className={cn('gap-3 py-3 px-3 rounded-xl cursor-pointer font-bold', isSuspended ? 'text-emerald-600' : 'text-amber-600')}>
                            {isSuspended ? <><Unlock size={14} /> Reactivate Account</> : <><Lock size={14} /> Suspend Account</>}
                          </DropdownMenuItem>
                          <DropdownMenuSeparator className="my-1.5 opacity-50" />
                          <DropdownMenuItem onSelect={() => handleDelete(agent)} className="text-destructive font-bold gap-3 py-3 px-3 rounded-xl cursor-pointer"><Trash2 size={14} /> Remove Permanently</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create Sub-Agent Dialog */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="max-w-lg rounded-[2.5rem] p-0 overflow-hidden border-none shadow-2xl">
          <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10">
            <DialogTitle className="text-2xl font-black uppercase tracking-tighter flex items-center gap-3"><Plus className="text-primary size-6" /> Create Sub-Agent</DialogTitle>
            <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">
              Create a station manager account. They'll log in via the agency portal and use the QR scanner.
            </DialogDescription>
          </DialogHeader>
          <div className="p-8 space-y-5 max-h-[60vh] overflow-y-auto no-scrollbar">
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Full Name *</Label>
              <Input value={createForm.name} onChange={e => formChange('name', e.target.value)} placeholder="Agent full name" className="h-12 bg-secondary/50 border-none rounded-xl font-bold" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Email *</Label>
                <Input type="email" value={createForm.email} onChange={e => formChange('email', e.target.value)} placeholder="agent@email.com" className="h-12 bg-secondary/50 border-none rounded-xl font-bold" />
              </div>
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Password *</Label>
                <Input type="password" value={createForm.password} onChange={e => formChange('password', e.target.value)} placeholder="Min. 6 characters" className="h-12 bg-secondary/50 border-none rounded-xl font-bold" />
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Agency *</Label>
              {allAgencies.length === 0 ? (
                <Input value={createForm.agencyId} onChange={e => formChange('agencyId', e.target.value)} placeholder="No agencies found — paste agency UID" className="h-12 bg-secondary/50 border-none rounded-xl font-mono font-bold text-xs" />
              ) : (
                <Select value={createForm.agencyId} onValueChange={(v) => formChange('agencyId', v)}>
                  <SelectTrigger className="h-12 bg-secondary/50 border-none rounded-xl font-bold text-sm">
                    <SelectValue placeholder="Select an agency" />
                  </SelectTrigger>
                  <SelectContent className="max-h-72">
                    {allAgencies.map(a => (
                      <SelectItem key={a.id} value={a.id}>
                        <div className="flex items-center gap-2">
                          <Building2 size={12} className="text-primary" />
                          <span className="font-bold">{a.name || `Agency ···${a.id.slice(-6)}`}</span>
                          {a.isVerified && <CheckCircle2 size={11} className="text-emerald-500" />}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              {createForm.agencyId && (
                <p className="text-[9px] font-mono text-muted-foreground opacity-60">UID: {createForm.agencyId}</p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Station Name *</Label>
                <Input value={createForm.stationName} onChange={e => formChange('stationName', e.target.value)} placeholder="e.g. Douala Nord Station" className="h-12 bg-secondary/50 border-none rounded-xl font-bold" />
              </div>
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Phone (optional)</Label>
                <Input value={createForm.phoneNumber} onChange={e => formChange('phoneNumber', e.target.value)} placeholder="+237 6XX XXX XXX" className="h-12 bg-secondary/50 border-none rounded-xl font-bold" />
              </div>
            </div>
            <div className="flex items-start gap-3 p-4 rounded-2xl bg-primary/5 border border-primary/20">
              <ShieldCheck size={16} className="text-primary shrink-0 mt-0.5" />
              <p className="text-[10px] font-bold text-muted-foreground leading-relaxed">The sub-agent will receive login credentials via email and can access the agency scanner at <strong>/agency/scan</strong>.</p>
            </div>
            <Button onClick={handleCreate} disabled={isCreating} className="w-full h-14 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-sm shadow-xl shadow-primary/20 transition-all active:scale-[0.98]">
              {isCreating ? <><Zap size={16} className="animate-pulse mr-2" /> Creating Account…</> : 'Create Sub-Agent Account'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* View Agent Dialog */}
      <Dialog open={!!viewAgent} onOpenChange={open => !open && setViewAgent(null)}>
        <DialogContent className="max-w-md rounded-[2.5rem] p-0 overflow-hidden border-none shadow-2xl">
          <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10">
            <DialogTitle className="text-2xl font-black uppercase tracking-tighter">Agent Profile</DialogTitle>
          </DialogHeader>
          {viewAgent && (
            <div className="p-8 space-y-4">
              <div className={cn('size-20 rounded-[1.5rem] flex items-center justify-center font-black text-3xl border mx-auto', viewAgent.status === 'suspended' ? 'bg-red-500/10 text-red-500 border-red-500/20' : 'bg-primary/10 text-primary border-primary/20')}>
                {(viewAgent.name || viewAgent.displayName || 'A').charAt(0).toUpperCase()}
              </div>
              <div className="text-center space-y-1">
                <p className="font-black text-xl uppercase tracking-tighter">{viewAgent.name || viewAgent.displayName || 'Unknown'}</p>
                <Badge className={cn('text-[8px] font-black uppercase border-none', viewAgent.status === 'suspended' ? 'bg-red-500/15 text-red-600' : 'bg-emerald-500/15 text-emerald-600')}>
                  {viewAgent.status === 'suspended' ? 'Suspended' : 'Scanner Active'}
                </Badge>
              </div>
              <div className="space-y-3 pt-2">
                {[
                  { label: 'User ID', value: viewAgent.id, mono: true },
                  { label: 'Email', value: viewAgent.email },
                  { label: 'Phone', value: viewAgent.phoneNumber },
                  { label: 'Assigned Station', value: viewAgent.stationName },
                  { label: 'Agency ID', value: viewAgent.managedAgencyId, mono: true },
                ].map(row => row.value ? (
                  <div key={row.label} className="flex justify-between items-start gap-4 p-3 rounded-xl bg-secondary/30">
                    <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground shrink-0">{row.label}</span>
                    <span className={cn('text-xs font-bold text-right break-all', row.mono ? 'font-mono text-[10px]' : '')}>{row.value}</span>
                  </div>
                ) : null)}
              </div>
              <div className="flex gap-3 pt-2">
                <Button variant="outline" className="flex-1 h-12 rounded-2xl font-black uppercase tracking-widest text-xs" onClick={() => setViewAgent(null)}>Close</Button>
                <Button className={cn('flex-1 h-12 rounded-2xl font-black uppercase tracking-widest text-xs', viewAgent.status === 'suspended' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-amber-600 hover:bg-amber-700')}
                  onClick={() => { handleSuspend(viewAgent, viewAgent.status !== 'suspended'); setViewAgent(null); }}>
                  {viewAgent.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
