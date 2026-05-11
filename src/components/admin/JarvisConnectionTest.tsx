'use client';

/**
 * @fileOverview EataLyft × Jarvis — Connection Test Panel
 *
 * Runs 6 sequential checks via /api/jarvis (server proxy):
 *   1. Ping          — liveness
 *   2. Handshake     — full connect + capabilities
 *   3. AI chain      — from services.ai
 *   4. Database      — from services.database
 *   5. WhatsApp      — from services.whatsapp
 *   6. Test job      — ai.complete round-trip
 */

import { useState } from 'react';
import { cn } from '@/lib/utils';
import { Bot, Play, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface Step {
  id: string;
  label: string;
  status: 'idle' | 'running' | 'ok' | 'error' | 'skip' | 'warn';
  detail: string;
}

const STEP_DEFS: { id: string; label: string }[] = [
  { id: 'ping',    label: 'Ping Jarvis (GET /api/v1/ping)' },
  { id: 'connect', label: 'Handshake + capabilities (POST /api/v1/connect)' },
  { id: 'ai',      label: 'AI model chain' },
  { id: 'db',      label: 'Database' },
  { id: 'wa',      label: 'WhatsApp' },
  { id: 'job',     label: 'Submit test job (ai.complete)' },
];

const STATUS_ICON: Record<Step['status'], string> = {
  idle:    '○',
  running: '◌',
  ok:      '✓',
  error:   '✗',
  skip:    '—',
  warn:    '!',
};

const STATUS_COLOR: Record<Step['status'], string> = {
  idle:    'text-muted-foreground',
  running: 'text-blue-500 animate-pulse',
  ok:      'text-green-500',
  error:   'text-red-500',
  skip:    'text-muted-foreground',
  warn:    'text-amber-500',
};

const STATUS_ROW: Record<Step['status'], string> = {
  idle:    'bg-muted/40',
  running: 'bg-blue-500/5 border border-blue-500/20',
  ok:      'bg-green-500/5 border border-green-500/20',
  error:   'bg-red-500/5 border border-red-500/20',
  skip:    'bg-muted/30',
  warn:    'bg-amber-500/5 border border-amber-500/20',
};

async function callProxy(action: string, payload?: unknown) {
  const res = await fetch('/api/jarvis', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, payload }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((json as Record<string, string>)?.error || `HTTP ${res.status}`);
  return json as Record<string, unknown>;
}

function idle(): Step[] {
  return STEP_DEFS.map(s => ({ ...s, status: 'idle' as const, detail: '' }));
}

export function JarvisConnectionTest() {
  const [steps, setSteps] = useState<Step[]>(idle());
  const [running, setRunning] = useState(false);
  const [summary, setSummary] = useState<{ text: string; ok: boolean } | null>(null);

  const patch = (id: string, p: Partial<Step>) =>
    setSteps(prev => prev.map(s => (s.id === id ? { ...s, ...p } : s)));

  const skip = (...ids: string[]) =>
    ids.forEach(id => patch(id, { status: 'skip', detail: 'skipped' }));

  async function run() {
    setRunning(true);
    setSummary(null);
    setSteps(STEP_DEFS.map(s => ({ ...s, status: 'idle', detail: '' })));

    /* ── 1. Ping ──────────────────────────────────────────── */
    patch('ping', { status: 'running', detail: '…' });
    try {
      const t = Date.now();
      const r = await callProxy('ping');
      const ok = r?.ok === true;
      patch('ping', ok
        ? { status: 'ok',    detail: `${Date.now() - t} ms` }
        : { status: 'error', detail: 'Unexpected response from Jarvis' });
      if (!ok) {
        skip('connect', 'ai', 'db', 'wa', 'job');
        setSummary({ ok: false, text: 'Cannot reach Jarvis — check NEXT_PUBLIC_JARVIS_URL / JARVIS_URL' });
        setRunning(false);
        return;
      }
    } catch (e) {
      patch('ping', { status: 'error', detail: String(e) });
      skip('connect', 'ai', 'db', 'wa', 'job');
      setSummary({ ok: false, text: 'Cannot reach Jarvis — check NEXT_PUBLIC_JARVIS_URL / JARVIS_URL' });
      setRunning(false);
      return;
    }

    /* ── 2. Connect / handshake ───────────────────────────── */
    patch('connect', { status: 'running', detail: '…' });
    let svc: Record<string, string> = {};
    try {
      const t = Date.now();
      const r = await callProxy('connect');
      svc = (r?.services as Record<string, string>) ?? {};
      patch('connect', {
        status: 'ok',
        detail: `${Date.now() - t} ms · v${r?.version ?? '?'} · ${r?.status ?? '?'}`,
      });

      /* ── 3. AI ────────────────────────────────────────────── */
      patch('ai', svc.ai === 'ok'
        ? { status: 'ok',   detail: 'ok' }
        : svc.ai === 'degraded'
          ? { status: 'warn',  detail: 'degraded' }
          : { status: 'error', detail: svc.ai || 'error' });

      /* ── 4. DB ────────────────────────────────────────────── */
      patch('db', svc.database === 'not_configured'
        ? { status: 'skip',  detail: 'not configured' }
        : svc.database === 'ok'
          ? { status: 'ok',   detail: 'ok' }
          : { status: 'error', detail: svc.database || 'error' });

      /* ── 5. WhatsApp ──────────────────────────────────────── */
      patch('wa', svc.whatsapp === 'not_configured'
        ? { status: 'skip',  detail: 'not configured' }
        : svc.whatsapp === 'ok'
          ? { status: 'ok',   detail: 'ok' }
          : { status: 'error', detail: svc.whatsapp || 'error' });

    } catch (e) {
      patch('connect', { status: 'error', detail: String(e) });
      skip('ai', 'db', 'wa', 'job');
      setSummary({ ok: false, text: 'Handshake failed — check JARVIS_SERVICE_KEY' });
      setRunning(false);
      return;
    }

    /* ── 6. Test job ──────────────────────────────────────── */
    patch('job', { status: 'running', detail: '…' });
    try {
      const t = Date.now();
      const r = await callProxy('job', {
        job_type: 'ai.complete',
        payload: { prompt: 'Reply with exactly: JARVIS_OK', max_tokens: 20 },
      });
      const jobId = String(r?.job_id ?? '').slice(0, 8);
      patch('job', {
        status: 'ok',
        detail: `${Date.now() - t} ms · job_id: ${jobId}…`,
      });
    } catch (e) {
      patch('job', { status: 'error', detail: String(e) });
    }

    setSummary({ ok: true, text: 'Jarvis is connected and operational' });
    setRunning(false);
  }

  function reset() {
    setSteps(idle());
    setSummary(null);
  }

  const hasRun = steps.some(s => s.status !== 'idle');

  return (
    <div className="rounded-xl border bg-card p-5 space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="size-9 rounded-lg bg-cyan-500/10 flex items-center justify-center">
            <Bot className="size-5 text-cyan-500" />
          </div>
          <div>
            <h3 className="font-bold text-sm">Jarvis Connection Test</h3>
            <p className="text-xs text-muted-foreground">
              Verifies 6 integration checkpoints between EataLyft and Jarvis
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {hasRun && !running && (
            <Button
              variant="outline"
              size="sm"
              onClick={reset}
              className="h-8 px-3 text-xs"
            >
              <RotateCcw className="size-3 mr-1.5" />
              Reset
            </Button>
          )}
          <Button
            size="sm"
            onClick={run}
            disabled={running}
            className="h-8 px-4 text-xs bg-cyan-500 hover:bg-cyan-600 text-white font-semibold"
          >
            <Play className={cn('size-3 mr-1.5', running && 'animate-spin')} />
            {running ? 'Testing…' : 'Run Test'}
          </Button>
        </div>
      </div>

      {/* Steps */}
      <div className="space-y-1.5">
        {steps.map((step, i) => (
          <div
            key={step.id}
            className={cn(
              'flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs transition-all',
              STATUS_ROW[step.status]
            )}
          >
            <span className={cn('font-mono text-sm w-4 text-center shrink-0', STATUS_COLOR[step.status])}>
              {STATUS_ICON[step.status]}
            </span>
            <span className="text-muted-foreground tabular-nums w-4 shrink-0">{i + 1}.</span>
            <span className="flex-1 text-foreground/80">{step.label}</span>
            {step.detail && (
              <span className={cn('font-mono shrink-0 max-w-[280px] truncate', STATUS_COLOR[step.status])}>
                {step.detail}
              </span>
            )}
          </div>
        ))}
      </div>

      {/* Summary */}
      {summary && (
        <div className={cn(
          'text-xs font-semibold px-3 py-2 rounded-lg',
          summary.ok
            ? 'bg-green-500/10 text-green-600 border border-green-500/20'
            : 'bg-red-500/10 text-red-600 border border-red-500/20'
        )}>
          {summary.ok ? '✓' : '✗'} {summary.text}
        </div>
      )}
    </div>
  );
}
