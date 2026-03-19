'use client';

/**
 * @fileOverview EataLyft Horizon — High-Authority Fleet Audit Terminal.
 * Admin-level oversight for ALL transport agency fleet assets.
 * Uses server-side getAllFleetAssetsAction to read fleet/{agencyId}/assets
 * and adminApproveFleetAsset / adminRejectFleetAsset / adminUpdateFleetAsset / adminDeleteFleetAsset.
 */

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Bus, ShieldCheck, CheckCircle2, XCircle, Activity, Clock,
  Building2, Search, RefreshCw, Loader2, AlertTriangle,
  Users, Calendar, Hash, ChevronRight, X, Edit, Trash2, Save
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import {
  adminApproveFleetAsset,
  adminRejectFleetAsset,
  adminUpdateFleetAsset,
  adminDeleteFleetAsset,
  getAllFleetAssetsAction,
} from '../../admin-actions';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import Image from 'next/image';
import { format } from 'date-fns';

type FleetAsset = {
  id: string;
  agencyId: string;
  agencyName?: string;
  photoUrl?: string;
  status: string;
  vehicleDetails: {
    model: string;
    licensePlate: string;
    type: string;
    seater: number;
    year?: string;
  };
  createdAt?: any;
  rejectionReason?: string;
};

type EditForm = {
  model: string;
  licensePlate: string;
  year: string;
  seater: string;
};

const STATUS_CFG: Record<string, { color: string; icon: React.ElementType; label: string }> = {
  available:            { color: 'bg-green-500/10 text-green-600 border-green-500/20',   icon: CheckCircle2,  label: 'Available' },
  pending_verification: { color: 'bg-orange-500/10 text-orange-500 border-orange-500/20', icon: Clock,         label: 'Pending Review' },
  maintenance:          { color: 'bg-yellow-500/10 text-yellow-600 border-yellow-500/20', icon: AlertTriangle, label: 'Maintenance' },
  occupied:             { color: 'bg-blue-500/10 text-blue-600 border-blue-500/20',       icon: Activity,      label: 'In Service' },
  rejected:             { color: 'bg-red-500/10 text-red-600 border-red-500/20',          icon: XCircle,       label: 'Rejected' },
};

const getStatusCfg = (s: string) =>
  STATUS_CFG[s] ?? { color: 'bg-secondary text-muted-foreground border-border/50', icon: Clock, label: s };

const safeDate = (val: any): Date | null => {
  if (!val) return null;
  if (typeof val.toDate === 'function') return val.toDate();
  if (val._seconds) return new Date(val._seconds * 1000);
  try { return new Date(val); } catch { return null; }
};

