'use client';

/** /admin/events — Event Tickets management (CRUD: Early Bird / Standard / VIP / VVIP, active toggle, remaining inventory). */
import * as React from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, AdminTable, StatusBadge } from '@/components/admin/admin-ui';
import { MotionButton } from '@/components/ui/motion-button';
import { Input } from '@/components/ui/input';

interface EventRow {
  id: string;
  title: string;
  tier: string;
  priceMinor: number;
  remainingInventory: number;
  totalInventory: number;
  active: boolean;
  category?: string;
  createdAt: string;
}

interface EventFormValues {
  title: string;
  description?: string;
  tier: 'early_bird' | 'standard' | 'vip' | 'vvip';
  priceMinor: number;
  remainingInventory: number;
  totalInventory: number;
  active: boolean;
  category?: string;
}

export default function EventsPage() {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const [events, setEvents] = React.useState<EventRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [form, setForm] = React.useState<EventFormValues>({
    title: '',
    tier: 'standard',
    priceMinor: 0,
    remainingInventory: 0,
    totalInventory: 0,
    active: true,
    category: undefined,
  });
  const [editingId, setEditingId] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const j = await call<{ items: EventRow[] }>('/api/admin/events');
      setEvents(j.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [call]);

  React.useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingId) {
        await call(`/api/admin/events`, {
          method: 'POST',
          body: JSON.stringify({ ...form, id: editingId }),
        });
        setEditingId(null);
      } else {
        await call('/api/admin/events', {
          method: 'POST',
          body: JSON.stringify(form),
        });
      }
      setForm({
        title: '',
        tier: 'standard',
        priceMinor: 0,
        remainingInventory: 0,
        totalInventory: 0,
        active: true,
        category: undefined,
      });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this event?')) return;
    try {
      await call(`/api/admin/events`, {
        method: 'POST',
        body: JSON.stringify({ id }),
      });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleToggleActive = async (id: string) => {
    try {
      await call(`/api/admin/events`, {
        method: 'POST',
        body: JSON.stringify({ id, toggleActive: true }),
      });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  if (loading) {
    return (
      <div className="mb-4 rounded-2xl border border-border p-6">
        <p className="text-center text-muted-foreground">Loading events...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-border p-6">
        <p className="text-sm font-semibold text-error">{error}</p>
      </div>
    );
  }

  return (
    <div>
      <AdminPageHeader
        title="Event Tickets"
        sub="Create, edit, and manage event tickets with tiered pricing"
        actions={
          <MotionButton variant="outline" size="sm" onClick={() => setEditingId(null)}>
            New Event
          </MotionButton>
        }
      />

      <div className="mt-4">
        <form onSubmit={handleSave} className="space-y-3">
          <Input
            placeholder="Event title"
            value={form.title}
            onChange={(e) =>
              setForm({ ...form, title: e.target.value.trim() })
            }
          />
          <select
            value={form.tier}
            onChange={(e) =>
              setForm({ ...form, tier: e.target.value as 'early_bird' | 'standard' | 'vip' | 'vvip' })
            }
          >
            <option value="early_bird">Early Bird</option>
            <option value="standard">Standard</option>
            <option value="vip">VIP</option>
            <option value="vvip">VVIP</option>
          </select>
          <Input
            type="number"
            placeholder="Price (minor units, e.g. 1000 = 10.00 XAF)"
            value={form.priceMinor}
            onChange={(e) =>
              setForm({ ...form, priceMinor: Number(e.target.value) })
            }
          />
          <Input
            type="number"
            placeholder="Remaining inventory"
            value={form.remainingInventory}
            onChange={(e) =>
              setForm({ ...form, remainingInventory: Number(e.target.value) })
            }
          />
          <Input
            type="number"
            placeholder="Total inventory"
            value={form.totalInventory}
            onChange={(e) =>
              setForm({ ...form, totalInventory: Number(e.target.value) })
            }
          />
          <select
            value={form.category ?? ''}
            onChange={(e) =>
              setForm({ ...form, category: e.target.value || undefined })
            }
          >
            <option value="">(none)</option>
            <option value="concert">Concert</option>
            <option value="festival">Festival</option>
            <option value="workshop">Workshop</option>
            <option value="movie">Movie</option>
          </select>
          <Input
            type="checkbox"
            checked={form.active}
            onChange={(e) => setForm({ ...form, active: e.target.checked })}
            aria-label="Active"
          />
          <label>Active</label>
          <div className="flex gap-2">
            <MotionButton type="submit" variant="primary">Save Event</MotionButton>
            {editingId && (
              <MotionButton
                variant="outline"
                size="sm"
                onClick={() => setEditingId(null)}
              >Cancel</MotionButton>
            )}
          </div>
        </form>
      </div>

      <div className="mt-6">
        <AdminTable<EventRow>
          columns={[
            { key: 'title', header: 'Title', render: (r) => <span>{r.title}</span> },
            { key: 'tier', header: 'Tier', render: (r) => <StatusBadge status={r.tier} /> },
            { key: 'priceMinor', header: 'Price', render: (r) => <span className="font-mono">{r.priceMinor.toLocaleString()} XAF</span> },
            { key: 'remainingInventory', header: 'Remaining', render: (r) => <span>{r.remainingInventory} / {r.totalInventory}</span> },
            { key: 'active', header: 'Active', render: (r) => <StatusBadge status={r.active ? 'active' : 'inactive'} /> },
            { key: 'category', header: 'Category', render: (r) => r.category || '-' },
            { key: 'createdAt', header: 'Created', render: (r) => r.createdAt.split('T')[0] },
            {
              key: '__actions',
              header: '',
              render: (r) => (
                <span className="flex flex-wrap gap-1">
                  <MotionButton
                    variant="outline"
                    size="sm"
                    onClick={() => setEditingId(r.id)}
                  >Edit</MotionButton>
                  <MotionButton
                    variant="destructive"
                    size="sm"
                    onClick={() => handleDelete(r.id)}
                  >Delete</MotionButton>
                </span>
              ),
            },
          ]}
          rows={events}
          loading={loading}
          error={error}
          onRetry={load}
          searchKeys={['title', 'tier', 'category']}
          emptyHint="No events found."
        />
      </div>
    </div>
  );
}