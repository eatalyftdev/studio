'use client';

/**
 * Fees tab — links to the canonical fee surfaces (UI consolidation only).
 * FX margins live at /admin/fintech/fees; gateway secrets stay write-only
 * in the vault at /admin/system/third-party. Nothing here edits money logic.
 */
import Link from 'next/link';
import { AdminPageHeader } from '@/components/admin/admin-ui';

export default function FeesTab() {
  return (
    <div>
      <AdminPageHeader
        title="Fees / Settings"
        sub="Fee surfaces live where their logic lives — this tab links them."
      />
      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-2xl border p-5">
          <p className="font-bold">FX margins & limits</p>
          <p className="mt-1 text-sm">Customer pricing per pair.</p>
          <Link href="/admin/fintech/fees" className="mt-3 inline-block font-semibold hover:underline">
            Open Fees →
          </Link>
        </div>
        <div className="rounded-2xl border p-5">
          <p className="font-bold">Service pricing</p>
          <p className="mt-1 text-sm">General Platform Fee and Boxo service markups.</p>
          <Link href="/admin/payments/pricing" className="mt-3 inline-block font-semibold hover:underline">
            Open Service Pricing →
          </Link>
        </div>
        <div className="rounded-2xl border p-5">
          <p className="font-bold">Gateway secrets (vault)</p>
          <p className="mt-1 text-sm">Write-only, masked, password-gated.</p>
          <Link href="/admin/system/third-party" className="mt-3 inline-block font-semibold hover:underline">
            Open Vault →
          </Link>
        </div>
      </div>
    </div>
  );
}
