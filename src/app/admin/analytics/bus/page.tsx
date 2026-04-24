'use client';

/**
 * Admin → Analytics → Bus Revenue
 *
 * Aggregates the per-ticket breakdown snapshots written by the multi-level
 * commission engine to surface revenue insights:
 *   - Platform / Agency / Sub-Agent totals
 *   - Top agencies by revenue
 *   - Top routes by ticket volume + revenue
 *   - Top sub-agents by commission earned
 */

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { collection } from 'firebase/firestore';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import LoadingSpinner from '@/components/loading-spinner';
import {
  ArrowLeft, BarChart3, Bus, Building2, Users, Route, TrendingUp,
  Coins, Calendar, Zap,
} from 'lucide-react';
import { cn } from '@/lib/utils';

type Range = '7d' | '30d' | '90d' | 'all';

type Ticket = {
  id: string;
  agencyId?: string;
  agencyName?: string;
  subAgentId?: string | null;
  subAgentName?: string | null;
  from?: string;
  to?: string;
  basePrice?: number;
  fee?: number;
  totalCharge?: number;
  platformEarning?: number;
  agencyEarning?: number;
  subAgentEarning?: number;
  status?: string;
  createdAt?: any;
};

const RANGE_LABEL: Record<Range, string> = {
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  '90d': 'Last 90 days',
  'all': 'All time',
};

