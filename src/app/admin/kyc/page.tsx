'use client';

/**
 * Admin KYC Management — review, approve, reject user identity verifications.
 */

import React, { useState } from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import {
  collection, doc, query, orderBy, updateDoc, serverTimestamp, where,
} from 'firebase/firestore';
import { getFileUrl } from '@/lib/supabase/storage';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import {
  CheckCircle2, XCircle, Clock, Search, Eye, ShieldCheck, AlertTriangle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

type KycStatus = 'pending' | 'approved' | 'rejected';
type Tab = 'all' | KycStatus;

interface KycEntry {
  id: string;
  uid: string;
  fullName: string;
  dob?: string;
  idType: string;
  idNumber?: string;
  idFrontPath?: string;
  idBackPath?: string;
  selfieWithIdPath?: string;
  submittedAt?: any;
  status: KycStatus;
  rejectionReason?: string | null;
}

const STATUS_COLORS: Record<KycStatus, string> = {
  pending:  'bg-blue-500/10 text-blue-600 border-blue-500/20',
  approved: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
  rejected: 'bg-red-500/10 text-red-600 border-red-500/20',
};

const STATUS_ICONS: Record<KycStatus, React.ReactNode> = {
  pending:  <Clock size={12} />,
  approved: <CheckCircle2 size={12} />,
  rejected: <XCircle size={12} />,
};

export default function AdminKycPage() {
  const { isChecking } = useRequireRole(['admin', 'super_admin', 'superAdmin']);
  const firestore = useFirestore();
  const { toast } = useToast();
  const [tab, setTab] = useState<Tab>('pending');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<KycEntry | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectMode, setRejectMode] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [imageUrls, setImageUrls] = useState<{ front?: string; back?: string; selfie?: string }>({});

  const kycQ = useMemoFirebase(() => {
    if (!firestore) return null;
    const q = tab === 'all'
      ? query(collection(firestore, 'kyc'), orderBy('submittedAt', 'desc'))
      : query(collection(firestore, 'kyc'), where('status', '==', tab), orderBy('submittedAt', 'desc'));
    return q;
  }, [firestore, tab]);

  const { data: kycList, isLoading } = useCollection<KycEntry>(kycQ);

  if (isChecking) return <LoadingSpinner />;

  const filtered = (kycList || []).filter(k =>
    k.id !== '_init' &&
    (search.trim() === '' || k.fullName?.toLowerCase().includes(search.toLowerCase()) || k.uid?.includes(search)),
  );

  const openModal = async (entry: KycEntry) => {
    setSelected(entry);
    setRejectMode(false);
    setRejectReason('');
    setImageUrls({});
    const urls: typeof imageUrls = {};
    try {
      if (entry.idFrontPath) urls.front = await getFileUrl('kyc-docs', entry.idFrontPath);
      if (entry.idBackPath)  urls.back  = await getFileUrl('kyc-docs', entry.idBackPath);
      if (entry.selfieWithIdPath) urls.selfie = await getFileUrl('kyc-docs', entry.selfieWithIdPath);
    } catch {}
    setImageUrls(urls);
  };

  const approve = async () => {
    if (!selected || !firestore) return;
    setProcessing(true);
    try {
      const { uid } = selected;
      await updateDoc(doc(firestore, 'kyc', uid), {
        status: 'approved', reviewedBy: 'admin', reviewedAt: serverTimestamp(),
      });
      await updateDoc(doc(firestore, 'users', uid), {
        kycStatus: 'approved', isVerified: true,
      });
      toast({ title: 'Approved', description: `${selected.fullName} is now verified.` });
      setSelected(null);
    } catch (e: any) {
      toast({ title: 'Error', description: e.message, variant: 'destructive' });
    } finally { setProcessing(false); }
  };

  const reject = async () => {
    if (!selected || !firestore || !rejectReason.trim()) return;
    setProcessing(true);
    try {
      const { uid } = selected;
      await updateDoc(doc(firestore, 'kyc', uid), {
        status: 'rejected', reviewedBy: 'admin', reviewedAt: serverTimestamp(),
        rejectionReason: rejectReason.trim(),
      });
      await updateDoc(doc(firestore, 'users', uid), {
        kycStatus: 'rejected',
      });
      toast({ title: 'Rejected', description: 'User has been notified.' });
      setSelected(null);
    } catch (e: any) {
      toast({ title: 'Error', description: e.message, variant: 'destructive' });
    } finally { setProcessing(false); }
  };

  const tabs: { key: Tab; label: string }[] = [
    { key: 'pending', label: 'Pending' },
    { key: 'approved', label: 'Approved' },
    { key: 'rejected', label: 'Rejected' },
    { key: 'all', label: 'All' },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
        {/* Header */}
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-blue-500/10">
            <ShieldCheck size={22} className="text-blue-500" />
          </div>
          <div>
            <h1 className="text-2xl font-black">KYC Verification</h1>
            <p className="text-sm text-muted-foreground">Review and approve identity documents</p>
          </div>
        </div>

        {/* Filter tabs + Search */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex gap-1.5 p-1 rounded-xl bg-secondary/50 w-fit">
            {tabs.map(t => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-xs font-bold transition-colors',
                  tab === t.key ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground',
                )}
              >{t.label}</button>
            ))}
          </div>
          <div className="relative flex-1 max-w-xs">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Search by name or UID…" className="pl-8 h-9 text-sm" />
          </div>
        </div>

        {/* Table */}
        <div className="rounded-2xl border border-border/50 overflow-hidden bg-card">
          {isLoading ? (
            <div className="flex justify-center py-12"><LoadingSpinner /></div>
          ) : filtered.length === 0 ? (
            <div className="py-16 text-center text-muted-foreground text-sm">No submissions found.</div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-secondary/30">
                <tr>
                  {['Name', 'Phone/UID', 'ID Type', 'Submitted', 'Status', ''].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-bold text-muted-foreground uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((k, i) => (
                  <tr
                    key={k.id}
                    className={cn('border-t border-border/30 hover:bg-secondary/20 cursor-pointer transition-colors', i % 2 === 0 ? '' : 'bg-secondary/5')}
                    onClick={() => openModal(k)}
                  >
                    <td className="px-4 py-3 font-semibold">{k.fullName || '—'}</td>
                    <td className="px-4 py-3 text-muted-foreground font-mono text-xs">{k.uid?.slice(0, 12)}…</td>
                    <td className="px-4 py-3 capitalize">{k.idType?.replace(/_/g, ' ') || '—'}</td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {k.submittedAt?.toDate ? format(k.submittedAt.toDate(), 'MMM d, yyyy') : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-bold capitalize', STATUS_COLORS[k.status])}>
                        {STATUS_ICONS[k.status]} {k.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={e => { e.stopPropagation(); openModal(k); }}>
                        <Eye size={13} className="mr-1" /> Review
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Review Modal */}
      <Dialog open={!!selected} onOpenChange={v => !v && setSelected(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>KYC Review — {selected?.fullName}</DialogTitle>
            <DialogDescription>UID: {selected?.uid}</DialogDescription>
          </DialogHeader>

          {selected && (
            <div className="space-y-5">
              {/* Info */}
              <div className="grid grid-cols-2 gap-3 text-sm">
                <Info label="Full Name" value={selected.fullName} />
                <Info label="Date of Birth" value={selected.dob ?? '—'} />
                <Info label="ID Type" value={selected.idType?.replace(/_/g, ' ')} />
                <Info label="ID Number" value={selected.idNumber ?? '—'} />
                <Info label="Status" value={<span className={cn('capitalize font-bold', { 'text-blue-500': selected.status === 'pending', 'text-emerald-500': selected.status === 'approved', 'text-red-500': selected.status === 'rejected' })}>{selected.status}</span>} />
                {selected.rejectionReason && <Info label="Rejection Reason" value={selected.rejectionReason} />}
              </div>

              {/* Images */}
              <div className="grid grid-cols-3 gap-3">
                {[
                  { url: imageUrls.front, label: 'ID Front' },
                  { url: imageUrls.back,  label: 'ID Back' },
                  { url: imageUrls.selfie, label: 'Selfie with ID' },
                ].map(({ url, label }) => (
                  <div key={label} className="space-y-1">
                    <p className="text-xs font-bold text-muted-foreground">{label}</p>
                    {url ? (
                      <a href={url} target="_blank" rel="noreferrer">
                        <img src={url} alt={label} className="w-full aspect-[3/2] object-cover rounded-xl border border-border/50 hover:opacity-90 transition-opacity" />
                      </a>
                    ) : (
                      <div className="w-full aspect-[3/2] rounded-xl bg-secondary/40 border border-border/30 flex items-center justify-center text-xs text-muted-foreground">Not provided</div>
                    )}
                  </div>
                ))}
              </div>

              {/* Actions */}
              {selected.status === 'pending' && !rejectMode && (
                <div className="flex gap-3">
                  <Button onClick={approve} disabled={processing} className="flex-1 bg-emerald-600 hover:bg-emerald-700">
                    <CheckCircle2 size={15} className="mr-1.5" /> Approve
                  </Button>
                  <Button onClick={() => setRejectMode(true)} variant="destructive" className="flex-1">
                    <XCircle size={15} className="mr-1.5" /> Reject
                  </Button>
                </div>
              )}

              {rejectMode && (
                <div className="space-y-3 rounded-xl border border-red-500/20 bg-red-500/5 p-4">
                  <div className="flex items-center gap-2 text-red-600 text-sm font-bold">
                    <AlertTriangle size={14} /> Rejection Reason
                  </div>
                  <Input
                    value={rejectReason}
                    onChange={e => setRejectReason(e.target.value)}
                    placeholder="Explain why the documents were rejected…"
                  />
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={() => setRejectMode(false)} className="flex-1">Cancel</Button>
                    <Button onClick={reject} disabled={processing || !rejectReason.trim()} variant="destructive" className="flex-1">
                      Confirm Rejection
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-0.5">{label}</p>
      <p className="text-sm font-semibold capitalize">{value}</p>
    </div>
  );
}
