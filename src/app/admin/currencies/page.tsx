'use client';

/**
 * /admin/currencies — FX & Currencies console (Phase 5).
 *
 * Engine status + manual refresh, current-rate board, manual overrides,
 * margin control, catalog, and rate-change audit history. All data flows
 * through the admin FX API (permission-gated server-side).
 */
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/firebase';
import { useRequireRole } from '@/hooks/use-require-role';

interface Overview {
  config: { pivot: string; refreshIntervalSeconds: number; staleAfterSeconds: number; deviationThresholdPct: number; quoteTtlSeconds: number; majorPairs: string[] };
  lastRefresh: { at: string; pairs: number } | null;
  providers: Array<{ id: string; label: string; ready: boolean }>;
  rates: Array<{ base: string; quote: string; rate: number; source: string; fetchedAt: string; isManualOverride: boolean }>;
  currencies: Array<{ code: string; name: string; symbol: string; icon: string; decimalPlaces: number; isSelectable: boolean }>;
  margins: Array<{ base: string | null; quote: string | null; spreadPercent: number; fixedFeeMinor: number; minQuoteMinor: number | null; maxQuoteMinor: number | null; updatedBy: string | null }>;
  history: Array<{ base: string; quote: string; oldRate: number | null; newRate: number; source: string; reason: string | null; changedBy: string; createdAt: string }>;
}

const card = 'rounded-2xl border border-border bg-card p-5 shadow-sm';
const h2 = 'mb-3 text-base font-bold text-foreground';
const input = 'h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand';
const btn = 'inline-flex h-10 items-center justify-center rounded-xl bg-brand px-4 text-sm font-semibold text-brand-fg transition-opacity hover:opacity-90 disabled:opacity-50';
const btnGhost = 'inline-flex h-10 items-center justify-center rounded-xl border border-border px-4 text-sm font-semibold text-foreground hover:bg-muted/60 disabled:opacity-50';
const th = 'px-3 py-2 text-left text-xs font-bold uppercase tracking-wider text-muted-foreground';
const td = 'px-3 py-2 text-sm text-foreground';