export default function AdminFleetAuditPage() {
  const { toast } = useToast();
  const [assets, setAssets]               = useState<FleetAsset[]>([]);
  const [isLoading, setIsLoading]         = useState(true);
  const [selectedAsset, setSelectedAsset] = useState<FleetAsset | null>(null);
  const [isDialogOpen, setIsDialogOpen]   = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [searchQuery, setSearchQuery]     = useState('');
  const [filterStatus, setFilterStatus]   = useState('all');
  const [rejectReason, setRejectReason]   = useState('');
  const [showRejectInput, setShowRejectInput] = useState(false);
  const [isEditing, setIsEditing]         = useState(false);
  const [editForm, setEditForm]           = useState<EditForm>({ model: '', licensePlate: '', year: '', seater: '' });

  const loadAssets = useCallback(async () => {
    setIsLoading(true);
    try {
      const result = await getAllFleetAssetsAction();
      if (result.success) {
        setAssets(result.assets as FleetAsset[]);
      } else {
        toast({ variant: 'destructive', title: 'Sync Failed', description: (result as any).error || 'Could not load fleet assets.' });
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Network Error', description: err.message });
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  useEffect(() => { loadAssets(); }, [loadAssets]);

  useEffect(() => {
    const interval = setInterval(() => { loadAssets(); }, 45_000);
    return () => clearInterval(interval);
  }, [loadAssets]);

  const filtered = useMemo(() => {
    let list = assets.filter(a => a.id !== '_init');
    if (filterStatus !== 'all') list = list.filter(a => a.status === filterStatus);
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(a =>
        a.vehicleDetails?.model?.toLowerCase().includes(q) ||
        a.vehicleDetails?.licensePlate?.toLowerCase().includes(q) ||
        (a.agencyName || '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [assets, filterStatus, searchQuery]);

  const counts = useMemo(() => {
    const real = assets.filter(a => a.id !== '_init');
    return {
      total:    real.length,
      pending:  real.filter(a => a.status === 'pending_verification').length,
      approved: real.filter(a => a.status === 'available').length,
      rejected: real.filter(a => a.status === 'rejected').length,
    };
  }, [assets]);

  const updateLocalAsset = (id: string, patch: Partial<FleetAsset>) =>
    setAssets(prev => prev.map(a => a.id === id ? { ...a, ...patch } : a));

  const removeLocalAsset = (id: string) =>
    setAssets(prev => prev.filter(a => a.id !== id));

  const handleApprove = async (asset: FleetAsset) => {
    if (!asset.agencyId || asset.agencyId === 'unknown') {
      toast({ variant: 'destructive', title: 'Cannot Approve', description: 'Agency ID is missing from this asset record.' });
      return;
    }
    setActionLoading('approve');
    try {
      const res = await adminApproveFleetAsset(asset.agencyId, asset.id);
      if (res.success) {
        toast({ title: '✓ Asset Approved', description: `${asset.vehicleDetails?.model} is now active in the fleet.` });
        updateLocalAsset(asset.id, { status: 'available' });
        setIsDialogOpen(false);
      } else {
        throw new Error((res as any).error || 'Update failed');
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Approval Failed', description: err.message });
    } finally {
      setActionLoading(null);
    }
  };

  const handleReject = async (asset: FleetAsset) => {
    if (!showRejectInput) { setShowRejectInput(true); return; }
    if (!rejectReason.trim()) {
      toast({ variant: 'destructive', title: 'Reason Required', description: 'Please enter a rejection reason before confirming.' });
      return;
    }
    if (!asset.agencyId || asset.agencyId === 'unknown') {
      toast({ variant: 'destructive', title: 'Cannot Reject', description: 'Agency ID is missing from this asset.' });
      return;
    }
    setActionLoading('reject');
    try {
      const res = await adminRejectFleetAsset(asset.agencyId, asset.id, rejectReason);
      if (res.success) {
        toast({ title: 'Asset Rejected', description: 'Agency will be notified.' });
        updateLocalAsset(asset.id, { status: 'rejected', rejectionReason: rejectReason });
        setIsDialogOpen(false);
        setRejectReason('');
        setShowRejectInput(false);
      } else {
        throw new Error((res as any).error || 'Update failed');
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Rejection Failed', description: err.message });
    } finally {
      setActionLoading(null);
    }
  };

  const handleMarkMaintenance = async (asset: FleetAsset) => {
    if (!asset.agencyId || asset.agencyId === 'unknown') return;
    setActionLoading('maint');
    try {
      const res = await adminUpdateFleetAsset(asset.agencyId, asset.id, { status: 'maintenance' });
      if (res.success) {
        toast({ title: 'Status Updated', description: 'Asset marked as under maintenance.' });
        updateLocalAsset(asset.id, { status: 'maintenance' });
        setIsDialogOpen(false);
      } else {
        throw new Error((res as any).error || 'Update failed');
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Update Failed', description: err.message });
    } finally {
      setActionLoading(null);
    }
  };

  const handleSaveEdit = async (asset: FleetAsset) => {
    if (!asset.agencyId || asset.agencyId === 'unknown') return;
    setActionLoading('edit');
    try {
      const updatedVehicleDetails = {
        ...asset.vehicleDetails,
        model: editForm.model,
        licensePlate: editForm.licensePlate,
        year: editForm.year,
        seater: Number(editForm.seater),
      };
      const res = await adminUpdateFleetAsset(asset.agencyId, asset.id, {
        firstName: editForm.model,
        vehicleDetails: updatedVehicleDetails,
      });
      if (res.success) {
        toast({ title: 'Asset Updated', description: 'Vehicle details have been saved.' });
        updateLocalAsset(asset.id, { vehicleDetails: updatedVehicleDetails });
        setSelectedAsset(prev => prev ? { ...prev, vehicleDetails: updatedVehicleDetails } : null);
        setIsEditing(false);
      } else {
        throw new Error((res as any).error || 'Update failed');
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Edit Failed', description: err.message });
    } finally {
      setActionLoading(null);
    }
  };

  const handleDelete = async (asset: FleetAsset) => {
    if (!asset.agencyId || asset.agencyId === 'unknown') return;
    if (!confirm(`Permanently delete "${asset.vehicleDetails?.model}"? This cannot be undone.`)) return;
    setActionLoading('delete');
    try {
      const res = await adminDeleteFleetAsset(asset.agencyId, asset.id);
      if (res.success) {
        toast({ title: 'Asset Deleted', description: 'Vehicle has been removed from the fleet registry.' });
        removeLocalAsset(asset.id);
        setIsDialogOpen(false);
      } else {
        throw new Error((res as any).error || 'Delete failed');
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Delete Failed', description: err.message });
    } finally {
      setActionLoading(null);
    }
  };

  const openAsset = (asset: FleetAsset) => {
    setSelectedAsset(asset);
    setIsDialogOpen(true);
    setShowRejectInput(false);
    setRejectReason('');
    setIsEditing(false);
    setEditForm({
      model: asset.vehicleDetails?.model || '',
      licensePlate: asset.vehicleDetails?.licensePlate || '',
      year: asset.vehicleDetails?.year || '',
      seater: String(asset.vehicleDetails?.seater || ''),
    });
  };

  if (isLoading) return <LoadingSpinner />;

  return (
    <div className="flex flex-col h-full bg-background animate-in fade-in duration-700">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-card border-b border-border/50 px-8 py-4 flex items-center justify-between shrink-0 gap-4">
        <div className="flex items-center gap-4">
          <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shadow-lg border border-primary/5">
            <Bus size={24} />
          </div>
          <div>
            <h1 className="text-2xl font-black uppercase tracking-tighter leading-none">Fleet Audit Terminal</h1>
            <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em] mt-1 opacity-60">
              {counts.total} vehicles · {counts.pending} awaiting review
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative group w-64 hidden md:block">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
            <Input
              className="h-11 pl-11 rounded-2xl bg-secondary/50 border-none text-[10px] font-black uppercase tracking-widest"
              placeholder="Model, plate, or agency..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
          </div>
          <Button onClick={loadAssets} variant="ghost" size="icon" className="size-11 rounded-2xl bg-secondary/50 hover:bg-secondary">
            <RefreshCw size={18} />
          </Button>
        </div>
      </header>

      {/* KPI + filter bar */}
      <div className="border-b border-border/50 bg-card px-8 py-3 flex items-center gap-6 overflow-x-auto no-scrollbar">
        {[
          { label: 'Total',   value: counts.total,    color: 'text-foreground' },
          { label: 'Pending', value: counts.pending,  color: 'text-orange-500' },
          { label: 'Active',  value: counts.approved, color: 'text-green-600' },
          { label: 'Rejected',value: counts.rejected, color: 'text-destructive' },
        ].map(({ label, value, color }, i) => (
          <React.Fragment key={label}>
            <div>
              <p className={cn('text-2xl font-black tracking-tighter leading-none', color)}>{value}</p>
              <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground opacity-60">{label}</p>
            </div>
            {i < 3 && <div className="w-px h-8 bg-border/50" />}
          </React.Fragment>
        ))}
        <div className="ml-auto flex items-center gap-2 shrink-0 flex-wrap">
          {[
            { id: 'all', label: 'All' },
            { id: 'pending_verification', label: 'Pending' },
            { id: 'available', label: 'Active' },
            { id: 'maintenance', label: 'Maintenance' },
            { id: 'rejected', label: 'Rejected' },
          ].map(({ id, label }) => (
            <button
              key={id}
              onClick={() => setFilterStatus(id)}
              className={cn(
                'px-3 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all',
                filterStatus === id ? 'bg-primary text-white' : 'bg-secondary text-muted-foreground hover:text-foreground'
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <main className="flex-1 overflow-y-auto p-8">
        {counts.pending > 0 && filterStatus === 'all' && (
          <div className="mb-6 p-4 rounded-2xl bg-orange-500/10 border border-orange-500/20 flex items-center gap-4">
            <div className="size-10 rounded-xl bg-orange-500/20 flex items-center justify-center shrink-0">
              <Clock size={20} className="text-orange-500" />
            </div>
            <div className="flex-1">
              <p className="font-black text-sm uppercase tracking-tighter text-orange-600">
                {counts.pending} Fleet Asset{counts.pending !== 1 ? 's' : ''} Awaiting Admin Review
              </p>
              <p className="text-[10px] font-bold text-muted-foreground mt-0.5">
                Agencies have submitted vehicles pending your verification and approval.
              </p>
            </div>
            <button onClick={() => setFilterStatus('pending_verification')} className="text-[10px] font-black uppercase tracking-widest text-orange-500 hover:underline shrink-0">
              Show Pending →
            </button>
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="py-40 text-center opacity-20 grayscale flex flex-col items-center gap-6">
            <Bus size={64} />
            <h3 className="text-xl font-black uppercase tracking-[0.4em]">
              {filterStatus !== 'all' ? `No ${filterStatus.replace('_', ' ')} assets` : 'No fleet assets registered yet'}
            </h3>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {filtered.map(asset => {
              const cfg = getStatusCfg(asset.status);
              const StatusIcon = cfg.icon;
              const isPending = asset.status === 'pending_verification';
              const createdDate = safeDate(asset.createdAt);

              return (
                <div
                  key={`${asset.agencyId}-${asset.id}`}
                  onClick={() => openAsset(asset)}
                  className={cn(
                    'group relative flex flex-col gap-5 p-6 rounded-[2.5rem] bg-card border hover:border-primary/30 transition-all duration-500 shadow-sm hover:shadow-xl cursor-pointer active:scale-[0.98] overflow-hidden',
                    isPending ? 'border-orange-500/30' : 'border-border/50'
                  )}
                >
                  {isPending && <div className="absolute top-0 left-0 w-full h-1 bg-orange-500 opacity-60" />}

                  <div className="aspect-video rounded-2xl overflow-hidden bg-secondary border border-border/50 relative">
                    {asset.photoUrl ? (
                      <Image src={asset.photoUrl} alt={asset.vehicleDetails?.model || ''} fill className="object-cover" />
                    ) : (
                      <div className="flex items-center justify-center h-full">
                        <Bus size={40} className="text-muted-foreground opacity-20" />
                      </div>
                    )}
                    <div className="absolute top-2 right-2">
                      <Badge variant="outline" className={cn('text-[8px] font-black uppercase border px-2 h-5', cfg.color)}>
                        <StatusIcon size={8} className="mr-1" />{cfg.label}
                      </Badge>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-black text-base uppercase tracking-tighter leading-none text-foreground truncate">
                          {asset.vehicleDetails?.model || 'Unknown Model'}
                        </h3>
                        <p className="font-mono text-[10px] font-black text-primary mt-1 tracking-widest">
                          {asset.vehicleDetails?.licensePlate || '—'}
                        </p>
                      </div>
                      <ChevronRight size={16} className="opacity-20 group-hover:opacity-60 shrink-0 mt-1 transition-opacity" />
                    </div>

                    <div className="flex items-center gap-1 text-[9px] font-black uppercase tracking-widest text-muted-foreground opacity-60">
                      <Building2 size={10} />
                      <span className="truncate">{asset.agencyName || 'Unknown Agency'}</span>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground opacity-50 flex items-center gap-1">
                        <Users size={9} /> {asset.vehicleDetails?.seater || '?'}
                      </span>
                      {asset.vehicleDetails?.year && (
                        <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground opacity-50 flex items-center gap-1">
                          <Calendar size={9} /> {asset.vehicleDetails.year}
                        </span>
                      )}
                      {createdDate && (
                        <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground opacity-50 flex items-center gap-1">
                          <Hash size={9} /> {format(createdDate, 'MMM d')}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Asset Audit Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={open => {
        setIsDialogOpen(open);
        if (!open) { setShowRejectInput(false); setRejectReason(''); setIsEditing(false); }
      }}>
        <DialogContent className="max-w-2xl rounded-[2.5rem] p-0 overflow-hidden border-none shadow-2xl">
          <DialogHeader className="sr-only">
            <DialogTitle>Fleet Asset Audit</DialogTitle>
            <DialogDescription>Review and manage this fleet vehicle</DialogDescription>
          </DialogHeader>
          {selectedAsset && (
            <div>
              {/* Hero */}
              <div className="relative h-52 bg-secondary overflow-hidden">
                {selectedAsset.photoUrl ? (
                  <Image src={selectedAsset.photoUrl} alt="" fill className="object-cover opacity-90" />
                ) : (
                  <div className="flex items-center justify-center h-full"><Bus size={64} className="text-muted-foreground opacity-20" /></div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
                <div className="absolute bottom-4 left-6 right-14">
                  <Badge variant="outline" className={cn('text-[8px] font-black uppercase border px-2 h-5 mb-2', getStatusCfg(selectedAsset.status).color)}>
                    {getStatusCfg(selectedAsset.status).label}
                  </Badge>
                  <h2 className="text-white text-2xl font-black uppercase tracking-tighter leading-none">
                    {selectedAsset.vehicleDetails?.model}
                  </h2>
                  <p className="text-white/60 font-mono text-xs tracking-widest mt-1">{selectedAsset.vehicleDetails?.licensePlate}</p>
                </div>
                <div className="absolute top-4 right-4 flex items-center gap-2">
                  <button
                    onClick={e => { e.stopPropagation(); setIsEditing(v => !v); }}
                    className={cn(
                      'size-8 rounded-full flex items-center justify-center text-white transition-colors',
                      isEditing ? 'bg-primary' : 'bg-black/50 hover:bg-black/70'
                    )}
                  >
                    <Edit size={14} />
                  </button>
                  <button onClick={() => setIsDialogOpen(false)} className="size-8 rounded-full bg-black/50 flex items-center justify-center text-white hover:bg-black/70">
                    <X size={14} />
                  </button>
                </div>
              </div>

              <div className="p-6 space-y-4">
                {/* Agency */}
                <div className="flex items-center gap-4 p-4 rounded-2xl bg-secondary/30 border border-border/50">
                  <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                    <Building2 size={20} className="text-primary" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Agency</p>
                    <p className="font-black text-sm uppercase tracking-tighter truncate">{selectedAsset.agencyName || 'Unknown Agency'}</p>
                    <p className="text-[9px] font-mono text-muted-foreground opacity-60 truncate">{selectedAsset.agencyId}</p>
                  </div>
                  {(!selectedAsset.agencyId || selectedAsset.agencyId === 'unknown') && (
                    <div className="ml-auto flex items-center gap-2 px-3 py-2 rounded-xl bg-yellow-500/10 border border-yellow-500/20">
                      <AlertTriangle size={14} className="text-yellow-500" />
                      <span className="text-[9px] font-black uppercase tracking-widest text-yellow-600">Missing ID</span>
                    </div>
                  )}
                </div>

                {/* Edit Form */}
                {isEditing ? (
                  <div className="space-y-4 p-4 rounded-2xl bg-secondary/30 border border-primary/20 animate-in slide-in-from-top-2">
                    <p className="text-[9px] font-black uppercase tracking-widest text-primary">Edit Vehicle Details</p>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="col-span-2 space-y-1">
                        <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Model</Label>
                        <Input
                          value={editForm.model}
                          onChange={e => setEditForm(f => ({ ...f, model: e.target.value }))}
                          className="h-11 rounded-xl bg-background border-border/50 font-bold"
                          placeholder="e.g. Marcopolo Paradiso"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">License Plate</Label>
                        <Input
                          value={editForm.licensePlate}
                          onChange={e => setEditForm(f => ({ ...f, licensePlate: e.target.value }))}
                          className="h-11 rounded-xl bg-background border-border/50 font-black uppercase tracking-widest"
                          placeholder="LT-000-XX"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Year</Label>
                        <Input
                          value={editForm.year}
                          onChange={e => setEditForm(f => ({ ...f, year: e.target.value }))}
                          type="number"
                          className="h-11 rounded-xl bg-background border-border/50 font-black"
                          placeholder="2024"
                        />
                      </div>
                      <div className="col-span-2 space-y-1">
                        <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Capacity (Seats)</Label>
                        <select
                          value={editForm.seater}
                          onChange={e => setEditForm(f => ({ ...f, seater: e.target.value }))}
                          className="w-full h-11 rounded-xl bg-background border border-border/50 font-black text-sm px-3 outline-none focus:ring-1 focus:ring-primary"
                        >
                          <option value="75">75 Seats</option>
                          <option value="65">65 Seats</option>
                          <option value="50">50 Seats</option>
                          <option value="30">30 Seats</option>
                          <option value="18">18 Seats</option>
                        </select>
                      </div>
                    </div>
                  </div>
                ) : (
                  /* Specs */
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {[
                      { label: 'Model',    value: selectedAsset.vehicleDetails?.model },
                      { label: 'Capacity', value: `${selectedAsset.vehicleDetails?.seater} seats` },
                      { label: 'Year',     value: selectedAsset.vehicleDetails?.year || 'N/A' },
                      { label: 'Type',     value: selectedAsset.vehicleDetails?.type || 'Bus' },
                    ].map(({ label, value }) => (
                      <div key={label} className="p-3 rounded-xl bg-secondary/30 border border-border/50">
                        <p className="text-[8px] font-black uppercase text-muted-foreground tracking-widest mb-1">{label}</p>
                        <p className="text-sm font-black uppercase tracking-tight truncate">{value}</p>
                      </div>
                    ))}
                  </div>
                )}

                {/* Existing rejection reason */}
                {selectedAsset.status === 'rejected' && selectedAsset.rejectionReason && !isEditing && (
                  <div className="p-4 rounded-2xl bg-destructive/5 border border-destructive/20">
                    <p className="text-[9px] font-black uppercase tracking-widest text-destructive mb-1">Rejection Reason on File</p>
                    <p className="text-sm font-medium">{selectedAsset.rejectionReason}</p>
                  </div>
                )}

                {/* Reject reason input */}
                {showRejectInput && !isEditing && (
                  <div className="p-4 rounded-2xl bg-destructive/5 border border-destructive/20 space-y-3 animate-in slide-in-from-top-2">
                    <p className="text-[9px] font-black uppercase tracking-widest text-destructive">Enter Rejection Reason</p>
                    <Input
                      value={rejectReason}
                      onChange={e => setRejectReason(e.target.value)}
                      placeholder="e.g. Missing vehicle registration, Poor condition..."
                      className="h-11 rounded-xl bg-background border-destructive/20 font-medium"
                    />
                  </div>
                )}

                {/* Missing agency ID warning */}
                {(!selectedAsset.agencyId || selectedAsset.agencyId === 'unknown') && (
                  <div className="p-4 rounded-2xl bg-yellow-500/5 border border-yellow-500/20">
                    <p className="text-[10px] font-black uppercase tracking-widest text-yellow-600 mb-1">⚠ Agency ID Missing</p>
                    <p className="text-xs font-medium text-muted-foreground">
                      This asset was saved before the agencyId field was tracked. Ask the agency to open their Fleet Manager and save any update — this will automatically add the agencyId field, enabling approval.
                    </p>
                  </div>
                )}

                {/* Actions */}
                {isEditing ? (
                  <div className="flex gap-3 pt-2">
                    <Button
                      variant="outline"
                      onClick={() => setIsEditing(false)}
                      disabled={!!actionLoading}
                      className="flex-1 h-14 rounded-2xl font-black uppercase tracking-widest text-[10px]"
                    >
                      <X size={16} className="mr-2" /> Cancel
                    </Button>
                    <Button
                      onClick={() => handleDelete(selectedAsset)}
                      disabled={!!actionLoading}
                      variant="outline"
                      className="h-14 rounded-2xl font-black uppercase tracking-widest text-[10px] border-destructive/30 bg-destructive/5 text-destructive hover:bg-destructive hover:text-white transition-all px-5"
                    >
                      {actionLoading === 'delete' ? <Loader2 className="size-4 animate-spin" /> : <Trash2 size={16} />}
                    </Button>
                    <Button
                      onClick={() => handleSaveEdit(selectedAsset)}
                      disabled={!!actionLoading}
                      className="flex-[2] h-14 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-[10px] shadow-xl gap-2 transition-all active:scale-[0.98]"
                    >
                      {actionLoading === 'edit' ? <Loader2 className="size-4 animate-spin" /> : <Save size={16} />}
                      Save Changes
                    </Button>
                  </div>
                ) : (
                  <div className="flex gap-3 pt-2">
                    <Button
                      variant="outline"
                      onClick={() => handleReject(selectedAsset)}
                      disabled={!!actionLoading}
                      className="flex-1 h-14 rounded-2xl border-destructive/30 bg-destructive/5 text-destructive font-black uppercase tracking-widest text-[10px] hover:bg-destructive hover:text-white transition-all"
                    >
                      {actionLoading === 'reject' ? <Loader2 className="size-4 animate-spin mr-2" /> : <XCircle size={16} className="mr-2" />}
                      {showRejectInput ? 'Confirm Reject' : 'Reject'}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => handleMarkMaintenance(selectedAsset)}
                      disabled={!!actionLoading}
                      className="h-14 rounded-2xl font-black uppercase tracking-widest text-[10px] transition-all px-5"
                    >
                      {actionLoading === 'maint' ? <Loader2 className="size-4 animate-spin" /> : <AlertTriangle size={16} />}
                    </Button>
                    <Button
                      onClick={() => handleApprove(selectedAsset)}
                      disabled={!!actionLoading}
                      className="flex-[2] h-14 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-[10px] shadow-xl gap-2 transition-all active:scale-[0.98]"
                    >
                      {actionLoading === 'approve' ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 size={16} />}
                      {selectedAsset.status === 'available' ? 'Re-Activate' : 'Approve & Activate'}
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
