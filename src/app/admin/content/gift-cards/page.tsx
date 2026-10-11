'use client';

/** /admin/content/gift-cards — gift-card catalog consumed by /gift-cards and the homepage carousel. */
import * as React from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, useAdminText } from '@/components/admin/admin-ui';
import { MotionButton } from '@/components/ui/motion-button';

interface Row {
  id: string;
  brand: string;
  category: string;
  gradient: string;
  denominations: number[];
  blurb: string;
  popular?: boolean;
  imageUrl?: string;
  currency?: string;
  isActive?: boolean;
}

const BLANK: Row = {
  id: '',
  brand: '',
  category: 'Entertainment',
  gradient: 'from-brand-soft to-brand',
  denominations: [1000, 2000, 5000],
  blurb: '',
  popular: false,
  imageUrl: '',
  currency: 'XAF',
  isActive: true,
};

export default function GiftCardsAdminPage() {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const T = useAdminText();
  const [rows, setRows] = React.useState<Row[]>([]);
  const [draft, setDraft] = React.useState<Row>(BLANK);
  const [raw, setRaw] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);

  const reload = React.useCallback(async () => {
    setLoading(true);
    try {
      const j = await call<{ products: Row[] }>('/api/admin/gift-cards');
      setRows(Array.isArray(j.products) ? j.products : []);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [call]);

  React.useEffect(() => { reload(); }, [reload]);

  const edit = (row: Row) => {
    setDraft({ ...row });
    setRaw(JSON.stringify(row, null, 2));
    setNotice(null);
  };

  const save = async () => {
    setSaving(true);
    setNotice(null);
    try {
      const body = JSON.parse(raw || '{}');
      if (!body.id || typeof body.id !== 'string') throw new Error('Product JSON needs a string "id".');
      await call('/api/admin/gift-cards', { method: 'PATCH', body: JSON.stringify(body) });
      setNotice(`Saved ${body.id}. Public pages pick it up within ~5 minutes (revalidate).`);
      setDraft(BLANK);
      setRaw('');
      await reload();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const deactivate = async (id: string) => {
    setSaving(true);
    try {
      await call(`/api/admin/gift-cards?key=${encodeURIComponent(id)}`, { method: 'DELETE' });
      setNotice(`Deactivated ${id} (soft-delete; history keeps resolving).`);
      await reload();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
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
    <div>
      <AdminPageHeader
        title={T('adm_gifts_t', 'Gift Cards')}
        sub={T(
          'adm_gifts_s',
          'One catalog feeds /gift-cards and the homepage carousel. Invalid JSON blocks the save with an error.',
        )}
      />
      {notice && <p className="mb-3 rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-sm">{notice}</p>}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          {rows.length === 0 && (
            <p className="rounded-2xl border border-dashed border-border p-6 text-sm text-muted-foreground">
              No products in Firestore yet — public pages are serving the static
              fallback catalog. Save the JSON on the right to publish the first one.
            </p>
          )}
          {rows.map((r) => (
            <div key={r.id} className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-background p-4">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-foreground">{r.brand || r.id}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {r.category} · {(r.denominations ?? []).join(' / ')} {r.currency ?? 'XAF'}
                  {r.isActive === false ? ' · inactive' : ''}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <MotionButton variant="outline" onClick={() => edit(r)}>Edit</MotionButton>
                {r.isActive !== false && (
                  <MotionButton variant="outline" onClick={() => deactivate(r.id)}>Deactivate</MotionButton>
                )}
              </div>
            </div>
          ))}
        </div>

        <label className="grid content-start gap-2">
          <span className="text-sm font-bold text-foreground">Product JSON {draft.id ? `(${draft.id})` : '(new)'}</span>
          <textarea
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            rows={18}
            spellCheck={false}
            placeholder={JSON.stringify(BLANK, null, 2)}
            className="w-full rounded-2xl border border-border bg-background p-3 font-mono text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          />
          <MotionButton variant="primary" loading={saving} onClick={save}>
            {T('admin_publish_content', 'Publish content')}
          </MotionButton>
        </label>
      </div>
    </div>
  );
}
