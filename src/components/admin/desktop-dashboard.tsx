'use client';

import React, { useMemo, useState } from 'react';
import {
  Area, AreaChart, CartesianGrid, XAxis, ResponsiveContainer,
} from 'recharts';
import {
  Card, CardContent, CardHeader, CardTitle, CardDescription,
} from '@/components/ui/card';
import {
  ChartContainer, ChartTooltip, ChartTooltipContent, ChartConfig,
} from '@/components/ui/chart';
import { useAdmin } from '@/hooks/use-admin';
import {
  DollarSign, Users, Truck, Package, ArrowUpRight, ArrowDownRight,
} from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { format, subDays } from 'date-fns';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query } from 'firebase/firestore';
import { cn } from '@/lib/utils';
import LoadingSpinner from '@/components/loading-spinner';
import { Badge } from '@/components/ui/badge';
import ActivityFeed from './activity-feed';
import InstallAnalyticsPanel from '@/components/admin/install-analytics-panel';

// ─────────────────────────── types ───────────────────────────────────────────
type GenericDoc = { id: string };

// ─────────────────────────── chart configs ───────────────────────────────────
const revenueChartConfig = {
  sales: { label: 'Revenue', color: 'hsl(var(--primary))' },
} satisfies ChartConfig;

const ROLE_COLORS = [
  '#6366f1', '#3b82f6', '#10b981', '#f59e0b', '#ef4444',
  '#8b5cf6', '#ec4899', '#14b8a6',
];

// ─────────────────────────── subcomponents ───────────────────────────────────
const StatCard = ({
  title, value, detail, trend, icon: Icon, color,
}: { title: string; value: string; detail: string; trend: 'up' | 'down'; icon: React.ElementType; color: string }) => (
  <Card className="rounded-2xl border border-border/60 bg-card shadow-sm transition-all duration-200 group hover:-translate-y-0.5 hover:shadow-lg h-full">
    <CardContent className="p-5 flex flex-col h-full justify-between">
      <div className="flex justify-between items-start mb-4">
        <div className={cn('size-11 rounded-2xl flex items-center justify-center text-white shadow-lg transition-transform group-hover:scale-105', color)}>
          <Icon className="size-5" />
        </div>
        {trend === 'up' ? (
          <span className="flex items-center text-[10px] font-black text-green-500 bg-green-500/10 px-2 py-1 rounded-md uppercase tracking-tighter">
            <ArrowUpRight className="size-3 mr-0.5" /> Live
          </span>
        ) : (
          <span className="flex items-center text-[10px] font-black text-destructive bg-destructive/10 px-2 py-1 rounded-md uppercase tracking-tighter">
            <ArrowDownRight className="size-3 mr-0.5" /> Low
          </span>
        )}
      </div>
      <div>
        <h3 className="text-2xl md:text-3xl font-black tracking-tight text-foreground truncate">{value}</h3>
        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-1">{title}</p>
      </div>
      <p className="text-[9px] text-muted-foreground mt-4 flex items-center gap-1 uppercase tracking-tighter opacity-60">{detail}</p>
    </CardContent>
  </Card>
);

const SectionHeader = ({ icon: Icon, title, subtitle }: { icon: React.ElementType; title: string; subtitle: string }) => (
  <div className="flex items-center gap-3 mb-6">
    <div className="size-10 rounded-2xl bg-primary/10 flex items-center justify-center text-primary border border-primary/10">
      <Icon size={20} />
    </div>
    <div>
      <h3 className="text-lg font-black uppercase tracking-tighter">{title}</h3>
      <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">{subtitle}</p>
    </div>
  </div>
);