export default function AdminCurrenciesPage() {
  const { isChecking } = useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const auth = useAuth();

  const [data, setData] = useState<Overview | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [ovForm, setOvForm] = useState({ base: 'USD', quote: 'XAF', rate: '', reason: '' });
  const [mgForm, setMgForm] = useState({ base: '', quote: '', spreadPercent: '0', fixedFeeMinor: '0' });
  const [notice, setNotice] = useState<string | null>(null);

  const getToken = useCallback(async (): Promise<string> => {
    const u = auth.currentUser;
    if (!u) throw new Error('You must be signed in as admin.');
    return u.getIdToken();
  }, [auth]);

  const api = useCallback(async <T,>(path: string, init?: RequestInit): Promise<T> => {
    const tok = await getToken();
    const res = await fetch(path, {
      ...init,
      headers: { ...(init?.headers ?? {}), Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' },
      cache: 'no-store',
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((j as { error?: string }).error || (j as { message?: string }).message || `Request failed (${res.status})`);
    return j as T;
  }, [getToken]);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      setData(await api<Overview>('/api/admin/fx/overview'));
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    if (!isChecking) load().catch(() => {});
  }, [isChecking, load]);

  const runRefresh = async () => {
    setRefreshing(true);
    setNotice(null);
    try {
      const r = await api<{ pairsWritten: number; provider: string }>('/api/fx/refresh', {
        method: 'POST',
        body: JSON.stringify({ force: true }),
      });
      setNotice(`Refresh complete via ${r.provider}: ${r.pairsWritten} pairs written.`);
      await load();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e));
    } finally {
      setRefreshing(false);
    }
  };

  const submitOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    try {
      await api('/api/admin/fx/override', {
        method: 'POST',
        body: JSON.stringify({
          base: ovForm.base.toUpperCase(),
          quote: ovForm.quote.toUpperCase(),
          rate: Number(ovForm.rate),
          reason: ovForm.reason || undefined,
        }),
      });
      setNotice(`Override published: ${ovForm.base.toUpperCase()}→${ovForm.quote.toUpperCase()} @ ${ovForm.rate}.`);
      setOvForm((f) => ({ ...f, rate: '', reason: '' }));
      await load();
    } catch (e2) {
      setNotice(e2 instanceof Error ? e2.message : String(e2));
    }
  };

  const submitMargin = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    try {
      const pair = mgForm.base.trim() && mgForm.quote.trim();
      await api('/api/admin/fx/margins', {
        method: 'POST',
        body: JSON.stringify({
          base: pair ? mgForm.base.toUpperCase() : null,
          quote: pair ? mgForm.quote.toUpperCase() : null,
          spreadPercent: Number(mgForm.spreadPercent),
          fixedFeeMinor: Number(mgForm.fixedFeeMinor),
        }),
      });
      setNotice(pair ? `Margin saved for ${mgForm.base.toUpperCase()}→${mgForm.quote.toUpperCase()}.` : 'Global margin saved.');
      await load();
    } catch (e2) {
      setNotice(e2 instanceof Error ? e2.message : String(e2));
    }
  };

  if (isChecking || loading) {
    return (
      <div className="p-6">
        <div className="h-8 w-64 animate-pulse rounded-lg bg-muted" />
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="h-48 animate-pulse rounded-2xl bg-muted" />
          <div className="h-48 animate-pulse rounded-2xl bg-muted" />
        </div>
      </div>
    );
  }

  if (err) {
    return (
      <div className="p-6">
        <h1 className="text-xl font-bold text-foreground">FX &amp; Currencies</h1>
        <p className="mt-2 text-sm text-error">{err}</p>
        <button type="button" onClick={load} className={btnGhost + ' mt-4'}>Retry</button>
      </div>
    );
  }

  return (
    <div className="space-y-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-foreground">FX &amp; Currencies</h1>
          <p className="text-sm text-muted-foreground">
            Engine status, rate board, overrides, margins, catalog, audit history.
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={load} className={btnGhost}>Reload</button>
          <button type="button" onClick={runRefresh} disabled={refreshing} className={btn}>
            {refreshing ? 'Refreshing…' : 'Refresh now'}
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-2xl border border-border bg-muted/40 px-4 py-3 text-sm text-foreground">{notice}</div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className={card}>
          <h2 className={h2}>Engine</h2>
          <dl className="space-y-1.5 text-sm">
            <div className="flex justify-between"><dt className="text-muted-foreground">Pivot</dt><dd className="font-semibold">{data?.config.pivot}</dd></div>
            <div className="flex justify-between"><dt className="text-muted-foreground">Last refresh</dt><dd className="font-semibold">{data?.lastRefresh ? `${data.lastRefresh.at} (${data.lastRefresh.pairs} pairs)` : 'never'}</dd></div>
            <div className="flex justify-between"><dt className="text-muted-foreground">Interval</dt><dd className="font-semibold">{data?.config.refreshIntervalSeconds}s</dd></div>
            <div className="flex justify-between"><dt className="text-muted-foreground">Stale after</dt><dd className="font-semibold">{data?.config.staleAfterSeconds}s</dd></div>
            <div className="flex justify-between"><dt className="text-muted-foreground">Deviation guard</dt><dd className="font-semibold">{data?.config.deviationThresholdPct}%</dd></div>
            <div className="flex justify-between"><dt className="text-muted-foreground">Quote TTL</dt><dd className="font-semibold">{data?.config.quoteTtlSeconds}s</dd></div>
          </dl>
          <h3 className="mb-2 mt-4 text-sm font-bold">Providers</h3>
          <ul className="space-y-1 text-sm">
            {data?.providers.map((p) => (
              <li key={p.id} className="flex justify-between">
                <span>{p.label} <span className="text-muted-foreground">({p.id})</span></span>
                <span className={p.ready ? 'text-green-600' : 'text-error'}>{p.ready ? 'ready' : 'off'}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className={card}>
          <h2 className={h2}>Manual override</h2>
          <form onSubmit={submitOverride} className="grid grid-cols-2 gap-2">
            <input aria-label="Base" value={ovForm.base} onChange={(e) => setOvForm({ ...ovForm, base: e.target.value })} className={input} maxLength={3} required />
            <input aria-label="Quote" value={ovForm.quote} onChange={(e) => setOvForm({ ...ovForm, quote: e.target.value })} className={input} maxLength={3} required />
            <input aria-label="Rate" type="number" step="any" min="0" value={ovForm.rate} onChange={(e) => setOvForm({ ...ovForm, rate: e.target.value })} className={input} placeholder="Rate (per 1 base)" required />
            <input aria-label="Reason" value={ovForm.reason} onChange={(e) => setOvForm({ ...ovForm, reason: e.target.value })} className={input} placeholder="Reason (audit)" maxLength={280} />
            <button type="submit" className={btn + ' col-span-2'}>Publish override</button>
          </form>
          <p className="mt-2 text-xs text-muted-foreground">Overrides survive engine refreshes. BEAC pegs are seeded as overrides.</p>

          <h2 className={h2 + ' mt-6'}>Margin (pair or global)</h2>
          <form onSubmit={submitMargin} className="grid grid-cols-2 gap-2">
            <input aria-label="Pair base (blank = global)" value={mgForm.base} onChange={(e) => setMgForm({ ...mgForm, base: e.target.value })} className={input} maxLength={3} placeholder="Base (blank=global)" />
            <input aria-label="Pair quote (blank = global)" value={mgForm.quote} onChange={(e) => setMgForm({ ...mgForm, quote: e.target.value })} className={input} maxLength={3} placeholder="Quote (blank=global)" />
            <input aria-label="Spread percent" type="number" step="any" min="0" max="100" value={mgForm.spreadPercent} onChange={(e) => setMgForm({ ...mgForm, spreadPercent: e.target.value })} className={input} required />
            <input aria-label="Fixed fee (minor)" type="number" step="1" min="0" value={mgForm.fixedFeeMinor} onChange={(e) => setMgForm({ ...mgForm, fixedFeeMinor: e.target.value })} className={input} required />
            <button type="submit" className={btn + ' col-span-2'}>Save margin</button>
          </form>
        </div>
      </div>

      <div className={card}>
        <h2 className={h2}>Rate board ({data?.rates.length ?? 0})</h2>
        <div className="max-h-96 overflow-auto rounded-xl border border-border/60">
          <table className="w-full border-collapse">
            <thead className="sticky top-0 bg-muted/60"><tr><th className={th}>Pair</th><th className={th}>Rate</th><th className={th}>Source</th><th className={th}>Fetched</th><th className={th}>Override</th></tr></thead>
            <tbody>
              {data?.rates.map((r) => (
                <tr key={`${r.base}-${r.quote}`} className="border-t border-border/50">
                  <td className={td + ' font-semibold'}>{r.base}→{r.quote}</td>
                  <td className={td}>{r.rate}</td>
                  <td className={td + ' text-muted-foreground'}>{r.source}</td>
                  <td className={td + ' text-muted-foreground'}>{new Date(r.fetchedAt).toLocaleString()}</td>
                  <td className={td}>{r.isManualOverride ? '🔒' : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className={card}>
          <h2 className={h2}>Margins ({data?.margins.length ?? 0})</h2>
          <table className="w-full border-collapse">
            <thead><tr><th className={th}>Pair</th><th className={th}>Spread %</th><th className={th}>Fixed (minor)</th><th className={th}>Min/Max</th></tr></thead>
            <tbody>
              {data?.margins.map((m, i) => (
                <tr key={i} className="border-t border-border/50">
                  <td className={td + ' font-semibold'}>{m.base && m.quote ? `${m.base}→${m.quote}` : 'GLOBAL'}</td>
                  <td className={td}>{m.spreadPercent}</td>
                  <td className={td}>{m.fixedFeeMinor}</td>
                  <td className={td + ' text-muted-foreground'}>{m.minQuoteMinor ?? '—'} / {m.maxQuoteMinor ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className={card}>
          <h2 className={h2}>Catalog ({data?.currencies.length ?? 0})</h2>
          <table className="w-full border-collapse">
            <thead><tr><th className={th}>Code</th><th className={th}>Name</th><th className={th}>Dec</th><th className={th}>Selectable</th></tr></thead>
            <tbody>
              {data?.currencies.map((c) => (
                <tr key={c.code} className="border-t border-border/50">
                  <td className={td + ' font-semibold'}>{c.icon} {c.code}</td>
                  <td className={td + ' text-muted-foreground'}>{c.name}</td>
                  <td className={td}>{c.decimalPlaces}</td>
                  <td className={td}>{c.isSelectable ? 'yes' : 'no'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className={card}>
        <h2 className={h2}>Rate history (latest {data?.history.length ?? 0})</h2>
        <div className="max-h-96 overflow-auto rounded-xl border border-border/60">
          <table className="w-full border-collapse">
            <thead className="sticky top-0 bg-muted/60"><tr><th className={th}>When</th><th className={th}>Pair</th><th className={th}>Old → New</th><th className={th}>Source</th><th className={th}>By</th><th className={th}>Reason</th></tr></thead>
            <tbody>
              {data?.history.map((h, i) => (
                <tr key={i} className="border-t border-border/50">
                  <td className={td + ' text-muted-foreground'}>{new Date(h.createdAt).toLocaleString()}</td>
                  <td className={td + ' font-semibold'}>{h.base}→{h.quote}</td>
                  <td className={td}>{h.oldRate ?? '—'} → {h.newRate}</td>
                  <td className={td + ' text-muted-foreground'}>{h.source}</td>
                  <td className={td + ' text-muted-foreground'}>{h.changedBy}</td>
                  <td className={td + ' text-muted-foreground'}>{h.reason ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
