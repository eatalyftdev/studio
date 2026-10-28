'use client';

/**
 * /admin/content/boxo-miniapps — Boxo miniapp registry admin (Part E1).
 * Manages the allowlist + kill switch for Boxo Showroom miniapps the host app
 * may open. Drives src/lib/boxo/registry.ts (isAllowedAppId) and the mobile
 * miniapp launcher.
 */
import * as React from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, useAdminText } from '@/components/admin/admin-ui';
import { MotionButton } from '@/components/ui/motion-button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface Row {
  id: string;
  appId: string;
  category: string;
  titleEn: string;
  titleFr: string;
  status: string;
  killSwitch: boolean;
  xafSupported: boolean;
}

const BLANK: Row = {
  id: '',
  appId: '',
  category: 'games',
  titleEn: '',
  titleFr: '',
  status: 'sandbox',
  killSwitch: false,
  xafSupported: false,
};

const CATEGORIES = ['games', 'esim', 'giftcards', 'billpay', 'hotels'];
const STATUSES = ['sandbox', 'live', 'hidden'];

export default function BoxoMiniappsAdminPage() {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const T = useAdminText();
  const [rows, setRows] = React.useState<Row[]>([]);
  const [draft, setDraft] = React.useState<Row>(BLANK);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);

  const reload = React.useCallback(async () => {
    setLoading(true);
    try {
      const j = await call<{ miniapps: Row[] }>('/api/admin/boxo/miniapps');
      setRows(Array.isArray(j.miniapps) ? j.miniapps : []);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [call]);

  React.useEffect(() => { reload(); }, [reload]);

  const edit = (row: Row) => {
    setDraft({ ...row });
    setNotice(null);
  };

  const save = async () => {
    setSaving(true);
    setNotice(null);
    try {
      if (!draft.appId) throw new Error('App ID is required.');
      if (draft.id) {
        await call(`/api/admin/boxo/miniapps/${encodeURIComponent(draft.id)}`, {
          method: 'PATCH',
          body: JSON.stringify({
            titleEn: draft.titleEn,
            titleFr: draft.titleFr,
            category: draft.category,
            status: draft.status,
            killSwitch: draft.killSwitch,
            xafSupported: draft.xafSupported,
          }),
        });
      } else {
        await call('/api/admin/boxo/miniapps', {
          method: 'POST',
          body: JSON.stringify({
            appId: draft.appId,
            category: draft.category,
            titleEn: draft.titleEn,
            titleFr: draft.titleFr,
            status: draft.status,
            killSwitch: draft.killSwitch,
            xafSupported: draft.xafSupported,
          }),
        });
      }
      setNotice(draft.id ? `Updated ${draft.appId}.` : `Created ${draft.appId}.`);
      setDraft(BLANK);
      await reload();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    setSaving(true);
    try {
      await call(`/api/admin/boxo/miniapps/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setNotice('Deleted.');
      await reload();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const toggleKillSwitch = async (id: string, current: boolean) => {
    setSaving(true);
    try {
      await call(`/api/admin/boxo/miniapps/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ killSwitch: !current }),
      });
      setNotice(`Kill switch ${!current ? 'enabled' : 'disabled'}.`);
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
        title={T('adm_boxo_miniapps_t', 'Boxo Miniapps')}
        sub={T(
          'adm_boxo_miniapps_s',
          'Registry of Boxo Showroom miniapps the host app may open. Kill switch disables a miniapp everywhere. Populate from docs/boxo/SHOWROOM-SELECTION.md.',
        )}
      />
      {notice && <p className="mb-3 rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-sm">{notice}</p>}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          {rows.length === 0 && (
            <p className="rounded-2xl border border-dashed border-border p-6 text-sm text-muted-foreground">
              No miniapps registered yet. Add one on the right.
            </p>
          )}
          {rows.map((r) => (
            <div key={r.id} className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-background p-4">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-foreground">{r.appId}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {r.category} · {r.titleEn} / {r.titleFr}
                  {r.killSwitch ? ' · KILL SWITCH ON' : ''}
                  {r.xafSupported ? ' · XAF' : ''}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <MotionButton variant="outline" onClick={() => edit(r)}>Edit</MotionButton>
                <MotionButton
                  variant="outline"
                  onClick={() => toggleKillSwitch(r.id, r.killSwitch)}
                >
                  {r.killSwitch ? 'Clear Kill Switch' : 'Kill Switch'}
                </MotionButton>
                <MotionButton variant="outline" onClick={() => remove(r.id)}>Delete</MotionButton>
              </div>
            </div>
          ))}
        </div>

        <label className="grid content-start gap-2">
          <span className="text-sm font-bold text-foreground">Miniapp {draft.id ? `(${draft.appId})` : '(new)'}</span>
          <div className="space-y-2">
            <Input
              placeholder="app_…"
              value={draft.appId}
              onChange={(e) => setDraft({ ...draft, appId: e.target.value })}
            />
            <Select value={draft.category} onValueChange={(v) => setDraft({ ...draft, category: v as any })}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Category" />
              </SelectTrigger>
              <SelectContent>
                {CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>{c}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={draft.status} onValueChange={(v) => setDraft({ ...draft, status: v as any })}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                {STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>{s}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              placeholder="English title"
              value={draft.titleEn}
              onChange={(e) => setDraft({ ...draft, titleEn: e.target.value })}
            />
            <Input
              placeholder="Titre français"
              value={draft.titleFr}
              onChange={(e) => setDraft({ ...draft, titleFr: e.target.value })}
            />
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={draft.killSwitch}
                onChange={(e) => setDraft({ ...draft, killSwitch: e.target.checked })}
              />
              Kill switch (disable everywhere)
            </label>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={draft.xafSupported}
                onChange={(e) => setDraft({ ...draft, xafSupported: e.target.checked })}
              />
              XAF supported
            </label>
          </div>
          <MotionButton variant="primary" loading={saving} onClick={save}>
            {T('admin_publish_content', 'Publish content')}
          </MotionButton>
        </label>
      </div>
    </div>
  );
}