export default function BusAnalyticsPage() {
  const firestore = useFirestore();
  const ticketsRef = useMemoFirebase(
    () => (firestore ? collection(firestore, 'bus') : null),
    [firestore]
  );
  const { data: rawTickets, isLoading } = useCollection<Ticket>(ticketsRef);

  const [range, setRange] = useState<Range>('30d');

  const cutoffMs = useMemo(() => {
    if (range === 'all') return 0;
    const days = range === '7d' ? 7 : range === '30d' ? 30 : 90;
    return Date.now() - days * 24 * 60 * 60 * 1000;
  }, [range]);

  const tickets = useMemo(() => {
    return (rawTickets || []).filter(t => {
      if (!t || t.id === '_init') return false;
      if (cutoffMs === 0) return true;
      const ms = t.createdAt?.toDate ? t.createdAt.toDate().getTime() : 0;
      return ms >= cutoffMs;
    });
  }, [rawTickets, cutoffMs]);

  const totals = useMemo(() => {
    const acc = {
      tickets: 0,
      revenue: 0,         // total customer pay
      platform: 0,
      agency: 0,
      subAgent: 0,
      cancelled: 0,
    };
    for (const t of tickets) {
      acc.tickets += 1;
      acc.revenue += Number(t.totalCharge || 0);
      acc.platform += Number(t.platformEarning || 0);
      acc.agency += Number(t.agencyEarning || 0);
      acc.subAgent += Number(t.subAgentEarning || 0);
      if (t.status === 'cancelled') acc.cancelled += 1;
    }
    return acc;
  }, [tickets]);

  const byAgency = useMemo(() => {
    const m = new Map<string, { name: string; tickets: number; revenue: number; agency: number; platform: number; subAgent: number }>();
    for (const t of tickets) {
      const id = t.agencyId || 'unknown';
      const cur = m.get(id) || { name: t.agencyName || `Agency ···${id.slice(-6)}`, tickets: 0, revenue: 0, agency: 0, platform: 0, subAgent: 0 };
      cur.tickets += 1;
      cur.revenue += Number(t.totalCharge || 0);
      cur.agency += Number(t.agencyEarning || 0);
      cur.platform += Number(t.platformEarning || 0);
      cur.subAgent += Number(t.subAgentEarning || 0);
      if (t.agencyName && !cur.name.startsWith(t.agencyName)) cur.name = t.agencyName;
      m.set(id, cur);
    }
    return [...m.entries()].map(([id, v]) => ({ id, ...v })).sort((a, b) => b.revenue - a.revenue).slice(0, 10);
  }, [tickets]);

  const byRoute = useMemo(() => {
    const m = new Map<string, { from: string; to: string; tickets: number; revenue: number }>();
    for (const t of tickets) {
      const key = `${(t.from || '?').toLowerCase()}|${(t.to || '?').toLowerCase()}`;
      const cur = m.get(key) || { from: t.from || '?', to: t.to || '?', tickets: 0, revenue: 0 };
      cur.tickets += 1;
      cur.revenue += Number(t.totalCharge || 0);
      m.set(key, cur);
    }
    return [...m.values()].sort((a, b) => b.tickets - a.tickets).slice(0, 10);
  }, [tickets]);

  const bySubAgent = useMemo(() => {
    const m = new Map<string, { name: string; tickets: number; earnings: number }>();
    for (const t of tickets) {
      if (!t.subAgentId) continue;
      const cur = m.get(t.subAgentId) || { name: t.subAgentName || `Agent ···${t.subAgentId.slice(-6)}`, tickets: 0, earnings: 0 };
      cur.tickets += 1;
      cur.earnings += Number(t.subAgentEarning || 0);
      m.set(t.subAgentId, cur);
    }
    return [...m.entries()].map(([id, v]) => ({ id, ...v })).sort((a, b) => b.earnings - a.earnings).slice(0, 10);
  }, [tickets]);

  if (isLoading) return <div className="p-20 flex justify-center"><LoadingSpinner /></div>;

  return (
    <div className="w-full space-y-8 animate-in fade-in duration-700 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link href="/admin">
            <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50">
              <ArrowLeft size={18} />
            </Button>
          </Link>
          <div className="size-14 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-xl shadow-primary/5 border border-primary/10">
            <BarChart3 size={28} />
          </div>
          <div>
            <h2 className="text-3xl font-black uppercase tracking-tighter">Bus Revenue Analytics</h2>
            <p className="text-xs font-bold uppercase tracking-widest mt-1 opacity-60">{RANGE_LABEL[range]} · {totals.tickets.toLocaleString()} tickets</p>
          </div>
        </div>
        <div className="flex gap-2">
          {(['7d', '30d', '90d', 'all'] as Range[]).map(r => (
            <Button
              key={r} size="sm" onClick={() => setRange(r)}
              className={cn('h-11 rounded-xl text-[10px] font-black uppercase tracking-widest px-4',
                range === r ? 'bg-primary text-white shadow-lg shadow-primary/20' : 'bg-card border border-border/50 text-muted-foreground hover:border-primary/30')}
            >{r}</Button>
          ))}
        </div>
      </div>

      {/* Top KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <KpiCard icon={Bus} label="Tickets Sold" value={totals.tickets.toLocaleString()} tone="primary" />
        <KpiCard icon={Coins} label="Total Revenue" value={fmt(totals.revenue)} suffix="XAF" tone="emerald" />
        <KpiCard icon={Zap} label="Platform Earnings" value={fmt(totals.platform)} suffix="XAF" tone="primary" />
        <KpiCard icon={Building2} label="Agency Earnings" value={fmt(totals.agency)} suffix="XAF" tone="blue" />
        <KpiCard icon={Users} label="Sub-Agent Commissions" value={fmt(totals.subAgent)} suffix="XAF" tone="indigo" />
      </div>

      {/* Distribution bar */}
      <DistributionBar
        platform={totals.platform}
        agency={totals.agency}
        subAgent={totals.subAgent}
        cancelled={totals.cancelled}
      />

      {/* 3-column breakdowns */}
      <div className="grid lg:grid-cols-3 gap-6">
        {/* Agencies */}
        <RankCard title="Top Agencies" icon={Building2} accent="text-blue-600">
          {byAgency.length === 0 ? <Empty label="No agency data yet" /> : byAgency.map((a, i) => (
            <RankRow
              key={a.id} rank={i + 1}
              title={a.name}
              subtitle={`${a.tickets} tickets · agency keeps ${fmt(a.agency)} XAF`}
              value={fmt(a.revenue)} valueLabel="XAF rev"
            />
          ))}
        </RankCard>

        {/* Routes */}
        <RankCard title="Top Routes" icon={Route} accent="text-primary">
          {byRoute.length === 0 ? <Empty label="No route data yet" /> : byRoute.map((r, i) => (
            <RankRow
              key={`${r.from}-${r.to}-${i}`} rank={i + 1}
              title={`${r.from} → ${r.to}`}
              subtitle={`${r.tickets} tickets`}
              value={fmt(r.revenue)} valueLabel="XAF rev"
            />
          ))}
        </RankCard>

        {/* Sub-agents */}
        <RankCard title="Top Sub-Agents" icon={Users} accent="text-indigo-600">
          {bySubAgent.length === 0 ? <Empty label="No sub-agent sales yet" /> : bySubAgent.map((s, i) => (
            <RankRow
              key={s.id} rank={i + 1}
              title={s.name}
              subtitle={`${s.tickets} tickets sold`}
              value={fmt(s.earnings)} valueLabel="XAF earned"
            />
          ))}
        </RankCard>
      </div>

      {/* Footnote */}
      <div className="flex items-start gap-3 p-5 rounded-2xl bg-secondary/40 border border-border/40">
        <Calendar size={16} className="text-muted-foreground shrink-0 mt-0.5" />
        <p className="text-[10px] text-muted-foreground font-bold leading-relaxed">
          All figures are derived from the per-ticket breakdown snapshots written at booking time. Tickets created before the multi-level engine rollout will only contribute their fare totals (no platform/agency/sub-agent split).
        </p>
      </div>
    </div>
  );
}

function fmt(n: number) { return Math.round(n || 0).toLocaleString(); }

