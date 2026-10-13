'use client';

interface WalletRailProps {
  kycStatus?: string | null;
  payoutAccounts?: number;
  dailyLimitMinor?: number | null;
}

export function WalletRail({ kycStatus = null, payoutAccounts = 0, dailyLimitMinor = null }: WalletRailProps) {
  return (
    <aside className="space-y-3" aria-label="Wallet details">
      <div className="rounded-2xl border border-border p-4">
        <p className="text-xs font-black uppercase tracking-[0.24em] text-muted-foreground">KYC status</p>
        <p className="mt-1 text-sm font-bold">{kycStatus ?? '—'}</p>
      </div>
      <div className="rounded-2xl border border-border p-4">
        <p className="text-xs font-black uppercase tracking-[0.24em] text-muted-foreground">Payout accounts</p>
        <p className="mt-1 text-sm font-bold">{payoutAccounts}</p>
      </div>
      {dailyLimitMinor !== null && (
        <div className="rounded-2xl border border-border p-4">
          <p className="text-xs font-black uppercase tracking-[0.24em] text-muted-foreground">Daily limit</p>
          <p className="mt-1 text-sm font-bold">{Math.round(dailyLimitMinor).toLocaleString('en-US')} XAF</p>
        </div>
      )}
      <div className="rounded-2xl bg-secondary/50 p-4">
        <p className="text-xs font-black uppercase tracking-[0.24em] text-muted-foreground">Security tip</p>
        <p className="mt-1 text-sm text-muted-foreground">Never share OTP codes. EataLyft staff will never ask for them.</p>
      </div>
    </aside>
  );
}
