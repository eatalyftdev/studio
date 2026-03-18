'use client';

/**
 * @fileOverview EataLyft Horizon — Client Node Registry.
 * Full-spectrum view of every client (user) wallet balance.
 * Covers top-up history, spending activity, and balance adjustments.
 */

import React, { useState, useMemo } from 'react';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, doc, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import {
  Users, Search, Wallet, TrendingUp, Edit3, Loader2,
  ArrowUpRight, ArrowDownRight, Activity, UserCheck
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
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

const ClientIdentity = ({ uid }: { uid: string }) => {
  const firestore = useFirestore();
  const [profile, setProfile] = React.useState<any>(null);

  React.useEffect(() => {
    if (!firestore || !uid) return;
    getDoc(doc(firestore, 'users', uid)).then(snap => {
      if (snap.exists()) setProfile(snap.data());
    });
  }, [firestore, uid]);

  const displayName = profile
    ? (profile.displayName || `${profile.firstName || ''} ${profile.lastName || ''}`.trim() || profile.email || uid.slice(0, 8))
    : uid.slice(0, 8);
  const email = profile?.email || '';
  const photo = profile?.photoURL || '';
  const initials = displayName.slice(0, 2).toUpperCase();

  return (
    <div className="flex items-center gap-3 min-w-0">
      <Avatar className="size-10 shrink-0 border border-border/50">
        <AvatarImage src={photo} />
        <AvatarFallback className="text-xs font-black bg-primary/10 text-primary">{initials}</AvatarFallback>
      </Avatar>
      <div className="min-w-0">
        <p className="font-bold text-sm truncate">{displayName}</p>
        <p className="text-[10px] text-muted-foreground truncate">{email || uid.slice(0, 20) + '…'}</p>
      </div>
      {profile?.role && profile.role !== 'user' && (
        <Badge variant="secondary" className="text-[9px] font-black uppercase tracking-widest shrink-0 px-2">
          {profile.role}
        </Badge>
      )}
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
            <Wallet className="size-4 text-primary" /> Adjust Client Wallet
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

export default function ClientNodesPage() {
  const firestore = useFirestore();
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [adjustTarget, setAdjustTarget] = useState<WalletDoc | null>(null);

  const usersQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'users'), orderBy('createdAt', 'desc'));
  }, [firestore]);

  const walletsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'wallets'), orderBy('balance', 'desc'));
  }, [firestore]);

  const { data: userDocs, isLoading: usersLoading } = useCollection<any>(usersQuery);
  const { data: walletDocs, isLoading: walletsLoading } = useCollection<WalletDoc>(walletsQuery);

  const walletMap = useMemo(() => {
    const m: Record<string, WalletDoc> = {};
    walletDocs?.forEach(w => { m[w.id] = w; });
    return m;
  }, [walletDocs]);

  const clientList = useMemo(() => {
    if (!userDocs) return [];
    return userDocs.filter(u => !['admin', 'super_admin', 'accountant', 'dispatch'].includes(u.role || ''));
  }, [userDocs]);

  const totalBalance = useMemo(() =>
    clientList.reduce((sum, u) => sum + (walletMap[u.id]?.balance || 0), 0),
    [clientList, walletMap]
  );

  const clientsWithBalance = useMemo(() =>
    clientList.filter(u => (walletMap[u.id]?.balance || 0) > 0).length,
    [clientList, walletMap]
  );

  const filtered = useMemo(() => {
    if (!search.trim()) return clientList;
    const q = search.toLowerCase();
    return clientList.filter(u =>
      (u.displayName || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      (u.firstName || '').toLowerCase().includes(q) ||
      u.id.toLowerCase().includes(q)
    );
  }, [clientList, search]);

  const isLoading = usersLoading || walletsLoading;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-4xl font-black tracking-tighter uppercase">Client Nodes</h1>
          <p className="text-sm text-muted-foreground font-medium mt-1">
            User wallet registry — real-time balance view across all registered clients.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="rounded-[2.5rem] border-none shadow-sm">
          <CardContent className="p-8 flex items-center gap-4">
            <div className="size-14 rounded-2xl bg-primary/10 flex items-center justify-center">
              <Users className="size-7 text-primary" />
            </div>
            <div>
              <p className="text-3xl font-black tracking-tighter">{clientList.length}</p>
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground opacity-60">Registered Clients</p>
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
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground opacity-60">Total Client Capital</p>
            </div>
          </CardContent>
        </Card>
        <Card className="rounded-[2.5rem] border-none shadow-sm">
          <CardContent className="p-8 flex items-center gap-4">
            <div className="size-14 rounded-2xl bg-violet-500/10 flex items-center justify-center">
              <UserCheck className="size-7 text-violet-500" />
            </div>
            <div>
              <p className="text-3xl font-black tracking-tighter">{clientsWithBalance}</p>
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground opacity-60">Funded Accounts</p>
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
                placeholder="Search by name, email, or UID…"
                className="pl-10 rounded-2xl bg-secondary/50 border-none h-12"
              />
            </div>
            <Badge variant="secondary" className="text-xs font-black px-4 h-8 rounded-full">
              {filtered.length} clients
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="p-6">
          {isLoading ? (
            <div className="flex justify-center py-16"><LoadingSpinner /></div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="size-16 rounded-2xl bg-muted flex items-center justify-center mb-4">
                <Users className="size-8 text-muted-foreground opacity-30" />
              </div>
              <p className="font-black uppercase tracking-widest text-sm text-muted-foreground">No clients found</p>
            </div>
          ) : (
            <div className="space-y-2">
              {filtered.map(user => {
                const wallet = walletMap[user.id];
                const balance = wallet?.balance || 0;
                return (
                  <div
                    key={user.id}
                    className="flex items-center justify-between gap-4 p-4 rounded-2xl border border-border/50 hover:bg-muted/30 transition-colors group"
                  >
                    <div className="flex-1 min-w-0">
                      <ClientIdentity uid={user.id} />
                    </div>

                    <div className="flex items-center gap-6 shrink-0">
                      <div className="text-right hidden sm:block">
                        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground opacity-50">Joined</p>
                        <p className="text-xs font-bold text-foreground">
                          {user.createdAt?.toDate
                            ? format(user.createdAt.toDate(), 'dd MMM yyyy')
                            : '—'}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground opacity-50">Balance</p>
                        <p className={cn(
                          'text-lg font-black tracking-tighter',
                          balance > 0 ? 'text-emerald-500' : 'text-muted-foreground'
                        )}>
                          ₣{balance.toLocaleString()}
                        </p>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-9 rounded-xl opacity-0 group-hover:opacity-100 transition-all"
                        onClick={() => setAdjustTarget({ id: user.id, balance, updatedAt: wallet?.updatedAt })}
                      >
                        <Edit3 className="size-4" />
                      </Button>
                    </div>
                  </div>
                );
              })}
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
