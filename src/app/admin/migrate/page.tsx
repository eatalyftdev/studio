'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/firebase';
import { useRequireRole } from '@/hooks/use-require-role';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import {
  ArrowRightCircle,
  CheckCircle2,
  Download,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Terminal,
  XCircle,
} from 'lucide-react';
import type {
  MigrateSsePayload,
  MigrationReport,
  MigrationSummary,
  MigrationRowError,
  MigrateStatsResponse,
} from '@/lib/migration/types';

interface PreflightPayload {
  ready: boolean;
  checks: Array<{ id: string; ok: boolean; label: string; detail?: string }>;
}

type LogRow =
  | { key: string; ts: string; kind: 'log'; level: string; message: string }
  | { key: string; ts: string; kind: 'progress'; pct: number; label: string }
  | { key: string; ts: string; kind: 'error'; message: string };

type LogRowInput = LogRow extends infer T ? T extends { key: string } ? Omit<T, 'key'> : never : never;

function ssePayloadFromJSON(raw: unknown): MigrateSsePayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const type = (raw as { type?: string }).type;
  if (
    type === 'log' ||
    type === 'progress' ||
    type === 'complete' ||
    type === 'error'
  ) {
    return raw as MigrateSsePayload;
  }
  return null;
}

export default function FirebaseSupabaseMigratePage() {
  const { isChecking } = useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const auth = useAuth();

  const [dryRun, setDryRun] = useState(false);
  const [sendResetEmails, setSendResetEmails] = useState(false);

  const [preflight, setPreflight] = useState<PreflightPayload | null>(null);
  const [prefErr, setPrefErr] = useState<string | null>(null);
  const [prefLoading, setPrefLoading] = useState(true);

  const [stats, setStats] = useState<MigrateStatsResponse | null>(null);
  const [statsErr, setStatsErr] = useState<string | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);

  const [logRows, setLogRows] = useState<LogRow[]>([]);
  const [running, setRunning] = useState(false);
  const [summary, setSummary] = useState<MigrationSummary | null>(null);
  const [report, setReport] = useState<MigrationReport | null>(null);
  const [rowErrors, setRowErrors] = useState<MigrationRowError[]>([]);

  const logAnchorRef = useRef<HTMLDivElement | null>(null);

  const getToken = useCallback(async (): Promise<string> => {
    const u = auth.currentUser;
    if (!u) throw new Error('You must be signed in as admin.');
    return u.getIdToken();
  }, [auth]);

  const fetchJson = useCallback(
    async <T,>(path: string): Promise<T> => {
      const tok = await getToken();
      const res = await fetch(path, {
        headers: { Authorization: `Bearer ${tok}` },
        cache: 'no-store',
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err =
          typeof j === 'object' && j && 'error' in j
            ? String((j as { error: unknown }).error)
            : res.statusText;
        throw new Error(err || `Request failed (${res.status})`);
      }
      return j as T;
    },
    [getToken]
  );

  const loadPreflight = useCallback(async () => {
    setPrefLoading(true);
    setPrefErr(null);
    try {
      const j = await fetchJson<PreflightPayload>('/api/migrate/preflight');
      setPreflight(j);
    } catch (e: unknown) {
      setPrefErr(e instanceof Error ? e.message : String(e));
    } finally {
      setPrefLoading(false);
    }
  }, [fetchJson]);

  const loadStats = useCallback(async () => {
    setStatsLoading(true);
    setStatsErr(null);
    try {
      const j = await fetchJson<MigrateStatsResponse>('/api/migrate/stats');
      setStats(j);
    } catch (e: unknown) {
      setStatsErr(e instanceof Error ? e.message : String(e));
    } finally {
      setStatsLoading(false);
    }
  }, [fetchJson]);

  useEffect(() => {
    void loadPreflight();
    void loadStats();
  }, [loadPreflight, loadStats]);

  useEffect(() => {
    if (!logAnchorRef.current) return;
    logAnchorRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [logRows, running]);

  const appendLog = useCallback((row: LogRowInput) => {
    const key = `${Date.now()}_${Math.random().toString(36).slice(2)}`;
    setLogRows((prev) => [...prev, { ...row, key } as LogRow]);
  }, []);

  const handleRun = async () => {
    if (running) return;
    setRunning(true);
    setSummary(null);
    setReport(null);
    setRowErrors([]);
    setLogRows([]);
    appendLog({
      ts: new Date().toISOString(),
      kind: 'log',
      level: 'info',
      message: 'Starting migration stream…',
    });

    try {
      const tok = await getToken();
      const res = await fetch('/api/migrate/run', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tok}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ dryRun, sendResetEmails }),
      });

      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        const msg =
          typeof j === 'object' && j && 'error' in j
            ? String((j as { error: unknown }).error)
            : res.statusText;
        appendLog({
          ts: new Date().toISOString(),
          kind: 'error',
          message: `HTTP ${res.status}: ${msg}`,
        });
        return;
      }

      const reader = res.body?.getReader();
      if (!reader) throw new Error('No response stream');

      const dec = new TextDecoder();
      let buf = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });

        let idx = buf.indexOf('\n\n');
        while (idx !== -1) {
          const chunk = buf.slice(0, idx);
          buf = buf.slice(idx + 2);

          const lines = chunk
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean);
          const dataLine = lines.find((l) => l.startsWith('data:'));

          const jsonStr = dataLine?.startsWith('data:')
            ? dataLine.slice('data:'.length).trim()
            : '';

          if (jsonStr) {
            try {
              const parsed: unknown = JSON.parse(jsonStr);
              const payload = ssePayloadFromJSON(parsed);
              if (!payload) {
                appendLog({
                  ts: new Date().toISOString(),
                  kind: 'log',
                  level: 'warn',
                  message: `Unexpected SSE payload: ${jsonStr.slice(0, 200)}`,
                });
              } else if (payload.type === 'log') {
                appendLog({
                  ts: payload.ts ?? new Date().toISOString(),
                  kind: 'log',
                  level: payload.level ?? 'info',
                  message: payload.message,
                });
              } else if (payload.type === 'progress') {
                appendLog({
                  ts: new Date().toISOString(),
                  kind: 'progress',
                  pct: payload.pct,
                  label: payload.label,
                });
              } else if (payload.type === 'error') {
                appendLog({
                  ts: new Date().toISOString(),
                  kind: 'error',
                  message: payload.message,
                });
              } else if (payload.type === 'complete') {
                setSummary(payload.summary);
                setReport(payload.report);
                setRowErrors(payload.migrationErrors ?? []);
              }
            } catch {
              appendLog({
                ts: new Date().toISOString(),
                kind: 'log',
                level: 'warn',
                message: `Bad JSON chunk: ${jsonStr.slice(0, 160)}`,
              });
            }
          }

          idx = buf.indexOf('\n\n');
        }
      }
    } catch (e: unknown) {
      appendLog({
        ts: new Date().toISOString(),
        kind: 'error',
        message: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setRunning(false);
    }
  };

  const downloadReport = () => {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'migration-report.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadErrors = () => {
    if (rowErrors.length === 0) return;
    const blob = new Blob([JSON.stringify(rowErrors, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'migration-errors.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const incompletePreflightHint = useMemo(() => preflight?.ready === false, [preflight]);

  if (isChecking) return <LoadingSpinner />;

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-2xl md:text-3xl font-black tracking-tighter uppercase mb-2">
          Firebase → Supabase migration
        </h1>
        <p className="text-sm text-muted-foreground max-w-3xl leading-relaxed">
          Run an orchestrated migration with live logs. Prefer a dry run first. Password reset emails
          run only after a successful validation pass when the toggle is on.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Firebase Auth</CardDescription>
            <CardTitle className="text-2xl">
              {statsLoading ? '—' : (stats?.firebaseUsers ?? '—')}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-[11px] text-muted-foreground">Users enumerated</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Firestore (approx)</CardDescription>
            <CardTitle className="text-2xl">
              {statsLoading ? '—' : (stats?.firestoreDocs ?? '—')}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-[11px] text-muted-foreground">Collection aggregates</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Storage files</CardDescription>
            <CardTitle className="text-2xl">
              {statsLoading ? '—' : (stats?.storageFiles ?? '—')}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-[11px] text-muted-foreground">Estimated objects</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Settings docs</CardDescription>
            <CardTitle className="text-2xl">
              {statsLoading ? '—' : (stats?.settingsDocs ?? '—')}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-[11px] text-muted-foreground">Settings-ish collections</CardContent>
        </Card>
      </div>

      {statsErr && (
        <p className="text-sm text-destructive flex items-center gap-2">
          <ShieldAlert className="size-4" /> Stats: {statsErr}
        </p>
      )}

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <ShieldAlert className="size-5 text-primary" /> Preflight
            </CardTitle>
            <CardDescription>
              Environment, Firebase Admin, Firestore read, Supabase probes, Postgres tables.
            </CardDescription>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => void loadStats()} disabled={statsLoading}>
              {statsLoading ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
              <span className="ml-2 hidden sm:inline">Refresh stats</span>
            </Button>
            <Button variant="outline" size="sm" onClick={() => void loadPreflight()} disabled={prefLoading}>
              {prefLoading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <RefreshCw className="size-4" />
              )}
              <span className="ml-2 hidden sm:inline">Refresh checks</span>
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {prefErr && <p className="text-sm text-destructive">Preflight failed: {prefErr}</p>}
          {preflight && (
            <div className="flex flex-wrap gap-2">
              <Badge variant={preflight.ready ? 'default' : 'destructive'}>
                {preflight.ready ? 'All checks passed' : 'Not ready'}
              </Badge>
            </div>
          )}
          {prefLoading && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Running checks…
            </div>
          )}
          {!prefLoading &&
            preflight?.checks.map((c) => (
              <div
                key={c.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-xl border bg-card px-4 py-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  {c.ok ? (
                    <CheckCircle2 className="size-5 text-emerald-500 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="size-5 text-red-500 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <p className="font-bold text-sm leading-tight">{c.label}</p>
                    {c.detail ? (
                      <p className="text-[11px] text-muted-foreground mt-1 break-words">{c.detail}</p>
                    ) : null}
                  </div>
                </div>
                <Badge variant="outline">{c.id}</Badge>
              </div>
            ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Run migration</CardTitle>
          <CardDescription>Writes to Supabase unless dry run. Details stream below.</CardDescription>
          {incompletePreflightHint && (
            <p className="text-xs text-amber-600 mt-2">
              Preflight is not fully green — fix configuration before a live run.
            </p>
          )}
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <Switch id="dryRun" checked={dryRun} onCheckedChange={setDryRun} />
              <Label htmlFor="dryRun" className="cursor-pointer font-medium leading-tight">
                Dry run
                <span className="block text-xs font-normal text-muted-foreground">No Supabase mutations</span>
              </Label>
            </div>
            <div className="flex items-center gap-3">
              <Switch
                id="resetMail"
                checked={sendResetEmails}
                onCheckedChange={setSendResetEmails}
                disabled={dryRun}
              />
              <Label
                htmlFor="resetMail"
                className={cn('cursor-pointer font-medium leading-tight', dryRun && 'opacity-40')}
              >
                Send password reset emails after success
                <span className="block text-xs font-normal text-muted-foreground">
                  Disabled during dry run
                </span>
              </Label>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <Button onClick={() => void handleRun()} disabled={running || prefLoading}>
              {running ? (
                <>
                  <Loader2 className="size-4 animate-spin mr-2" /> Running…
                </>
              ) : (
                <>
                  <ArrowRightCircle className="size-4 mr-2" />
                  {dryRun ? 'Run dry migration' : 'Run live migration'}
                </>
              )}
            </Button>
            <Button variant="outline" onClick={downloadReport} disabled={!report}>
              <Download className="size-4 mr-2" /> Download report
            </Button>
            <Button variant="outline" onClick={downloadErrors} disabled={rowErrors.length === 0}>
              <Download className="size-4 mr-2" /> Download errors ({rowErrors.length})
            </Button>
          </div>

          {(summary || report) && (
            <div className="rounded-xl border bg-muted/40 p-4 space-y-2 text-sm">
              {summary && (
                <>
                  <p className="font-bold uppercase tracking-wide text-xs text-muted-foreground">Summary</p>
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                    <SummaryStat label="OK" value={summary.migrated.toString()} />
                    <SummaryStat label="Failed" value={summary.failed.toString()} />
                    <SummaryStat label="Skipped" value={summary.skipped.toString()} />
                    <SummaryStat label="Dry run" value={summary.dryRun ? 'yes' : 'no'} />
                    <SummaryStat
                      label="Duration"
                      value={`${(summary.durationMs / 1000).toFixed(1)}s`}
                    />
                  </div>
                </>
              )}
              {report && (
                <>
                  <p className="font-bold uppercase tracking-wide text-xs text-muted-foreground pt-3">Checks</p>
                  <ul className="grid gap-1 md:grid-cols-2">
                    {report.checks.map((c) => (
                      <li key={c.id} className="flex items-center gap-2 text-xs">
                        {c.pass ? (
                          <CheckCircle2 className="size-3.5 text-emerald-500" />
                        ) : (
                          <XCircle className="size-3.5 text-red-500" />
                        )}
                        <span className="font-medium">{c.label}</span>
                        {c.detail ? (
                          <span className="text-muted-foreground truncate">— {c.detail}</span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}
        </CardContent>
        <CardFooter className="flex-col items-stretch gap-0 px-6 pb-6 pt-0">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2">
            <Terminal className="size-3.5" /> Live log
          </div>
          <ScrollArea className="h-[360px] w-full rounded-xl border bg-[#0a0a0f] text-[11px] font-mono p-3 shadow-inner">
            {logRows.length === 0 && <p className="text-white/40">No activity yet.</p>}
            <div className="space-y-1.5 pr-4">
              {logRows.map((row) =>
                row.kind === 'progress' ? (
                  <div key={row.key} className="text-emerald-300 flex gap-2">
                    <span className="text-white/30 shrink-0">[{row.ts.slice(11, 23)}]</span>
                    <span>
                      [{row.pct}%] {row.label}
                    </span>
                  </div>
                ) : row.kind === 'error' ? (
                  <div key={row.key} className="text-red-400 flex gap-2">
                    <span className="text-white/30 shrink-0">[{row.ts.slice(11, 23)}]</span>
                    <span>{row.message}</span>
                  </div>
                ) : (
                  <div
                    key={row.key}
                    className={cn(
                      'flex gap-2',
                      row.level === 'ok' || row.level === 'info'
                        ? 'text-white/80'
                        : row.level === 'warn'
                          ? 'text-amber-300'
                          : row.level === 'error'
                            ? 'text-red-400'
                            : 'text-white/70'
                    )}
                  >
                    <span className="text-white/30 shrink-0">[{row.ts.slice(11, 23)}]</span>
                    <span>
                      [{row.level}] {row.message}
                    </span>
                  </div>
                )
              )}
              <div ref={logAnchorRef} />
            </div>
          </ScrollArea>
        </CardFooter>
      </Card>
    </div>
  );
}

function SummaryStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-background px-3 py-2 border">
      <p className="text-[10px] uppercase font-bold text-muted-foreground">{label}</p>
      <p className="text-lg font-black tracking-tighter">{value}</p>
    </div>
  );
}
