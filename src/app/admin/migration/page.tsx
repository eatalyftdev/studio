'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import LoadingSpinner from '@/components/loading-spinner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  RefreshCw, Database, CheckCircle2, AlertCircle,
  Circle, Table2, BarChart3, Terminal, Copy, Check,
  Users, Wallet, ShieldCheck, Settings2, Boxes,
  ChevronRight, Clock,
} from 'lucide-react';

interface TableStatus {
  name: string;
  label: string;
  category: string;
  firebaseCollection: string | null;
  count: number;
  status: 'populated' | 'empty' | 'error';
}

interface MigrationStatus {
  tables: TableStatus[];
  summary: {
    totalRows: number;
    populated: number;
    empty: number;
    errors: number;
    total: number;
  };
  checkedAt: string;
}

const CATEGORY_META: Record<string, { label: string; icon: React.ElementType; color: string }> = {
  core:     { label: 'Core Data',       icon: Users,      color: 'text-blue-500' },
  config:   { label: 'Configuration',   icon: Settings2,  color: 'text-purple-500' },
  partners: { label: 'Partner Profiles',icon: Boxes,      color: 'text-orange-500' },
  system:   { label: 'System Records',  icon: ShieldCheck, color: 'text-emerald-500' },
};

const MIGRATION_COMMANDS = [
  { label: 'Dry run (preview, no writes)', cmd: 'npm run db:migrate:dry' },
  { label: 'Full live migration',          cmd: 'npm run db:migrate' },
  { label: 'Single phase (e.g. phase 5)',  cmd: 'node scripts/firebase-to-pg-migrator.js --phase=5' },
  { label: 'Re-initialise schema',         cmd: 'npm run db:init' },
];

function StatusDot({ status }: { status: TableStatus['status'] }) {
  if (status === 'populated') return <CheckCircle2 className="size-4 text-emerald-500 shrink-0" />;
  if (status === 'error')     return <AlertCircle  className="size-4 text-red-500 shrink-0" />;
  return <Circle className="size-4 text-muted-foreground/40 shrink-0" />;
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <button onClick={copy} className="ml-auto p-1.5 rounded-lg hover:bg-white/10 transition-colors">
      {copied ? <Check className="size-3.5 text-emerald-400" /> : <Copy className="size-3.5 text-white/50" />}
    </button>
  );
}