function KpiCard({
  icon: Icon, label, value, suffix, tone,
}: { icon: any; label: string; value: string; suffix?: string; tone: 'primary' | 'emerald' | 'blue' | 'indigo' }) {
  const toneCls = tone === 'primary' ? 'bg-primary/10 text-primary'
    : tone === 'emerald' ? 'bg-emerald-500/10 text-emerald-600'
    : tone === 'blue' ? 'bg-blue-500/10 text-blue-600'
    : 'bg-indigo-500/10 text-indigo-600';
  return (
    <Card className="border-none shadow-sm bg-card rounded-[2rem] overflow-hidden">
      <CardContent className="p-5">
        <div className={cn('size-10 rounded-2xl flex items-center justify-center mb-3', toneCls)}>
          <Icon size={18} />
        </div>
        <p className="text-2xl font-black tracking-tighter tabular-nums">
          {value}
          {suffix && <span className="text-xs text-muted-foreground ml-1.5 font-bold">{suffix}</span>}
        </p>
        <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground mt-2">{label}</p>
      </CardContent>
    </Card>
  );
}

function DistributionBar({
  platform, agency, subAgent, cancelled,
}: { platform: number; agency: number; subAgent: number; cancelled: number }) {
  const total = platform + agency + subAgent;
  const pct = (n: number) => total > 0 ? Math.round((n / total) * 100) : 0;
  return (
    <Card className="border-none shadow-sm bg-card rounded-[2rem] overflow-hidden">
      <CardHeader className="bg-secondary/30 border-b border-border/10 pb-5 px-7 pt-6">
        <CardTitle className="text-sm font-black uppercase tracking-widest flex items-center gap-3">
          <TrendingUp size={16} className="text-primary" /> Earnings Distribution
          {cancelled > 0 && <Badge className="ml-auto bg-red-500/10 text-red-600 border-none text-[9px] font-black uppercase">{cancelled} cancelled</Badge>}
        </CardTitle>
      </CardHeader>
      <CardContent className="p-7">
        {total === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-4 font-bold">No earnings recorded for this period.</p>
        ) : (
          <>
            <div className="flex h-12 rounded-2xl overflow-hidden border border-border/40">
              <div className="bg-primary flex items-center justify-center text-white text-[10px] font-black uppercase tracking-widest" style={{ width: `${pct(platform)}%` }}>
                {pct(platform) > 8 && `${pct(platform)}%`}
              </div>
              <div className="bg-blue-500 flex items-center justify-center text-white text-[10px] font-black uppercase tracking-widest" style={{ width: `${pct(agency)}%` }}>
                {pct(agency) > 8 && `${pct(agency)}%`}
              </div>
              <div className="bg-indigo-500 flex items-center justify-center text-white text-[10px] font-black uppercase tracking-widest" style={{ width: `${pct(subAgent)}%` }}>
                {pct(subAgent) > 8 && `${pct(subAgent)}%`}
              </div>
            </div>
            <div className="grid grid-cols-3 gap-4 mt-4">
              <Legend dot="bg-primary" label="Platform" value={fmt(platform)} pct={pct(platform)} />
              <Legend dot="bg-blue-500" label="Agencies" value={fmt(agency)} pct={pct(agency)} />
              <Legend dot="bg-indigo-500" label="Sub-Agents" value={fmt(subAgent)} pct={pct(subAgent)} />
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Legend({ dot, label, value, pct }: { dot: string; label: string; value: string; pct: number }) {
  return (
    <div className="flex items-center gap-3">
      <span className={cn('size-3 rounded-full shrink-0', dot)} />
      <div className="min-w-0">
        <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">{label}</p>
        <p className="text-sm font-black tabular-nums">{value} <span className="text-xs text-muted-foreground font-bold">XAF · {pct}%</span></p>
      </div>
    </div>
  );
}

function RankCard({ title, icon: Icon, accent, children }: { title: string; icon: any; accent: string; children: React.ReactNode }) {
  return (
    <Card className="border-none shadow-sm bg-card rounded-[2rem] overflow-hidden">
      <CardHeader className="bg-secondary/30 border-b border-border/10 pb-5 px-7 pt-6">
        <CardTitle className="text-sm font-black uppercase tracking-widest flex items-center gap-3">
          <Icon size={16} className={accent} /> {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="p-3">
        <div className="divide-y divide-border/30">{children}</div>
      </CardContent>
    </Card>
  );
}

function RankRow({ rank, title, subtitle, value, valueLabel }: { rank: number; title: string; subtitle: string; value: string; valueLabel: string }) {
  return (
    <div className="flex items-center gap-3 py-3 px-3">
      <div className="size-7 rounded-xl bg-secondary flex items-center justify-center text-[10px] font-black tabular-nums text-muted-foreground">{rank}</div>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-black truncate">{title}</p>
        <p className="text-[9px] text-muted-foreground font-bold uppercase tracking-wide">{subtitle}</p>
      </div>
      <div className="text-right shrink-0">
        <p className="text-sm font-black tabular-nums">{value}</p>
        <p className="text-[8px] text-muted-foreground font-bold uppercase tracking-widest">{valueLabel}</p>
      </div>
    </div>
  );
}

function Empty({ label }: { label: string }) {
  return <p className="text-[10px] text-muted-foreground font-bold text-center py-8">{label}</p>;
}
