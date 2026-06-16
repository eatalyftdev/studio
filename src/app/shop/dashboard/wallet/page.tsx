'use client';

import React from 'react';
import { Wallet, ArrowUpRight, ArrowDownRight, RefreshCw, Send } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useFireDoc } from '@/hooks/use-fire-doc';
import { useFireCollection } from '@/hooks/use-fire-collection';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';

type WalletData   = { id: string; balance?: number; currency?: string };
type Transaction  = { id: string; type: 'credit' | 'debit'; amount: number; description?: string; createdAt?: any; status?: string };

const TX_COLOR: Record<string, string> = {
  credit: 'text-green-500',
  debit:  'text-destructive',
};

export default function ShopWalletPage() {
  const { data: wallet, isLoading: walletLoading } = useFireDoc<WalletData>('/api/shop/wallet', { dataKey: 'wallet' });
  const { data: transactions, isLoading: txLoading, mutate } = useFireCollection<Transaction>('/api/shop/wallet', { dataKey: 'transactions' });

  const balance = wallet?.balance ?? 0;

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1">EataPay</p>
          <h1 className="text-2xl font-black tracking-tight">Wallet</h1>
        </div>
        <Button variant="outline" size="icon" className="rounded-2xl" onClick={() => mutate()}>
          <RefreshCw size={16} />
        </Button>
      </div>

      {/* Balance card */}
      <div className="relative rounded-3xl overflow-hidden" style={{ background: 'linear-gradient(135deg, #0D0D0D 0%, #1a0a0a 100%)' }}>
        <div className="absolute inset-0 bg-gradient-to-br from-primary/20 to-transparent" />
        <div className="relative p-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="size-10 rounded-2xl bg-primary/20 flex items-center justify-center">
              <Wallet size={18} className="text-primary" />
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-white/50">EataPay Balance</p>
              <p className="text-xs font-bold text-white/70">Esse Shop Wallet</p>
            </div>
          </div>
          {walletLoading ? (
            <Skeleton className="h-12 w-48 bg-white/10 rounded-2xl" />
          ) : (
            <p className="text-5xl font-black text-white tracking-tight">
              ₣{balance.toLocaleString()}
            </p>
          )}
          <p className="text-sm text-white/50 font-bold mt-2">XAF · Central African Franc</p>

          <div className="flex gap-3 mt-8">
            <Button className="flex-1 bg-primary hover:bg-red-600 text-white font-black rounded-2xl h-12 shadow-lg shadow-primary/30">
              <Send size={16} className="mr-2" /> Withdraw
            </Button>
            <Button variant="outline" className="flex-1 border-white/20 text-white hover:bg-white/10 font-black rounded-2xl h-12">
              <ArrowUpRight size={16} className="mr-2" /> History
            </Button>
          </div>
        </div>
      </div>

      {/* Transactions */}
      <Card className="border-none shadow-sm rounded-3xl">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-black uppercase tracking-widest">Transaction History</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {txLoading ? (
            Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-14 rounded-2xl" />)
          ) : (transactions || []).length === 0 ? (
            <div className="py-10 text-center">
              <Wallet size={32} className="text-muted-foreground mx-auto mb-2" />
              <p className="text-sm text-muted-foreground font-bold">No transactions yet</p>
              <p className="text-xs text-muted-foreground mt-1">Your earnings will appear here.</p>
            </div>
          ) : (
            (transactions || []).map(tx => (
              <div key={tx.id} className="flex items-center gap-4 p-4 bg-secondary/30 rounded-2xl">
                <div className={cn(
                  'size-10 rounded-xl flex items-center justify-center flex-shrink-0',
                  tx.type === 'credit' ? 'bg-green-500/10' : 'bg-destructive/10'
                )}>
                  {tx.type === 'credit'
                    ? <ArrowUpRight size={18} className="text-green-500" />
                    : <ArrowDownRight size={18} className="text-destructive" />
                  }
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-sm truncate">{tx.description || (tx.type === 'credit' ? 'Credit' : 'Debit')}</p>
                  {tx.createdAt && (
                    <p className="text-[10px] text-muted-foreground font-bold">
                      {new Date(tx.createdAt?.seconds ? tx.createdAt.seconds * 1000 : tx.createdAt).toLocaleDateString()}
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <p className={cn('font-black text-sm', TX_COLOR[tx.type] || 'text-foreground')}>
                    {tx.type === 'credit' ? '+' : '-'}₣{tx.amount.toLocaleString()}
                  </p>
                  {tx.status && (
                    <Badge variant="outline" className="text-[9px] font-black h-4 px-1.5 mt-0.5">{tx.status}</Badge>
                  )}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