export default function MigrationDashboardPage() {
  const { isChecking } = useRequireRole(['admin', 'super_admin', 'superAdmin']);
  const [data, setData]           = useState<MigrationStatus | null>(null);
  const [loading, setLoading]     = useState(true);
  const [autoRefresh, setAuto]    = useState(false);
  const [lastFetched, setLast]    = useState<Date | null>(null);

  const fetch = useCallback(async () => {
    setLoading(true);
    try {
      const res  = await window.fetch('/api/admin/migration-status');
      const json = await res.json();
      setData(json);
      setLast(new Date());
    } catch { /* silent */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { fetch(); }, [fetch]);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = setInterval(fetch, 8000);
    return () => clearInterval(id);
  }, [autoRefresh, fetch]);

  if (isChecking) return <LoadingSpinner />;

  const grouped = data
    ? Object.entries(CATEGORY_META).map(([cat, meta]) => ({
        cat, meta,
        tables: data.tables.filter(t => t.category === cat),
      }))
    : [];

  const pct = data
    ? Math.round((data.summary.populated / data.summary.total) * 100)
    : 0;

  return (
    <div className="min-h-screen bg-background p-6 space-y-6">

      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <div className="size-8 rounded-lg bg-primary flex items-center justify-center">
              <Database className="size-4 text-white" />
            </div>
            <h1 className="text-2xl font-black tracking-tighter uppercase text-foreground">
              DB Migration Monitor
            </h1>
          </div>
          <p className="text-sm text-muted-foreground">
            Real-time row counts across all 13 Supabase tables
            {lastFetched && (
              <span className="ml-2 inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-muted-foreground/60">
                <Clock className="size-3" />
                {lastFetched.toLocaleTimeString()}
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setAuto(a => !a)}
            className={cn(
              'h-9 rounded-xl font-bold text-xs border-border/50 transition-all',
              autoRefresh && 'border-emerald-500/50 text-emerald-600 bg-emerald-500/5'
            )}
          >
            <span className={cn('size-2 rounded-full mr-2', autoRefresh ? 'bg-emerald-500 animate-pulse' : 'bg-muted-foreground/30')} />
            {autoRefresh ? 'Live (8s)' : 'Auto-refresh'}
          </Button>
          <Button
            size="sm"
            onClick={fetch}
            disabled={loading}
            className="h-9 rounded-xl font-bold text-xs bg-primary hover:bg-primary/90 text-white gap-2"
          >
            <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
            Refresh
          </Button>
        </div>
      </div>

      {/* ── Summary bar ── */}
      {data && (
        <div className="rounded-2xl border border-border/50 bg-card p-5 shadow-sm">
          <div className="flex flex-wrap items-center gap-6 mb-4">
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1">Total Rows</p>
              <p className="text-3xl font-black text-foreground">{data.summary.totalRows.toLocaleString()}</p>
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1">Tables Populated</p>
              <p className="text-3xl font-black text-foreground">{data.summary.populated}<span className="text-lg text-muted-foreground">/{data.summary.total}</span></p>
            </div>
            <div className="ml-auto text-right">
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1">Completeness</p>
              <p className={cn('text-3xl font-black', pct === 100 ? 'text-emerald-500' : pct > 50 ? 'text-yellow-500' : 'text-red-500')}>
                {pct}%
              </p>
            </div>
          </div>
          <div className="h-2 w-full rounded-full bg-secondary overflow-hidden">
            <div
              className={cn('h-full rounded-full transition-all duration-700',
                pct === 100 ? 'bg-emerald-500' : pct > 50 ? 'bg-yellow-500' : 'bg-primary'
              )}
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="flex gap-4 mt-3">
            <span className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-600 uppercase">
              <CheckCircle2 className="size-3" />{data.summary.populated} populated
            </span>
            <span className="flex items-center gap-1.5 text-[10px] font-bold text-muted-foreground uppercase">
              <Circle className="size-3" />{data.summary.empty} empty
            </span>
            {data.summary.errors > 0 && (
              <span className="flex items-center gap-1.5 text-[10px] font-bold text-red-500 uppercase">
                <AlertCircle className="size-3" />{data.summary.errors} errors
              </span>
            )}
          </div>
        </div>
      )}

      {/* ── Table cards by category ── */}
      {loading && !data ? (
        <div className="flex items-center justify-center h-48">
          <LoadingSpinner />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {grouped.map(({ cat, meta, tables }) => {
            const Icon = meta.icon;
            return (
              <div key={cat} className="rounded-2xl border border-border/50 bg-card shadow-sm overflow-hidden">
                <div className="flex items-center gap-2 px-5 py-3.5 border-b border-border/40 bg-secondary/30">
                  <Icon className={cn('size-4', meta.color)} />
                  <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{meta.label}</span>
                  <Badge variant="outline" className="ml-auto text-[9px] font-bold h-5 rounded-md">
                    {tables.filter(t => t.status === 'populated').length}/{tables.length}
                  </Badge>
                </div>
                <div className="divide-y divide-border/30">
                  {tables.map(t => (
                    <div key={t.name} className="flex items-center gap-3 px-5 py-3.5 hover:bg-secondary/20 transition-colors group">
                      <StatusDot status={t.status} />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-foreground truncate">{t.label}</p>
                        <p className="text-[10px] text-muted-foreground font-mono">
                          public.{t.name}
                          {t.firebaseCollection && (
                            <span className="ml-2 text-muted-foreground/50">← {t.firebaseCollection}</span>
                          )}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        {t.status === 'error' ? (
                          <span className="text-xs font-bold text-red-500">error</span>
                        ) : (
                          <span className={cn(
                            'text-lg font-black tabular-nums',
                            t.count === 0 ? 'text-muted-foreground/40' : 'text-foreground'
                          )}>
                            {t.count.toLocaleString()}
                          </span>
                        )}
                        <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground/50">rows</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Migration commands ── */}
      <div className="rounded-2xl border border-border/50 overflow-hidden shadow-sm">
        <div className="flex items-center gap-2 px-5 py-3.5 border-b border-border/40 bg-secondary/30">
          <Terminal className="size-4 text-muted-foreground" />
          <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Migration Commands</span>
          <span className="ml-2 text-[9px] text-muted-foreground/50">run in the Replit Shell tab</span>
        </div>
        <div className="bg-zinc-950 divide-y divide-white/5">
          {MIGRATION_COMMANDS.map((item, i) => (
            <div key={i} className="flex items-center gap-3 px-5 py-3.5 group">
              <ChevronRight className="size-3.5 text-primary/60 shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-[10px] font-bold text-white/40 uppercase tracking-wider mb-0.5">{item.label}</p>
                <code className="text-sm font-mono text-emerald-400">{item.cmd}</code>
              </div>
              <CopyButton text={item.cmd} />
            </div>
          ))}
        </div>
      </div>

      {/* ── Quick tips ── */}
      <div className="rounded-2xl border border-primary/20 bg-primary/5 p-5">
        <div className="flex items-start gap-3">
          <BarChart3 className="size-5 text-primary mt-0.5 shrink-0" />
          <div className="space-y-1.5">
            <p className="text-sm font-black text-foreground uppercase tracking-tight">Migration Notes</p>
            <ul className="space-y-1 text-xs text-muted-foreground list-none">
              <li className="flex gap-2"><span className="text-primary font-bold">→</span>All writes are <strong>UPSERT</strong> — safe to re-run multiple times, no duplicates.</li>
              <li className="flex gap-2"><span className="text-primary font-bold">→</span>Extension tables (drivers, agents, etc.) automatically skip records whose parent profile doesn't exist in Supabase yet.</li>
              <li className="flex gap-2"><span className="text-primary font-bold">→</span>Audit logs with missing actors are stored with <code className="bg-secondary px-1 rounded text-[10px]">actor_id = null</code> instead of failing.</li>
              <li className="flex gap-2"><span className="text-primary font-bold">→</span>Set <code className="bg-secondary px-1 rounded text-[10px]">FIREBASE_SERVICE_ACCOUNT_KEY</code> in Replit Secrets before running to connect to Firestore.</li>
              <li className="flex gap-2"><span className="text-primary font-bold">→</span>Use <strong>--phase=N</strong> to re-run a single failed phase without touching the rest.</li>
            </ul>
          </div>
        </div>
      </div>

    </div>
  );
}
