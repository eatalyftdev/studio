'use client';

/**
 * Trip manifests — ONE shared page for agency + station panels (C7).
 * kit PageHeader/DataTable/EmptyState/SkeletonList (cards on mobile),
 * filters, per-trip preview + Download PDF (generate-or-reuse), Saved
 * versions tab with who/when + data-changed indicator. 320–1280px,
 * light/dark, EN/FR (manifest_* keys), no overlap, no horizontal scroll.
 */
import * as React from 'react';
import { useUser, useFirestore, useMemoFirebase, useCollection } from '@/firebase';
import { collection, query, where, orderBy, limit, doc, getDoc } from 'firebase/firestore';
import { useTranslation } from '@/lib/i18n';
import { PageHeader, DataTable, EmptyState, SkeletonList } from '@/components/kit';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Download, Eye, FileText, Printer, RefreshCw } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { initialsBadge } from '@/lib/manifests/logo';

interface TripRow {
  id: string;
  origin: string;
  destination: string;
  departureAt: unknown;
  busNumber: string;
  /** Optional branch assignment used to scope branch-manager manifests. */
  branchId?: string | null;
  totalSeats: number;
  bookedSeats: string[];
  status: string;
}

interface PreviewGroup {
  key: string;
  title: string;
  station: string | null;
  tickets: Array<{ ticketId: string; seat: string; name: string; phone: string; reference: string; method: string; amountXaf: number; soldByName: string; source: string }>;
  subtotal: number;
}

interface Preview {
  trip: { tripId: string; origin: string; destination: string; departure: string; busId: string; plate: string; capacity: number; agencyName?: string; agencyLogoUrl?: string | null };
  groups: PreviewGroup[];
  totals: { perAgent: Array<{ name: string; total: number }>; perMethod: Array<{ method: string; total: number }>; grand: number };
  excludedCount: number;
  sold: number;
  free: number;
  occupancyPct: number;
  hash: string;
  savedVersion: number | null;
  savedHash: string | null;
  role: string;
}

interface SavedVersion {
  id: string;
  trip_id?: string;
  version: number;
  status: string;
  generated_by: string;
  generated_at: string;
  totals: { grand?: number; sold?: number } | null;
}

function dayISO(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
}

function fmtDate(v: unknown): string {
  try {
    const d = (v as { toDate?: () => Date })?.toDate?.() ?? (v ? new Date(v as string) : null);
    return d ? d.toLocaleString() : '—';
  } catch { return '—'; }
}

