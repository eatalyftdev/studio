'use client';

/**
 * @fileOverview EataLyft Horizon — Partner Wallet Registry.
 * Full-spectrum view of every ecosystem partner's wallet balance.
 * Covers drivers, agents, handymen, nannies, vendors, agencies, and hotels.
 */

import React, { useState, useMemo, useCallback } from 'react';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, doc, getDoc, updateDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import {
  Building2, Search, Activity, Wallet, Car, Truck, Wrench, Baby,
  Utensils, Bus, BedDouble, Loader2, ChevronRight, RefreshCw,
  TrendingUp, TrendingDown, Edit3, Check, X
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { adminAdjustWalletAction } from '@/app/admin/admin-actions';

type WalletDoc = {
  id: string;
  balance: number;
  updatedAt: any;
};

const ROLE_CONFIG: Record<string, { label: string; icon: React.ElementType; color: string; bg: string; collection: string }> = {
  driver:   { label: 'Pilot',      icon: Car,      color: 'text-red-500',     bg: 'bg-red-500/10',     collection: 'drivers'  },
  agent:    { label: 'Agent',      icon: Truck,    color: 'text-orange-500',  bg: 'bg-orange-500/10',  collection: 'agents'   },
  handyman: { label: 'Technician', icon: Wrench,   color: 'text-blue-500',    bg: 'bg-blue-500/10',    collection: 'handymen' },
  nanny:    { label: 'Caregiver',  icon: Baby,     color: 'text-violet-500',  bg: 'bg-violet-500/10',  collection: 'nannies'  },
  vendor:   { label: 'Vendor',     icon: Utensils, color: 'text-emerald-500', bg: 'bg-emerald-500/10', collection: 'vendors'  },
  agency:   { label: 'Agency',     icon: Bus,      color: 'text-yellow-500',  bg: 'bg-yellow-500/10',  collection: 'agencies' },
  hotel:    { label: 'Hotel',      icon: BedDouble,color: 'text-cyan-500',    bg: 'bg-cyan-500/10',    collection: 'hotels'   },
};

const PartnerIdentity = ({ uid }: { uid: string }) => {
  const firestore = useFirestore();
  const [data, setData] = React.useState<any>(null);
  const [role, setRole] = React.useState<string>('partner');

  React.useEffect(() => {
    if (!firestore || !uid) return;
    const tryCollections = ['drivers', 'agents', 'handymen', 'nannies', 'vendors', 'agencies', 'hotels'];
    const roleMap: Record<string, string> = {
      drivers: 'driver', agents: 'agent', handymen: 'handyman',
      nannies: 'nanny', vendors: 'vendor', agencies: 'agency', hotels: 'hotel',
    };
    (async () => {
      for (const coll of tryCollections) {
        const snap = await getDoc(doc(firestore, coll, uid));
        if (snap.exists()) {
          setData(snap.data());
          setRole(roleMap[coll]);
          return;
        }
      }
      const userSnap = await getDoc(doc(firestore, 'users', uid));
      if (userSnap.exists()) {
        setData(userSnap.data());
        setRole(userSnap.data().role || 'partner');
      }
    })();
  }, [firestore, uid]);

  const cfg = ROLE_CONFIG[role] || ROLE_CONFIG['vendor'];
  const Icon = cfg.icon;
  const displayName = data?.displayName || data?.name || data?.agencyName || data?.hotelName
    || `${data?.firstName || ''} ${data?.lastName || ''}`.trim() || uid.slice(0, 8);
  const email = data?.email || '';

  return (
    <div className="flex items-center gap-3 min-w-0">
      <Avatar className={cn('size-10 shrink-0 border', cfg.bg)}>
        <AvatarFallback className={cn('text-xs font-black', cfg.color, cfg.bg)}>
          <Icon className="size-4" />
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0">
        <p className="font-bold text-sm truncate">{displayName}</p>
        <p className="text-[10px] text-muted-foreground truncate">{email || uid.slice(0, 16) + '…'}</p>
      </div>
      <Badge variant="secondary" className={cn('text-[9px] font-black uppercase tracking-widest shrink-0 px-2 border-0', cfg.bg, cfg.color)}>
        {cfg.label}
      </Badge>
    </div>
  );
};

function AdjustBalanceDialog({
  uid, currentBalance, open, onClose, onSaved,
}: { uid: string; currentBalance: number; open: boolean; onClose: () => void; onSaved: () => void }) {
  const { toast } = useToast();
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [mode, setMode] = useState<'set' | 'add' | 'deduct'>('set');
  const [isPending, setIsPending] = useState(false);

  const handleSave = async () => {
    const val = parseFloat(amount);
    if (isNaN(val) || val < 0) {
      toast({ title: 'Invalid amount', variant: 'destructive' });
      return;
    }
    setIsPending(true);
    let newBalance = val;
    if (mode === 'add') newBalance = currentBalance + val;
    if (mode === 'deduct') newBalance = Math.max(0, currentBalance - val);
    const res = await adminAdjustWalletAction(uid, { balance: newBalance, updatedAt: new Date() });
    setIsPending(false);
    if (res.success) {
      toast({ title: 'Wallet Adjusted', description: `Balance updated to ₣${newBalance.toLocaleString()}` });
      onSaved();
      onClose();
      setAmount('');
      setNote('');
    } else {
      toast({ title: 'Adjustment Failed', variant: 'destructive' });
    }
  };

  return (
    <Dialog open={open} onOpenChange={v => { if (!v) onClose(); }}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Wallet className="size-4 text-primary" /> Adjust Partner Wallet
          </DialogTitle>
          <DialogDescription>Current balance: ₣{currentBalance.toLocaleString()}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 pt-2">
          <div className="grid grid-cols-3 gap-2">
            {(['set', 'add', 'deduct'] as const).map(m => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={cn(
                  'py-2 rounded-xl text-[11px] font-black uppercase tracking-widest transition-all border',
                  mode === m ? 'bg-primary text-white border-primary' : 'border-border text-muted-foreground hover:bg-muted',
                )}
              >{m === 'set' ? 'Set' : m === 'add' ? '+ Add' : '− Deduct'}</button>
            ))}
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-bold uppercase tracking-widest">Amount (₣ CFA)</Label>
            <Input
              type="number"
              placeholder="0"
              value={amount}
              onChange={e => setAmount(e.target.value)}
              className="rounded-xl"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-bold uppercase tracking-widest">Note (optional)</Label>
            <Input placeholder="Reason for adjustment…" value={note} onChange={e => setNote(e.target.value)} className="rounded-xl" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={handleSave} disabled={isPending} className="gap-2">
            {isPending && <Loader2 className="size-4 animate-spin" />}
            Confirm
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function PartnerWalletsPage() {
  const firestore = useFirestore();
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [adjustTarget, setAdjustTarget] = useState<WalletDoc | null>(null);

  const walletsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'wallets'), orderBy('balance', 'desc'));
  }, [firestore]);

  const { data: walletDocs, isLoading } = useCollection<WalletDoc>(walletsQuery);

  const wallets = useMemo(() => {
    if (!walletDocs) return [];
    return walletDocs.filter(w => w.id.length > 10);
  }, [walletDocs]);

  const totalBalance = useMemo(() => wallets.reduce((s, w) => s + (w.balance || 0), 0), [wallets]);

  const filtered = useMemo(() => {
    if (!search.trim()) return wallets;
    const q = search.toLowerCase();
    return wallets.filter(w => w.id.toLowerCase().includes(q));
  }, [wallets, search]);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-4xl font-black tracking-tighter uppercase">Partner Wallets</h1>
          <p className="text-sm text-muted-foreground font-medium mt-1">
            Ecosystem wallet registry — all active partner balances across all service verticals.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="rounded-[2.5rem] border-none shadow-sm">
          <CardContent className="p-8 flex items-center gap-4">
            <div className="size-14 rounded-2xl bg-primary/10 flex items-center justify-center">
              <Building2 className="size-7 text-primary" />
            </div>
            <div>
              <p className="text-3xl font-black tracking-tighter">{wallets.length}</p>
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground opacity-60">Total Partners</p>
            </div>
          </CardContent>
        </Card>
        <Card className="rounded-[2.5rem] border-none shadow-sm">
          <CardContent className="p-8 flex items-center gap-4">
            <div className="size-14 rounded-2xl bg-emerald-500/10 flex items-center justify-center">
              <Wallet className="size-7 text-emerald-500" />
            </div>
            <div>
              <p className="text-3xl font-black tracking-tighter">₣{totalBalance.toLocaleString()}</p>
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground opacity-60">Total Locked Capital</p>
            </div>
          </CardContent>
        </Card>
        <Card className="rounded-[2.5rem] border-none shadow-sm">
          <CardContent className="p-8 flex items-center gap-4">
            <div className="size-14 rounded-2xl bg-blue-500/10 flex items-center justify-center">
              <TrendingUp className="size-7 text-blue-500" />
            </div>
            <div>
              <p className="text-3xl font-black tracking-tighter">
                ₣{wallets.length ? Math.round(totalBalance / wallets.length).toLocaleString() : 0}
              </p>
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground opacity-60">Avg. Balance</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="rounded-[2.5rem] border-none shadow-sm overflow-hidden">
        <CardHeader className="p-6 pb-0">
          <div className="flex items-center gap-4 flex-wrap">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search by partner UID…"
                className="pl-10 rounded-2xl bg-secondary/50 border-none h-12"
              />
            </div>
            <Badge variant="secondary" className="text-xs font-black px-4 h-8 rounded-full">
              {filtered.length} wallets
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="p-6">
          {isLoading ? (
            <div className="flex justify-center py-16"><LoadingSpinner /></div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="size-16 rounded-2xl bg-muted flex items-center justify-center mb-4">
                <Wallet className="size-8 text-muted-foreground opacity-30" />
              </div>
              <p className="font-black uppercase tracking-widest text-sm text-muted-foreground">No partner wallets found</p>
            </div>
          ) : (
            <div className="space-y-2">
              {filtered.map(wallet => (
                <div
                  key={wallet.id}
                  className="flex items-center justify-between gap-4 p-4 rounded-2xl border border-border/50 hover:bg-muted/30 transition-colors group"
                >
                  <div className="flex-1 min-w-0">
                    <PartnerIdentity uid={wallet.id} />
                  </div>

                  <div className="flex items-center gap-6 shrink-0">
                    <div className="text-right hidden sm:block">
                      <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground opacity-50">Last Updated</p>
                      <p className="text-xs font-bold text-foreground">
                        {wallet.updatedAt?.toDate ? format(wallet.updatedAt.toDate(), 'dd MMM yyyy') : '—'}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground opacity-50">Balance</p>
                      <p className={cn(
                        'text-lg font-black tracking-tighter',
                        (wallet.balance || 0) > 0 ? 'text-emerald-500' : 'text-muted-foreground'
                      )}>
                        ₣{(wallet.balance || 0).toLocaleString()}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-9 rounded-xl opacity-0 group-hover:opacity-100 transition-all"
                      onClick={() => setAdjustTarget(wallet)}
                    >
                      <Edit3 className="size-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {adjustTarget && (
        <AdjustBalanceDialog
          uid={adjustTarget.id}
          currentBalance={adjustTarget.balance || 0}
          open={!!adjustTarget}
          onClose={() => setAdjustTarget(null)}
          onSaved={() => {}}
        />
      )}
    </div>
  );
}
