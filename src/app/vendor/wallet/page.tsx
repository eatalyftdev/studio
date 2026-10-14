'use client';

/**
 * Vendor wallet — shared wallet primitives + PaymentSheet top-ups.
 * Single column on mobile, two columns (ledger + rail) on tablet/desktop.
 * Money is whole XAF everywhere (display AND payloads); top-ups go through
 * PaymentSheet with a server-quoted fee. No money-moving logic lives here.
 */
import React, { useState } from 'react';
import { useUser, useDoc, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, limit, doc, addDoc, serverTimestamp } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Plus } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { PaymentSheet } from '@/components/payments/PaymentSheet';
import { WalletBalanceCard } from '@/components/wallet/WalletBalanceCard';
import { WalletQuickActions } from '@/components/wallet/WalletQuickActions';
import { WalletActivityList, type WalletActivity } from '@/components/wallet/WalletActivityList';
import { WalletRail } from '@/components/wallet/WalletRail';
import { formatXafWhole, toWholeXaf } from '@/lib/money';

type VendorProfile = {
  walletBalance: number;
};

type Transaction = {
  id: string;
  amount: number;
  type: 'payment' | 'credit' | 'debit' | 'payout';
  status: 'pending' | 'processing' | 'success' | 'completed' | 'failed';
  transactionDate: { toDate: () => Date };
  serviceType: string;
  details?: string;
};

const QUICK_AMOUNTS = [5000, 10000, 25000, 50000];

export default function VendorWalletPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const firestore = useFirestore();
  const { toast } = useToast();

  const [amountOpen, setAmountOpen] = useState(false);
  const [amount, setAmount] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [requestId, setRequestId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const vendorRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, `vendors/${user.uid}`);
  }, [firestore, user]);

  const transactionsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collection(firestore, `vendors/${user.uid}/transactions`), orderBy('transactionDate', 'desc'), limit(20));
  }, [firestore, user]);

  const { data: vendorProfile, isLoading: isProfileLoading } = useDoc<VendorProfile>(vendorRef);
  const { data: transactions, isLoading: areTransactionsLoading } = useCollection<Transaction>(transactionsQuery);

  if (isUserLoading || isProfileLoading || areTransactionsLoading || !user) {
    return <LoadingSpinner />;
  }

  const balance = toWholeXaf(vendorProfile?.walletBalance);
  const items: WalletActivity[] = (transactions ?? [])
    .filter((tx) => tx.id !== '_init')
    .map((tx) => ({
      id: tx.id,
      title: tx.details || `${tx.type} — ${tx.serviceType}`,
      subtitle: tx.transactionDate ? tx.transactionDate.toDate().toLocaleString() : undefined,
      amountMinor: toWholeXaf(tx.amount),
      credit: tx.type === 'credit',
      status: tx.status,
    }));

  const startTopUp = async () => {
    if (!firestore || !user || creating || amount < 100) return;
    setCreating(true);
    try {
      const ref = await addDoc(collection(firestore, 'payment_requests'), {
        userId: user.uid,
        amount: Math.floor(amount),
        type: 'TOPUP',
        status: 'PENDING',
        details: 'Vendor Wallet Top-Up',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setRequestId(ref.id);
      setAmountOpen(false);
      setSheetOpen(true);
    } catch {
      toast({ variant: 'destructive', title: 'Top-up failed to start', description: 'Please try again.' });
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="w-full space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">EataPay Vendor</p>
          <h1 className="text-2xl font-black uppercase tracking-tighter sm:text-3xl">My Wallet</h1>
        </div>
        <Button
          type="button"
          onClick={() => { setAmount(0); setAmountOpen(true); }}
          className="h-12 rounded-2xl px-5 text-[11px] font-black uppercase tracking-widest [-webkit-tap-highlight-color:transparent] no-underline"
        >
          <Plus size={16} className="mr-2" aria-hidden />
          Top up
        </Button>
      </div>

      <WalletBalanceCard balanceMinor={balance} />

      <WalletQuickActions
        onTopUp={() => { setAmount(0); setAmountOpen(true); }}
        sendHref="/vendor/payouts"
        onWithdraw={() => router.push('/vendor/payouts')}
      />

      <div className="grid grid-cols-1 gap-5 md:grid-cols-[1fr_300px]">
        <WalletActivityList items={items} loading={areTransactionsLoading} />
        <WalletRail kycStatus={null} payoutAccounts={0} />
      </div>

      {amountOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label="Top-up amount">
          <div className="w-full max-w-sm space-y-4 rounded-3xl bg-background p-6 shadow-2xl">
            <p className="text-sm font-black uppercase tracking-widest">Top-up amount</p>
            <div className="flex items-center gap-2 rounded-2xl border border-border bg-secondary/40 px-4 py-3">
              <span className="text-sm font-black text-muted-foreground">XAF</span>
              <input
                type="number"
                min={0}
                value={amount || ''}
                onChange={(e) => setAmount(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
                placeholder="0"
                inputMode="numeric"
                autoComplete="off"
                aria-label="Top-up amount in XAF"
                className="w-full bg-transparent text-2xl font-black tabular-nums outline-none placeholder:text-muted-foreground/40"
              />
            </div>
            <div className="grid grid-cols-4 gap-2">
              {QUICK_AMOUNTS.map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => setAmount(a)}
                  className="rounded-xl border border-border py-2.5 text-xs font-black tabular-nums transition-all active:scale-95 [-webkit-tap-highlight-color:transparent] no-underline"
                >
                  {a.toLocaleString('en-US')}
                </button>
              ))}
            </div>
            {amount > 0 && (
              <p className="text-xs tabular-nums text-muted-foreground">= {formatXafWhole(amount)} (fee quoted in next step)</p>
            )}
            <div className="flex gap-2">
              <Button type="button" variant="outline" className="h-12 flex-1" onClick={() => setAmountOpen(false)}>
                Cancel
              </Button>
              <Button type="button" className="h-12 flex-[2]" disabled={amount < 100 || creating} onClick={startTopUp}>
                {creating ? 'Starting…' : 'Continue'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {requestId && (
        <PaymentSheet
          open={sheetOpen}
          onOpenChange={setSheetOpen}
          amount={Math.floor(amount)}
          paymentRequestId={requestId}
          walletBalance={balance}
          onSuccess={() => toast({ title: 'Top-up successful', description: 'Your vendor balance will update shortly.' })}
        />
      )}
    </div>
  );
}
