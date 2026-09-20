'use client';

/**
 * RegistryPage — generic CRUD console over /api/admin/registry/:domain.
 *
 * Powers IP Blocklist, Rate-Limit Settings, Payment Providers and Routing
 * Rules with one consistent UI: table + search + export + bulk delete,
 * create/edit dialog, per-row delete confirm. Every mutation is audit-logged
 * server-side.
 */
import * as React from 'react';
import { Plus } from 'lucide-react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, AdminTable, ConfirmDialog, StatusBadge, tx, useAdminText, type Column } from '@/components/admin/admin-ui';
import { MotionButton } from '@/components/ui/motion-button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

export interface RegistryField {
  key: string;
  label: string;
  placeholder?: string;
  type?: 'text' | 'number' | 'select';
  options?: string[];
  required?: boolean;
}

type Row = { id: string } & Record<string, unknown>;

export function RegistryPage({
  domain,
  title,
  sub,
  fields,
  columns,
  searchKeys,
  emptyHint,
}: {
  domain: string;
  title: string;
  sub: string;
  fields: RegistryField[];
  columns: Column<Row>[];
  searchKeys: string[];
  emptyHint: string;
}) {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const T = useAdminText();
  const [rows, setRows] = React.useState<Row[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Row | null>(null);
  const [form, setForm] = React.useState<Record<string, string>>({});
  const [saving, setSaving] = React.useState(false);
  const [deleting, setDeleting] = React.useState<Row | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const j = await call<{ items: Row[] }>(`/api/admin/registry/${domain}?limit=200`);
      setRows(j.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [call, domain]);

  React.useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(Object.fromEntries(fields.map((f) => [f.key, ''])));
    setDialogOpen(true);
  };

  const openEdit = (row: Row) => {
    setEditing(row);
    setForm(Object.fromEntries(fields.map((f) => [f.key, String(row[f.key] ?? '')])));
    setDialogOpen(true);
  };

  const save = async () => {
    setSaving(true);
    try {
      const body: Record<string, unknown> = {};
      for (const f of fields) {
        const v = form[f.key]?.trim();
        if (f.required && !v) throw new Error(`${f.label} is required.`);
        body[f.key] = f.type === 'number' ? Number(v || 0) : v;
      }
      if (editing) {
        await call(`/api/admin/registry/${domain}/${editing.id}`, { method: 'PATCH', body: JSON.stringify(body) });
      } else {
        await call(`/api/admin/registry/${domain}`, { method: 'POST', body: JSON.stringify(body) });
      }
      setDialogOpen(false);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const bulkDelete = async (ids: string[]) => {
    await Promise.all(ids.map((id) => call(`/api/admin/registry/${domain}/${id}`, { method: 'DELETE' }).catch(() => null)));
    await load();
  };

  return (
    <div>
      <AdminPageHeader
        title={title}
        sub={sub}
        actions={
          <MotionButton variant="primary" size="sm" arrow onClick={openCreate}>
            <Plus className="size-4" aria-hidden="true" /> {T('admin_new_entry', 'New entry')}
          </MotionButton>
        }
      />
      <AdminTable<Row>
        columns={[
          ...columns,
          {
            key: '__actions',
            header: '',
            render: (row) => (
              <button
                type="button"
                onClick={() => openEdit(row)}
                className="rounded-lg px-2 py-1 text-sm font-semibold text-brand hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                {T('admin_edit', 'Edit')}
              </button>
            ),
          },
        ]}
        rows={rows}
        loading={loading}
        error={error}
        onRetry={load}
        searchKeys={searchKeys}
        emptyHint={emptyHint}
        bulkActions={[{ label: T('admin_delete', 'Delete'), onSelect: bulkDelete }]}
      />

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>{editing ? `Edit ${title}` : `New ${title}`}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            {fields.map((f) => (
              <label key={f.key} className="grid gap-1 text-sm">
                <span className="font-semibold text-foreground">
                  {f.label} {f.required && <span className="text-error">*</span>}
                </span>
                {f.type === 'select' ? (
                  <select
                    value={form[f.key] ?? ''}
                    onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                    className="h-11 rounded-xl border border-border bg-background px-3 text-foreground"
                  >
                    <option value="">{T('admin_select_option', 'Select…')}</option>
                    {f.options?.map((o) => (
                      <option key={o} value={o}>{o}</option>
                    ))}
                  </select>
                ) : (
                  <Input
                    type={f.type === 'number' ? 'number' : 'text'}
                    value={form[f.key] ?? ''}
                    onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                    placeholder={f.placeholder}
                    className="h-11 rounded-xl"
                  />
                )}
              </label>
            ))}
            {error && <p className="text-sm font-semibold text-error">{error}</p>}
            <MotionButton variant="primary" loading={saving} onClick={save} className="mt-1">
              {editing ? T('admin_save_changes', 'Save changes') : T('admin_create_entry', 'Create entry')}
            </MotionButton>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(v) => { if (!v) setDeleting(null); }}
        title={T('admin_delete_title', 'Delete entry?')}
        body={T('admin_delete_body', 'This permanently removes the entry. This cannot be undone.')}
        confirmLabel={T('admin_delete', 'Delete')}
        onConfirm={async () => {
          if (!deleting) return;
          await call(`/api/admin/registry/${deleting.id}`, { method: 'DELETE' }).catch(() => null);
          setDeleting(null);
          await load();
        }}
      />
    </div>
  );
}

export { StatusBadge };
export default RegistryPage;