// ─────────────────────────── main component ──────────────────────────────────
export default function DesktopAdminDashboard() {
  const { isAdmin, isLoading: isAdminLoading } = useAdmin();
  const [revenueSpan, setRevenueSpan] = useState<'weekly' | 'monthly'>('weekly');
  const [revenueData, setRevenueData] = useState<Array<{ day: string; sales: number }>>([]);
  const [totalRevenue, setTotalRevenue] = useState(0);
  const firestore = useFirestore();

  // ── Queries ──────────────────────────────────────────────────────────────
  const usersQ = useMemoFirebase(() => firestore ? query(collection(firestore, 'users')) : null, [firestore]);
  const driversQ = useMemoFirebase(() => firestore ? query(collection(firestore, 'drivers')) : null, [firestore]);
  const agentsQ = useMemoFirebase(() => firestore ? query(collection(firestore, 'agents')) : null, [firestore]);
  const vendorsQ = useMemoFirebase(() => firestore ? query(collection(firestore, 'vendors')) : null, [firestore]);
  const handymenQ = useMemoFirebase(() => firestore ? query(collection(firestore, 'handymen')) : null, [firestore]);
  const nanniesQ = useMemoFirebase(() => firestore ? query(collection(firestore, 'nannies')) : null, [firestore]);
  const influencersQ = useMemoFirebase(() => firestore ? query(collection(firestore, 'influencers')) : null, [firestore]);
  const adminsQ = useMemoFirebase(() => firestore ? query(collection(firestore, 'admins')) : null, [firestore]);

  const { data: users } = useCollection<GenericDoc>(usersQ);
  const { data: drivers } = useCollection<GenericDoc>(driversQ);
  const { data: agents } = useCollection<GenericDoc>(agentsQ);
  const { data: vendors } = useCollection<GenericDoc>(vendorsQ);
  const { data: handymen } = useCollection<GenericDoc>(handymenQ);
  const { data: nannies } = useCollection<GenericDoc>(nanniesQ);
  const { data: influencers } = useCollection<GenericDoc>(influencersQ);
  const { data: admins } = useCollection<GenericDoc>(adminsQ);

  // ── Revenue from financial-overview API ─────────────────────────────────
  React.useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch('/api/admin/analytics/financial-overview', { cache: 'no-store' });
        if (!res.ok) return;
        const j = await res.json();
        setTotalRevenue(j.wallet?.netMovementMinor ?? j.wallet?.creditsMinor ?? 0);
        const daily = j.daily ?? [];
        const days = revenueSpan === 'weekly' ? 7 : 30;
        const chart = Array.from({ length: days }, (_, i) => {
          const d = subDays(new Date(), days - 1 - i);
          const key = days <= 7 ? format(d, 'EEE') : format(d, 'MMM d');
          const found = daily.find((x: any) => x.day === key || x.day === d.toISOString().slice(0, 10));
          return { day: key, sales: found ? found.grossMinor : 0 };
        });
        setRevenueData(chart);
      } catch { /* best-effort */ }
    };
    void load();
    return () => { cancelled = true; };
  }, [revenueSpan]);

  // ── Summary stats ────────────────────────────────────────────────────────
  const { totalUsers, totalVendors } = useMemo(() => ({
    totalUsers: users?.filter(u => u.id !== '_init').length || 0,
    totalVendors: vendors?.filter(v => v.id !== '_init').length || 0,
  }), [users, vendors]);

  const totalMissions = revenueData.reduce((s, d) => s + (d.sales > 0 ? 1 : 0), 0);

  // ── Revenue chart (weekly/monthly) ───────────────────────────────────────
  const isLoading = isAdminLoading;

  if (isLoading) return <LoadingSpinner />;
  if (!isAdmin) return <div className="p-8 text-center text-foreground">Unauthorized Access</div>;

  return (
    <div className="w-full space-y-8 animate-in fade-in duration-700">

      {/* ── Stat Cards ─────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
        <StatCard title="Total Revenue"    value={`₣${totalRevenue.toLocaleString()}`} detail="Net wallet movement (XAF)" trend="up"  icon={DollarSign}   color="bg-primary shadow-primary/30" />
        <StatCard title="Active Users"     value={totalUsers.toString()}               detail="Registered accounts"    trend="up"  icon={Users}         color="bg-blue-500 shadow-blue-500/30" />
        <StatCard title="Total Missions"   value={totalMissions.toString()}            detail="Completed transactions" trend="up"  icon={Truck}         color="bg-orange-500 shadow-orange-500/30" />
        <StatCard title="Partner Vendors"  value={totalVendors.toString()}             detail="Verified businesses"    trend="up"  icon={Package}       color="bg-emerald-500 shadow-emerald-500/30" />
      </div>

      {/* ── Revenue chart + Activity ────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <Card className="lg:col-span-8 border-none shadow-sm flex flex-col bg-card overflow-hidden">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6">
            <div>
              <CardTitle className="text-xl font-black">Revenue Analytics</CardTitle>
              <CardDescription className="text-xs font-medium uppercase tracking-wider mt-1">Platform volume across all services</CardDescription>
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-secondary p-1 shrink-0">
              {(['weekly', 'monthly'] as const).map(span => (
                <Button
                  key={span}
                  size="sm"
                  onClick={() => setRevenueSpan(span)}
                  variant={revenueSpan === span ? 'default' : 'ghost'}
                  className={cn('rounded-lg h-8 px-4 text-[10px] font-bold uppercase tracking-widest', revenueSpan === span ? 'shadow-md' : 'text-muted-foreground')}
                >
                  {span === 'weekly' ? '7 Days' : '30 Days'}
                </Button>
              ))}
            </div>
          </CardHeader>
          <CardContent className="flex-1 w-full p-2 min-h-[300px] lg:min-h-[320px]">
            <ChartContainer config={revenueChartConfig} className="w-full h-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={revenueData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="fillSales" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%"  stopColor="hsl(var(--primary))" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-muted/30" />
                  <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={12} tickFormatter={v => v.toUpperCase()} className="text-[10px] font-bold text-muted-foreground" />
                  <ChartTooltip
                    cursor={{ stroke: 'hsl(var(--primary))', strokeWidth: 1, strokeDasharray: '4 4' }}
                    content={<ChartTooltipContent indicator="line" formatter={(v) => `₣${(Number(v) / 1000).toFixed(1)}k`} className="bg-background/95 backdrop-blur-md border-primary/20 shadow-xl" />}
                  />
                  <Area dataKey="sales" type="monotone" fill="url(#fillSales)" stroke="hsl(var(--primary))" strokeWidth={3} dot={{ r: 4, strokeWidth: 2, stroke: 'hsl(var(--background))', fill: 'hsl(var(--primary))' }} activeDot={{ r: 6, strokeWidth: 3, stroke: 'hsl(var(--background))', fill: 'hsl(var(--primary))' }} />
                </AreaChart>
              </ResponsiveContainer>
            </ChartContainer>
          </CardContent>
        </Card>

        <div className="lg:col-span-4 flex flex-col h-full">
          <ActivityFeed />
        </div>
      </div>

      {/* ── PWA Install + Website Analytics ────────────────────────────── */}
      <InstallAnalyticsPanel />

    </div>
  );
}
