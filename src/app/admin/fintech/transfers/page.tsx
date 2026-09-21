'use client';

/** /admin/fintech/transfers — transfers ledger (table lives in components). */
import { TransfersView } from '@/components/admin/fintech/transfers-view';
import { useAdminText } from '@/components/admin/admin-ui';

export default function TransfersPage() {
  const T = useAdminText();
  return (
    <TransfersView
      kind="transfer"
      title={T('adm_transfers_t', 'Transfers')}
      sub={T('adm_transfers_s', 'National/international wallet movements: transfers, top-ups and FX conversions.')}
      emptyHint={T('adm_transfers_empty', 'No entries. Transfer/refund activity appears here as it happens.')}
    />
  );
}
