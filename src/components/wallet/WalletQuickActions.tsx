'use client';

import Link from 'next/link';
import { ArrowDownLeft, ArrowUpRight, Plus } from 'lucide-react';
import { useTranslation } from '@/lib/i18n';

interface WalletQuickActionsProps {
  onTopUp: () => void;
  sendHref: string;
  onWithdraw: () => void;
}

export function WalletQuickActions({ onTopUp, sendHref, onWithdraw }: WalletQuickActionsProps) {
  const { t } = useTranslation();
  return (
    <nav className="grid grid-cols-3 gap-2" aria-label={t('pay_sheet_wallet_title')}>
      <button
        type="button"
        onClick={onTopUp}
        className="flex flex-col items-center gap-2 rounded-2xl bg-primary p-4 font-bold text-white transition-transform active:scale-95"
      >
        <Plus size={20} aria-hidden />
        <span className="text-xs uppercase tracking-widest">{t('pay_sheet_action_topup')}</span>
      </button>
      <Link
        href={sendHref}
        prefetch={false}
        className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-card p-4 font-bold transition-transform active:scale-95"
      >
        <ArrowUpRight size={20} aria-hidden className="text-primary" />
        <span className="text-xs uppercase tracking-widest">{t('pay_sheet_action_send')}</span>
      </Link>
      <button
        type="button"
        onClick={onWithdraw}
        className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-card p-4 font-bold transition-transform active:scale-95"
      >
        <ArrowDownLeft size={20} aria-hidden className="text-primary" />
        <span className="text-xs uppercase tracking-widest">{t('pay_sheet_action_withdraw')}</span>
      </button>
    </nav>
  );
}
