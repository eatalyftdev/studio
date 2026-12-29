'use client';

/** /admin/events/bookings — Responsive paginated table with QR status, cancel/refund actions. */
import * as React from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, AdminTable, StatusBadge } from '@/components/admin/admin-ui';
import { MotionButton } from '@/components/ui/motion-button';
import { Input } from '@/components/ui/input';

interface BookingRow {
  id: string;
  eventId: string;
  userId: string;
  tier: string;
  status: 'confirmed' | 'used' | 'cancelled' | 'refunded';
  qrCode?: string;
  bookedAt: string;
  usedAt?: string;
  refundedAt?: string;
}

interface BookingsQuery {
  eventId?: string;
  status?: string;
  limit?: number;
  offset?: number;
}

export default function EventsBookingsPage() {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const [bookings, setBookings] = React.useState<BookingRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [query, setQuery] = React.useState<BookingsQuery>({});
  const [deleteId, setDeleteId] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const url = new URL(`/api/admin/events/bookings?limit=50&offset=${query.offset || 0}`, window.location.origin);
      if (query.eventId) url.searchParams.set('eventId', query.eventId);
      if (query.status) url.searchParams.set('status', query.status);
      const j = await call<{ items: BookingRow[]; total: number }>(url.pathname + url.searchParams.toString());
      setBookings(j.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [call, query]);

  React.useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const handleStatusChange = async (id: string, status: 'confirmed' | 'used' | 'cancelled' | 'refunded') => {
    try {
      await call(`/api/admin/events/bookings`, {
        method: 'PUT',
        body: JSON.stringify({ id, status }),
      });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this booking?')) return;
    try {
      await call(`/api/admin/events/bookings`, {
        method: 'DELETE',
        body: JSON.stringify({ id }),
      });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  if (loading) {
    return (
      <div className="mb-4 rounded-2xl border border-border p-6">
        <p className="text-center text-muted-foreground">Loading bookings...</p>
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
        title="Event Bookings"
        sub="Manage event ticket bookings with status tracking and QR codes"
        actions={
          <Input
            placeholder="Filter by event ID..."
            value={query.eventId || ''}
            onChange={(e) =>
              setQuery({ ...query, eventId: e.target.value.trim() })
            }
            className="h-11 rounded-xl bg-muted/50 pl-9 w-64"
          />
        }
      />

      <div className="mt-4">
        <AdminTable<BookingRow>
          columns={[
            { key: 'eventId', header: 'Event', render: (r) => <span>{r.eventId.substring(0, 8)}...</span> },
            { key: 'tier', header: 'Tier', render: (r) => <StatusBadge status={r.tier} /> },
            { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
            { key: 'bookedAt', header: 'Booked At', render: (r) => r.bookedAt.split('T')[0] },
            { key: 'usedAt', header: 'Used At', render: (r) => r.usedAt ? r.usedAt.split('T')[0] : '-' },
            { key: 'refundedAt', header: 'Refunded At', render: (r) => r.refundedAt ? r.refundedAt.split('T')[0] : '-' },
            {
              key: '__actions',
              header: '',
              render: (r) => (
                <span className="flex flex-wrap gap-1">
                  <MotionButton
                    variant="outline"
                    size="sm"
                    onClick={() => handleStatusChange(r.id, 'used')}
                  >Used</MotionButton>
                  <MotionButton
                    variant="outline"
                    size="sm"
                    onClick={() => handleStatusChange(r.id, 'refunded')}
                  >Refund</MotionButton>
                  <MotionButton
                    variant="destructive"
                    size="sm"
                    onClick={() => handleDelete(r.id)}
                  >Delete</MotionButton>
                </span>
              ),
            },
          ]}
          rows={bookings}
          loading={loading}
          error={error}
          onRetry={load}
          searchKeys={['eventId', 'tier', 'status']}
          emptyHint="No bookings found."
        />
      </div>
    </div>
  );
}