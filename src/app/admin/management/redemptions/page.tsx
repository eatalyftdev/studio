'use client';

/**
 * /admin/management/redemptions — Gift card redemption management.
 * Firestore-backed tabs (Pending, Approved, Already Used, Declined) with
 * Approve (creates gc_payout_{id}) and Mark Already Used actions.
 */
import * as React from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, StatusBadge, useAdminText } from '@/components/admin/admin-ui';
import { MotionButton } from '@/components/ui/motion-button';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';

type Status = 'pending' | 'approved' | 'already_used' | 'declined';

interface Redemption {
  id: string;
  userId: string;
  userEmail: string;
  userPhone: string;
  giftCardId: string;
  giftCardBrand: string;
  amount: number;
  currency: string;
  status: Status;
  createdAt?: string;
  updatedAt?: string;
  updatedBy?: string;
  payoutId?: string;
}

const TABS: { key: Status; label: string }[] = [
  { key: 'pending', label: 'Pending' },
  { key: 'approved', label: 'Approved' },
  { key: 'already_used', label: 'Already Used' },
  { key: 'declined', label: 'Declined' },
];

const EMPTY: Redemption = {
  id: '',
  userId: '',
  userEmail: '',
  userPhone: '',
  giftCardId: '',
  giftCardBrand: '',
  amount: 0,
  currency: 'XAF',
  status: 'pending',
};

export default function RedemptionsPage() {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const T = useAdminText();
  const [redemptions, setRedemptions] = React.useState<Redemption[]>([]);
  const [activeTab, setActiveTab] = React.useState<Status>('pending');
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [confirmTarget, setConfirmTarget] = React.useState<{ id: string; brand: string; status: Status } | null>(null);

  const reload = React.useCallback(async () => {
    setLoading(true);
    try {
      const j = await call<{ redemptions: Redemption[] }>('/api/admin/giftcard-redemptions');
      setRedemptions(Array.isArray(j.redemptions) ? j.redemptions : []);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Load failed');
    } finally {
      setLoading(false);
    }
  }, [call]);

  React.useEffect(() => { reload(); }, [reload]);

  const filtered = React.useMemo(() => redemptions.filter((r) => r.status === activeTab), [redemptions, activeTab]);

  const act = async (id: string, brand: string, status: Status) => {
    setSaving(id);
    setNotice(null);
    try {
      await call('/api/admin/giftcard-redemptions', {
        method: 'PATCH',
        body: JSON.stringify({ id, status }),
      });
      setNotice(`${status === 'approved' ? 'Approved' : status === 'already_used' ? 'Marked already used' : 'Declined'} ${brand}.`);
      await reload();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Action failed');
    } finally {
      setSaving(null);
    }
  };

  const openConfirm = (id: string, brand: string, status: Status) => {
    setConfirmTarget({ id, brand, status });
    setConfirmOpen(true);
  };

  const handleConfirm = async () => {
    if (!confirmTarget) return;
    setConfirmOpen(false);
    const target = confirmTarget;
    setConfirmTarget(null);
    await act(target.id, target.brand, target.status);
  };

  if (loading) {
    return (
      <div aria-busy="true" aria-label="Loading">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-muted" />
        <div className="mt-4 h-64 animate-pulse rounded-2xl bg-muted" />
      </div>
    );
  }

  return (
    <div className="w-full space-y-6">
      <AdminPageHeader
        title={T('adm_redemptions_t', 'Gift Card Redemptions')}
        sub={T('adm_redemptions_s', 'Review and action on customer gift-card redemptions. Approving creates a gc_payout_{id} payout record.')}
      />
      {notice && <p className="mb-3 rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-sm">{notice}</p>}

      <div className="flex gap-2 rounded-xl border border-border bg-muted/40 p-1">
        {TABS.map((tab) => (
          <MotionButton
            key={tab.key}
            variant={activeTab === tab.key ? 'default' : 'outline'}
            size="sm"
            onClick={() => setActiveTab(tab.key)}
          >
            {tab.label}
          </MotionButton>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50 text-left">
              <th className="px-3 py-2">Customer</th>
              <th className="px-3 py-2">Gift Card</th>
              <th className="px-3 py-2">Amount</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Payout</th>
              <th className="px-3 py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => (
              <tr key={r.id} className="border-b last:border-0">
                <td className="px-3 py-2">
                  <p className="font-semibold text-foreground">{r.userEmail || r.userPhone || r.userId}</p>
                  <p className="text-xs text-muted-foreground">{r.userId}</p>
                </td>
                <td className="px-3 py-2">
                  <p className="font-semibold text-foreground">{r.giftCardBrand || r.giftCardId}</p>
                  <p className="text-xs text-muted-foreground">{r.giftCardId}</p>
                </td>
                <td className="px-3 py-2 font-mono">{Number(r.amount || 0).toLocaleString('fr-FR')} {r.currency || 'XAF'}</td>
                <td className="px-3 py-2"><StatusBadge status={r.status} /></td>
                <td className="px-3 py-2 font-mono text-xs">{r.payoutId || '—'}</td>
                <td className="px-3 py-2">
                  <div className="flex flex-wrap gap-1">
                    {r.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          disabled={saving === r.id}
                          onClick={() => openConfirm(r.id, r.giftCardBrand || r.giftCardId, 'approved')}
                          className="rounded-md border px-2 py-1 text-xs bg-brand-soft text-brand hover:bg-brand"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={saving === r.id}
                          onClick={() => openConfirm(r.id, r.giftCardBrand || r.giftCardId, 'already_used')}
                          className="rounded-md border px-2 py-1 text-xs bg-warning-soft text-warning hover:bg-warning"
                        >
                          Already Used
                        </button>
                      </>
                    )}
                    {r.status === 'pending' && (
                      <button
                        type="button"
                        disabled={saving === r.id}
                        onClick={() => openConfirm(r.id, r.giftCardBrand || r.giftCardId, 'declined')}
                        className="rounded-md border px-2 py-1 text-xs bg-error-soft text-error hover:bg-error"
                      >
                        Decline
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-muted-foreground">
                  No {activeTab} redemptions.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm {confirmTarget?.status === 'approved' ? 'Approve' : confirmTarget?.status === 'already_used' ? 'Mark Already Used' : 'Decline'}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmTarget?.status === 'approved'
                ? `Approve redemption for ${confirmTarget.brand}? This creates payout gc_payout_${confirmTarget.id}.`
                : confirmTarget?.status === 'already_used'
                  ? `Mark redemption for ${confirmTarget.brand} as already used?`
                  : `Decline redemption for ${confirmTarget?.brand ?? 'this card'}?`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:gap-0">
            <AlertDialogCancel className="rounded-xl">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirm}
              className={`rounded-xl ${confirmTarget?.status === 'approved' ? 'bg-brand text-white hover:bg-brand/90' : confirmTarget?.status === 'already_used' ? 'bg-warning text-warning-fg hover:bg-warning/90' : 'bg-destructive text-destructive-fg hover:bg-destructive/90'}`}
            >
              {saving === confirmTarget?.id ? 'Working…' : 'Confirm'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