export function ManifestsPage({ scope }: { scope: 'agency' | 'station' }) {
  const { t } = useTranslation();
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [agencyId, setAgencyId] = React.useState<string | null>(null);
  const [filterText, setFilterText] = React.useState('');
  const [filterStatus, setFilterStatus] = React.useState('all');
  const [filterFrom, setFilterFrom] = React.useState('');
  const [filterTo, setFilterTo] = React.useState('');
  const [openTrip, setOpenTrip] = React.useState<string | null>(null);
  const [preview, setPreview] = React.useState<Preview | null>(null);
  const [previewLoading, setPreviewLoading] = React.useState(false);
  const [versions, setVersions] = React.useState<SavedVersion[]>([]);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [disabled, setDisabled] = React.useState(false);
  const [tab, setTab] = React.useState<'trips' | 'saved'>('trips');
  const [agencyVersions, setAgencyVersions] = React.useState<SavedVersion[]>([]);
  const [agencyLoading, setAgencyLoading] = React.useState(false);

  const [membershipScope, setMembershipScope] = React.useState<{ role: string; branchId: string | null; terminalIds: string[] } | null>(null);

  React.useEffect(() => {
    if (!user || !firestore) return;
    let active = true;
    (async () => {
      try {
        const membershipSnap = await getDoc(doc(firestore, 'agency_memberships', user.uid));
        if (membershipSnap.exists()) {
          const membership = membershipSnap.data();
          if (active && membership.status !== 'inactive' && membership.status !== 'suspended') {
            setAgencyId(String(membership.agencyId || ''));
            setMembershipScope({
              role: String(membership.role || ''),
              branchId: typeof membership.branchId === 'string' ? membership.branchId : null,
              terminalIds: Array.isArray(membership.terminalIds) ? membership.terminalIds.filter((v: unknown): v is string => typeof v === 'string') : [],
            });
            return;
          }
        }
        const profileCollection = scope === 'station' ? 'users' : 'sub_agents';
        const snap = await getDoc(doc(firestore, profileCollection, user.uid));
        const profile = snap.exists() ? snap.data() : {};
        if (active) {
          setAgencyId(String(profile.managedAgencyId || profile.agencyId || user.uid));
          setMembershipScope(null);
        }
      } catch {
        if (active) {
          setAgencyId(user.uid);
          setMembershipScope(null);
        }
      }
    })();
    return () => { active = false; };
  }, [user, firestore, scope]);

  React.useEffect(() => {
    if (tab !== 'saved' || !agencyId) return;
    let cancelled = false;
    setAgencyLoading(true);
    fetch(`/api/bus/manifests?agency=1&agencyId=${encodeURIComponent(agencyId)}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => { if (!cancelled) setAgencyVersions(d?.versions ?? []); })
      .catch(() => { /* surfaced by the empty state */ })
      .finally(() => { if (!cancelled) setAgencyLoading(false); });
    return () => { cancelled = true; };
  }, [tab, agencyId]);

  const tripsQuery = useMemoFirebase(() => {
    if (!firestore || !agencyId) return null;
    return query(collection(firestore, 'trips'), where('agencyId', '==', agencyId), orderBy('departureAt', 'desc'), limit(50));
  }, [firestore, agencyId]);

  const { data: tripsRaw, isLoading } = useCollection<TripRow>(tripsQuery);
  const trips = (tripsRaw ?? []).filter((x) => {
    if (x.id === '_init') return false;
    if (!membershipScope) return true;
    if (membershipScope.role === 'branch_manager') return !!membershipScope.branchId && x.branchId === membershipScope.branchId;
    if (membershipScope.role === 'terminal_agent') {
      const terminalId = String((x as any).terminalId || (x as any).stationId || '');
      return !!terminalId && membershipScope.terminalIds.includes(terminalId);
    }
    return true;
  });

  const filtered = trips.filter((x) => {
    if (filterStatus !== 'all' && x.status !== filterStatus) return false;
    const hay = `${x.origin} ${x.destination} ${x.busNumber}`.toLowerCase();
    if (filterText && !hay.includes(filterText.toLowerCase())) return false;
    const ms = (() => { try { return ((x.departureAt as { toDate?: () => Date })?.toDate?.() ?? new Date(x.departureAt as string)).getTime(); } catch { return 0; } })();
    if (filterFrom && ms < new Date(`${filterFrom}T00:00:00`).getTime()) return false;
    if (filterTo && ms > new Date(`${filterTo}T23:59:59`).getTime()) return false;
    return true;
  });

  async function api(path: string, init?: RequestInit) {
    const res = await fetch(path, { cache: 'no-store', ...init });
    const data = await res.json().catch(() => ({}));
    if (data?.error === 'MANIFESTS_DISABLED') setDisabled(true);
    return { res, data };
  }

  async function loadPreview(tripId: string) {
    setPreviewLoading(true);
    try {
      const { res, data } = await api(`/api/bus/trips/${encodeURIComponent(tripId)}/manifest`);
      if (!res.ok) throw new Error(data?.error || 'failed');
      setPreview(data);
      const v = await api(`/api/bus/manifests?tripId=${encodeURIComponent(tripId)}`);
      if (v.res.ok) setVersions(v.data.versions ?? []);
    } catch (e) {
      toast({ variant: 'destructive', title: 'Preview failed', description: (e as Error).message });
    } finally {
      setPreviewLoading(false);
    }
  }

  const requestedTripHandled = React.useRef(false);

  React.useEffect(() => {
    if (requestedTripHandled.current || !agencyId || typeof window === 'undefined') return;
    const requestedTripId = new URLSearchParams(window.location.search).get('tripId');
    if (!requestedTripId) return;
    requestedTripHandled.current = true;
    setTab('trips');
    setOpenTrip(requestedTripId);
    void loadPreview(requestedTripId);
  }, [agencyId]);

  async function downloadPdf(tripId: string) {
    setBusy(tripId);
    try {
      if (scope === 'station' || preview?.role === 'subagent') {
        const res = await fetch(`/api/bus/trips/${encodeURIComponent(tripId)}/manifest?format=pdf`, {
          cache: 'no-store',
          credentials: 'same-origin',
        });
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          throw new Error(errBody?.error || 'Download failed');
        }
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `manifest-${tripId}.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        return;
      }
      const gen = await api(`/api/bus/trips/${encodeURIComponent(tripId)}/manifest`, { method: 'POST' });
      if (!gen.res.ok) throw new Error(gen.data?.error || 'generate failed');
      const pdf = await api(`/api/bus/manifests/${encodeURIComponent(gen.data.manifestId)}/pdf`);
      if (!pdf.res.ok || !pdf.data?.url) throw new Error(pdf.data?.error || 'sign failed');
      window.open(pdf.data.url, '_blank', 'noopener');
      const v = await api(`/api/bus/manifests?tripId=${encodeURIComponent(tripId)}`);
      if (v.res.ok) setVersions(v.data.versions ?? []);
    } catch (e) {
      toast({ variant: 'destructive', title: 'Download failed', description: (e as Error).message });
    } finally {
      setBusy(null);
    }
  }

  async function redownload(manifestId: string) {
    setBusy(manifestId);
    try {
      const pdf = await api(`/api/bus/manifests/${encodeURIComponent(manifestId)}/pdf`);
      if (!pdf.res.ok || !pdf.data?.url) throw new Error(pdf.data?.error || 'sign failed');
      window.open(pdf.data.url, '_blank', 'noopener');
    } catch (e) {
      toast({ variant: 'destructive', title: 'Download failed', description: (e as Error).message });
    } finally {
      setBusy(null);
    }
  }

  if (isUserLoading) return <SkeletonList rows={4} />;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 p-4 sm:p-6 print:m-0 print:max-w-none print:p-0">
      <div className="print:hidden">
        <PageHeader
          title={t('manifest_title')}
          sub={t('manifest_sub')}
        />
      </div>
      {disabled && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm print:hidden" role="status">
          {t('manifest_disabled')}
        </div>
      )}
      <div className="flex gap-2 print:hidden" role="tablist" aria-label={t('manifest_title')}>
        <Button type="button" role="tab" aria-selected={tab === 'trips'} variant={tab === 'trips' ? 'default' : 'outline'} className="h-11 min-h-[44px] rounded-xl" onClick={() => setTab('trips')}>
          {t('manifest_tab_trips')}
        </Button>
        <Button type="button" role="tab" aria-selected={tab === 'saved'} variant={tab === 'saved' ? 'default' : 'outline'} className="h-11 min-h-[44px] rounded-xl" onClick={() => setTab('saved')}>
          {t('manifest_tab_saved')}
        </Button>
      </div>

      {tab === 'trips' && (
      <>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 print:hidden">
        <Input value={filterText} onChange={(e) => setFilterText(e.target.value)} placeholder={t('manifest_filter_search')} aria-label={t('manifest_filter_search')} className="h-11 rounded-xl" />
        <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} aria-label={t('manifest_filter_status')} className="h-11 rounded-xl border border-border bg-background px-3 text-sm">
          <option value="all">{t('manifest_all')}</option>
          {['scheduled', 'boarding', 'in_progress', 'completed', 'cancelled'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <Input type="date" value={filterFrom} onChange={(e) => setFilterFrom(e.target.value)} aria-label={t('manifest_from')} className="h-11 rounded-xl" />
        <Input type="date" value={filterTo} onChange={(e) => setFilterTo(e.target.value)} aria-label={t('manifest_to')} className="h-11 rounded-xl" />
      </div>

      <div className="flex flex-wrap gap-2 print:hidden">
        <Button type="button" size="sm" variant="outline" className="h-9 rounded-full" onClick={() => { setFilterFrom(dayISO(-1)); setFilterTo(dayISO(-1)); }}>{t('manifest_yesterday')}</Button>
        <Button type="button" size="sm" variant="outline" className="h-9 rounded-full" onClick={() => { setFilterFrom(dayISO(0)); setFilterTo(dayISO(0)); }}>{t('manifest_today')}</Button>
        <Button type="button" size="sm" variant="outline" className="h-9 rounded-full" onClick={() => { setFilterFrom(dayISO(1)); setFilterTo(dayISO(1)); }}>{t('manifest_tomorrow')}</Button>
        <Button type="button" size="sm" variant="ghost" className="h-9 rounded-full" onClick={() => { setFilterFrom(''); setFilterTo(''); }}>{t('manifest_all')}</Button>
      </div>

      <div className="print:hidden">
      {isLoading || !agencyId ? (
        <SkeletonList rows={4} />
      ) : filtered.length === 0 ? (
        <EmptyState title={t('manifest_empty')} body={t('manifest_empty_body')} />
      ) : (
        <DataTable<TripRow & { id: string }>
          rows={filtered as Array<TripRow & { id: string }>}
          columns={[
            {
              header: t('manifest_trip'), label: t('manifest_trip'),
              render: (r) => (
                <span>
                  <span className="block font-bold">{r.origin} → {r.destination}</span>
                  <span className="block text-xs text-muted-foreground">{fmtDate(r.departureAt)} · {r.busNumber} · {r.status}</span>
                </span>
              ),
            },
            {
              header: t('manifest_sold'), label: t('manifest_sold'),
              render: (r) => <span className="tabular-nums font-bold">{(r.bookedSeats ?? []).length}/{r.totalSeats ?? 0}</span>,
            },
            {
              header: t('manifest_actions'), label: t('manifest_actions'),
              render: (r) => (
                <span className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="outline" className="h-11 min-h-[44px] rounded-xl" onClick={() => { setOpenTrip(r.id); setPreview(null); loadPreview(r.id); }}>
                    <Eye size={15} className="mr-1.5" aria-hidden /> {t('manifest_view')}
                  </Button>
                  <Button type="button" size="sm" className="h-11 min-h-[44px] rounded-xl" disabled={busy === r.id} onClick={() => downloadPdf(r.id)}>
                    <Download size={15} className="mr-1.5" aria-hidden /> {busy === r.id ? '…' : t('manifest_download')}
                  </Button>
                </span>
              ),
            },
          ]}
        />
      )}
      </div>
      </>
      )}

      {tab === 'saved' && (
        <div className="print:hidden">
          {agencyLoading ? (
            <SkeletonList rows={3} />
          ) : agencyVersions.length === 0 ? (
            <EmptyState title={t('manifest_no_versions')} body={t('manifest_empty_body')} />
          ) : (
            <ul className="space-y-2">
              {agencyVersions.map((v) => (
                <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 px-3 py-2 text-sm">
                  <span className="min-w-0 truncate">
                    v{v.version} · {v.status} · {(v.totals?.grand ?? 0).toLocaleString('en-US')} XAF · {v.generated_at ? new Date(v.generated_at).toLocaleString() : '—'}{v.generated_by ? ` · ${v.generated_by}` : ''}
                  </span>
                  <Button type="button" size="sm" variant="outline" className="h-10 min-h-[40px] rounded-xl" disabled={busy === v.id} onClick={() => redownload(v.id)}>
                    <Download size={14} className="mr-1.5" aria-hidden /> {t('manifest_download')}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {openTrip && (
        <section aria-label={t('manifest_preview')} className="space-y-4 rounded-[1.75rem] border border-border/70 bg-card p-4 sm:p-6">
          {previewLoading || !preview ? (
            <SkeletonList rows={3} />
          ) : (
            <>
              <div className="mb-3 hidden items-center justify-between gap-3 border-b-2 border-primary pb-2 print:flex">
                <span className="flex items-center gap-3">
                  {preview.trip.agencyLogoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={preview.trip.agencyLogoUrl} alt="" className="h-10 w-10 rounded object-contain" />
                  ) : (
                    <span className="flex h-10 w-10 items-center justify-center rounded bg-primary text-sm font-black text-primary-foreground">
                      {initialsBadge(preview.trip.agencyName ?? '')}
                    </span>
                  )}
                  <span className="text-lg font-black uppercase">{preview.trip.agencyName ?? ''}</span>
                </span>
                <span className="text-sm font-black text-primary">Eatalyft Bus System</span>
              </div>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-black tracking-tight">{preview.trip.origin} → {preview.trip.destination}</h2>
                  <p className="text-xs text-muted-foreground">{preview.trip.departure} · {preview.trip.busId} · {preview.sold}/{preview.trip.capacity} ({preview.occupancyPct}%)</p>
                  <p className="mt-1 text-sm font-black text-primary tabular-nums">{preview.totals.grand.toLocaleString('en-US')} XAF</p>
                  {preview.excludedCount > 0 && (
                    <p className="text-xs text-muted-foreground">{t('manifest_excluded')}: {preview.excludedCount}</p>
                  )}
                </div>
                <span className="flex flex-wrap gap-2 print:hidden">
                  <Button type="button" size="sm" className="h-11 min-h-[44px] rounded-xl" disabled={busy === preview.trip.tripId} onClick={() => downloadPdf(preview.trip.tripId)}>
                    <Download size={15} className="mr-1.5" aria-hidden /> {busy === preview.trip.tripId ? '…' : t('manifest_download')}
                  </Button>
                  <Button type="button" size="sm" variant="outline" className="h-11 min-h-[44px] rounded-xl" onClick={() => window.print()}>
                    <Printer size={15} className="mr-1.5" aria-hidden /> {t('manifest_print')}
                  </Button>
                  <Button type="button" size="sm" variant="outline" className="h-11 min-h-[44px] rounded-xl" onClick={() => { setOpenTrip(null); setPreview(null); }}>
                    {t('manifest_close')}
                  </Button>
                </span>
              </div>
              {preview.savedVersion !== null && preview.savedHash !== preview.hash && (
                <p className="flex items-center gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-600 dark:text-amber-400" role="status">
                  <RefreshCw size={13} aria-hidden /> {t('manifest_changed', { version: preview.savedVersion })}
                </p>
              )}
              {preview.groups.map((g) => (
                <div key={g.key} className="overflow-hidden rounded-2xl border border-border/60">
                  <div className="flex items-center justify-between gap-2 bg-secondary/40 px-4 py-2.5">
                    <p className="truncate text-xs font-black uppercase tracking-widest">{g.title}{g.station ? ` · ${g.station}` : ''}</p>
                    <p className="shrink-0 text-xs font-black tabular-nums">{g.tickets.length} · {g.subtotal.toLocaleString('en-US')}</p>
                  </div>
                  <ul className="divide-y divide-border/40">
                    {g.tickets.map((row) => (
                      <li key={row.ticketId} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                        <span className="min-w-0">
                          <span className="mr-2 inline-block w-10 shrink-0 rounded-md bg-secondary px-1.5 py-0.5 text-center text-xs font-black tabular-nums">{row.seat}</span>
                          <span className="font-bold">{row.name}</span>
                          <span className="ml-2 text-xs text-muted-foreground">{row.reference}</span>
                        </span>
                        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{row.method} · <strong className="text-foreground">{row.amountXaf.toLocaleString('en-US')}</strong></span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              <div className="print:hidden">
                <h3 className="mb-2 flex items-center gap-2 text-xs font-black uppercase tracking-[0.2em] text-muted-foreground">
                  <FileText size={13} aria-hidden /> {t('manifest_saved')}
                </h3>
                {versions.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t('manifest_no_versions')}</p>
                ) : (
                  <ul className="space-y-2">
                    {versions.map((v) => (
                      <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 px-3 py-2 text-sm">
                        <span>v{v.version} · {v.status} · {(v.totals?.grand ?? 0).toLocaleString('en-US')} XAF · {v.generated_at ? new Date(v.generated_at).toLocaleString() : '—'}</span>
                        <Button type="button" size="sm" variant="outline" className="h-10 min-h-[40px] rounded-xl" disabled={busy === v.id} onClick={() => redownload(v.id)}>
                          <Download size={14} className="mr-1.5" aria-hidden /> {t('manifest_download')}
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
