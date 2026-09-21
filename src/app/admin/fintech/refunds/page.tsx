'use client';

/** /admin/fintech/refunds — refunds & disputes queue (read + triage via tickets). */
import Link from 'next/link';
import { TransfersView } from '@/components/admin/fintech/transfers-view';
import { useAdminText } from '@/components/admin/admin-ui';

export default function RefundsPage() {
  const T = useAdminText();
  return (
    <div>
      <TransfersView
        kind="refund"
        title={T('adm_refunds_t', 'Refunds & Disputes')}
        sub={T('adm_refunds_s', 'Refund ledger entries. Open a support ticket for customer disputes.')}
        emptyHint={T('adm_transfers_empty', 'No entries. Transfer/refund activity appears here as it happens.')}
      />
      <p className="mt-3 text-sm text-muted-foreground">
        {T('adm_dispute_lead', 'Need to dispute a charge?')}{' '}
        <Link href="/admin/management/tickets" className="font-semibold text-brand hover:underline">
          Open Support Nexus →
        </Link>
      </p>
    </div>
  );
}
