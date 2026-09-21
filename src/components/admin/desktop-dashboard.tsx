'use client';

import React, { useMemo, useState } from 'react';
import {
  Area, AreaChart, CartesianGrid, XAxis, ResponsiveContainer,
  BarChart, Bar, YAxis, Tooltip, Cell, PieChart, Pie, Legend,
} from 'recharts';
import {
  Card, CardContent, CardHeader, CardTitle, CardDescription,
} from '@/components/ui/card';
import {
  ChartContainer, ChartTooltip, ChartTooltipContent, ChartConfig,
} from '@/components/ui/chart';
import { useAdmin } from '@/hooks/use-admin';
import {
  DollarSign, Package, ShoppingCart, Users, ArrowUpRight,
  ArrowDownRight, Truck, MapPin, Layers, PieChart as PieIcon, BarChart2,
  ShieldCheck, Navigation, ToggleLeft, Utensils, ChevronRight,
} from 'lucide-react';
import Link from 'next/link';
import DispatchPanel from '@/components/admin/dispatch-panel';
import ActivityFeed from './activity-feed';
import InstallAnalyticsPanel from '@/components/admin/install-analytics-panel';
import { Button } from '@/components/ui/button';
import { format, subDays } from 'date-fns';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, where } from 'firebase/firestore';
import { cn } from '@/lib/utils';
import LoadingSpinner from '@/components/loading-spinner';
import { Badge } from '@/components/ui/badge';

// ─────────────────────────── types ───────────────────────────────────────────
type Ride      = { id: string; fare: number; status: string; createdAt: any; pickupAddress?: string; city?: string };
type Order     = { id: string; totalAmount: number; status: string; orderDate: any; deliveryAddress?: string; city?: string };
type Parcel    = { id: string; totalAmount?: string | number; price?: number; status: string; createdAt: any; pickupAddress?: string; city?: string };
type HandyJob  = { id: string; totalAmount?: number; status: string; createdAt: any; city?: string; address?: string };
type NannyJob  = { id: string; totalAmount?: number; status: string; createdAt: any; city?: string; address?: string };
type GenericDoc = { id: string };

// ─────────────────────────── helpers ─────────────────────────────────────────
function extractCity(address?: string): string {
  if (!address) return 'Unknown';
  const parts = address.split(',').map(s => s.trim()).filter(Boolean);
  return parts.length >= 2 ? parts[parts.length - 2] : parts[0] || 'Unknown';
}

// ─────────────────────────── chart configs ───────────────────────────────────
const revenueChartConfig = {
  sales: { label: 'Revenue', color: 'hsl(var(--primary))' },
} satisfies ChartConfig;

const missionChartConfig = {
  count: { label: 'Missions', color: 'hsl(var(--primary))' },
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

// ─────────────────────────── admin quick links ───────────────────────────────
const ADMIN_QUICK_LINKS = [
  { icon: ShieldCheck, label: 'KYC Review',       href: '/admin/kyc',              desc: 'Approve user verifications', color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  { icon: Navigation,  label: 'Live Tracking',     href: '/admin/tracking',         desc: 'Real-time fleet map',         color: 'text-blue-500',    bg: 'bg-blue-500/10' },
  { icon: ToggleLeft,  label: 'Modules',           href: '/admin/modules',          desc: 'Toggle platform services',    color: 'text-purple-500',  bg: 'bg-purple-500/10' },
  { icon: Utensils,    label: 'Food Categories',   href: '/admin/food/categories',  desc: 'Manage menu categories',      color: 'text-orange-500',  bg: 'bg-orange-500/10' },
];

function AdminQuickLinks() {
  return (
    <Card className="rounded-2xl border border-border/60 shadow-sm bg-card">
      <CardHeader className="bg-muted/30 border-b border-border/10 pb-4">
        <CardTitle className="text-lg font-black">Quick Access</CardTitle>
        <CardDescription className="text-xs font-medium uppercase tracking-wider mt-1">Admin tools and management pages</CardDescription>
      </CardHeader>
      <CardContent className="p-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {ADMIN_QUICK_LINKS.map(item => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="group flex flex-col gap-3 p-4 rounded-2xl border border-border/60 hover:border-primary/30 hover:shadow-md transition-all bg-background"
              >
                <div className={cn('p-2.5 rounded-xl w-fit', item.bg)}>
                  <Icon size={18} className={item.color} />
                </div>
                <div>
                  <p className="font-black text-sm">{item.label}</p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">{item.desc}</p>
                </div>
                <ChevronRight size={14} className="text-muted-foreground/40 group-hover:text-muted-foreground self-end transition-colors" />
              </Link>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

// ─────────────────────────── main component ──────────────────────────────────
export default function DesktopAdminDashboard() {
  const { isAdmin, isLoading: isAdminLoading } = useAdmin();
  const [revenueSpan, setRevenueSpan] = useState<'weekly' | 'monthly'>('weekly');
  const firestore = useFirestore();

  // ── Queries ──────────────────────────────────────────────────────────────
  const usersQ       = useMemoFirebase(() => firestore ? query(collection(firestore, 'users'))                                                       : null, [firestore]);
  const driversQ     = useMemoFirebase(() => firestore ? query(collection(firestore, 'drivers'))                                                     : null, [firestore]);
  const agentsQ      = useMemoFirebase(() => firestore ? query(collection(firestore, 'agents'))                                                      : null, [firestore]);
  const vendorsQ     = useMemoFirebase(() => firestore ? query(collection(firestore, 'vendors'))                                                     : null, [firestore]);
  const handymenQ    = useMemoFirebase(() => firestore ? query(collection(firestore, 'handymen'))                                                    : null, [firestore]);
  const nanniesQ     = useMemoFirebase(() => firestore ? query(collection(firestore, 'nannies'))                                                     : null, [firestore]);
  const influencersQ = useMemoFirebase(() => firestore ? query(collection(firestore, 'influencers'))                                                 : null, [firestore]);
  const adminsQ      = useMemoFirebase(() => firestore ? query(collection(firestore, 'admins'))                                                      : null, [firestore]);

  const ridesQ       = useMemoFirebase(() => firestore ? query(collection(firestore, 'rides'),        where('status', '==', 'completed'))            : null, [firestore]);
  const ordersQ      = useMemoFirebase(() => firestore ? query(collection(firestore, 'food_orders'),  where('status', '==', 'delivered'))            : null, [firestore]);
  const parcelsQ     = useMemoFirebase(() => firestore ? query(collection(firestore, 'parcels'),      where('status', '==', 'delivered'))            : null, [firestore]);
  const handyJobsQ   = useMemoFirebase(() => firestore ? query(collection(firestore, 'handyman_jobs'),where('status', '==', 'completed'))            : null, [firestore]);
  const nannyJobsQ   = useMemoFirebase(() => firestore ? query(collection(firestore, 'nanny_jobs'),   where('status', '==', 'completed'))            : null, [firestore]);

  const { data: users }       = useCollection<GenericDoc>(usersQ);
  const { data: drivers }     = useCollection<GenericDoc>(driversQ);
  const { data: agents }      = useCollection<GenericDoc>(agentsQ);
  const { data: vendors }     = useCollection<GenericDoc>(vendorsQ);
  const { data: handymen }    = useCollection<GenericDoc>(handymenQ);
  const { data: nannies }     = useCollection<GenericDoc>(nanniesQ);
  const { data: influencers } = useCollection<GenericDoc>(influencersQ);
  const { data: admins }      = useCollection<GenericDoc>(adminsQ);

  const { data: rides,     isLoading: ridesLoading }     = useCollection<Ride>(ridesQ);
  const { data: orders,    isLoading: ordersLoading }    = useCollection<Order>(ordersQ);
  const { data: parcels,   isLoading: parcelsLoading }   = useCollection<Parcel>(parcelsQ);
  const { data: handyJobs, isLoading: handyLoading }     = useCollection<HandyJob>(handyJobsQ);
  const { data: nannyJobs, isLoading: nannyLoading }     = useCollection<NannyJob>(nannyJobsQ);

  const isLoading = isAdminLoading || ridesLoading || ordersLoading || parcelsLoading || handyLoading || nannyLoading;

  // ── Summary stats ────────────────────────────────────────────────────────
  const { totalRevenue, totalUsers, totalMissions, totalVendors } = useMemo(() => {
    const rideRevenue  = rides?.reduce((s, r) => s + (r.fare || 0), 0) || 0;
    const orderRevenue = orders?.reduce((s, o) => s + (o.totalAmount || 0), 0) || 0;
    const parcelRev    = parcels?.reduce((s, p) => s + (Number(p.totalAmount) || p.price || 0), 0) || 0;
    const handyRev     = handyJobs?.reduce((s, h) => s + (h.totalAmount || 0), 0) || 0;
    const nannyRev     = nannyJobs?.reduce((s, n) => s + (n.totalAmount || 0), 0) || 0;
    return {
      totalRevenue : rideRevenue + orderRevenue + parcelRev + handyRev + nannyRev,
      totalUsers   : users?.filter(u => u.id !== '_init').length || 0,
      totalMissions: (rides?.length || 0) + (orders?.length || 0) + (parcels?.length || 0) + (handyJobs?.length || 0) + (nannyJobs?.length || 0),
      totalVendors : vendors?.filter(v => v.id !== '_init').length || 0,
    };
  }, [rides, orders, parcels, handyJobs, nannyJobs, users, vendors]);

  // ── Revenue chart (weekly/monthly) ───────────────────────────────────────
  const revenueChartData = useMemo(() => {
    const days = revenueSpan === 'weekly' ? 7 : 30;
    const txs = [
      ...(rides   || []).map(r => ({ date: r.createdAt?.toDate?.()  || new Date(r.createdAt?.seconds  * 1000 || Date.now()), amount: r.fare || 0 })),
      ...(orders  || []).map(o => ({ date: o.orderDate?.toDate?.()  || new Date(o.orderDate?.seconds  * 1000 || Date.now()), amount: o.totalAmount || 0 })),
      ...(parcels || []).map(p => ({ date: p.createdAt?.toDate?.()  || new Date(p.createdAt?.seconds  * 1000 || Date.now()), amount: Number(p.totalAmount) || p.price || 0 })),
      ...(handyJobs || []).map(h => ({ date: h.createdAt?.toDate?.() || new Date(h.createdAt?.seconds * 1000 || Date.now()), amount: h.totalAmount || 0 })),
      ...(nannyJobs || []).map(n => ({ date: n.createdAt?.toDate?.() || new Date(n.createdAt?.seconds * 1000 || Date.now()), amount: n.totalAmount || 0 })),
    ].filter(t => t.date && !isNaN(t.date.getTime()) && t.amount > 0);

    const grouped: Record<string, number> = {};
    const cutoff = subDays(new Date(), days - 1);
    txs.forEach(tx => {
      if (tx.date >= cutoff) {
        const key = days <= 7 ? format(tx.date, 'EEE') : format(tx.date, 'MMM d');
        grouped[key] = (grouped[key] || 0) + tx.amount;
      }
    });

    return Array.from({ length: days }, (_, i) => {
      const d = subDays(new Date(), days - 1 - i);
      const key = days <= 7 ? format(d, 'EEE') : format(d, 'MMM d');
      return { day: key, sales: grouped[key] || 0 };
    });
  }, [rides, orders, parcels, handyJobs, nannyJobs, revenueSpan]);

  // ── Mission breakdown by type ─────────────────────────────────────────────
  const missionBreakdown = useMemo(() => [
    { name: 'Rides',     count: rides?.length     || 0, color: '#6366f1' },
    { name: 'Food',      count: orders?.length    || 0, color: '#f59e0b' },
    { name: 'Parcels',   count: parcels?.length   || 0, color: '#3b82f6' },
    { name: 'Handyman',  count: handyJobs?.length || 0, color: '#10b981' },
    { name: 'Nanny',     count: nannyJobs?.length || 0, color: '#ec4899' },
  ], [rides, orders, parcels, handyJobs, nannyJobs]);

  // ── Role distribution ─────────────────────────────────────────────────────
  const roleDistribution = useMemo(() => [
    { role: 'Users',       count: users?.filter(u => u.id !== '_init').length       || 0 },
    { role: 'Drivers',     count: drivers?.filter(d => d.id !== '_init').length     || 0 },
    { role: 'Agents',      count: agents?.filter(a => a.id !== '_init').length      || 0 },
    { role: 'Vendors',     count: vendors?.filter(v => v.id !== '_init').length     || 0 },
    { role: 'Handymen',    count: handymen?.filter(h => h.id !== '_init').length    || 0 },
    { role: 'Nannies',     count: nannies?.filter(n => n.id !== '_init').length     || 0 },
    { role: 'Influencers', count: influencers?.filter(i => i.id !== '_init').length || 0 },
    { role: 'Admins',      count: admins?.filter(a => a.id !== '_init').length      || 0 },
  ].filter(r => r.count > 0), [users, drivers, agents, vendors, handymen, nannies, influencers, admins]);

  // ── Location usage ────────────────────────────────────────────────────────
  const locationData = useMemo(() => {
    const cityCount: Record<string, number> = {};

    const bump = (city: string) => {
      const c = city.trim() || 'Unknown';
      cityCount[c] = (cityCount[c] || 0) + 1;
    };

    (rides   || []).forEach(r => bump(r.city || extractCity(r.pickupAddress)));
    (orders  || []).forEach(o => bump(o.city || extractCity(o.deliveryAddress)));
    (parcels || []).forEach(p => bump(p.city || extractCity(p.pickupAddress)));
    (handyJobs || []).forEach(h => bump(h.city || extractCity(h.address)));
    (nannyJobs || []).forEach(n => bump(n.city || extractCity(n.address)));

    return Object.entries(cityCount)
      .filter(([city]) => city !== 'Unknown')
      .sort(([, a], [, b]) => b - a)
      .slice(0, 12)
      .map(([city, count]) => ({ city, count }));
  }, [rides, orders, parcels, handyJobs, nannyJobs]);

  if (isLoading) return <LoadingSpinner />;
  if (!isAdmin)  return <div className="p-8 text-center text-foreground">Unauthorized Access</div>;

  return (
    <div className="w-full space-y-8 animate-in fade-in duration-700">

      {/* ── Stat Cards ─────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
        <StatCard title="Total Revenue"    value={`₣${totalRevenue.toLocaleString()}`} detail="All completed missions" trend="up"  icon={DollarSign}   color="bg-primary shadow-primary/30" />
        <StatCard title="Active Users"     value={totalUsers.toString()}               detail="Registered accounts"    trend="up"  icon={Users}         color="bg-blue-500 shadow-blue-500/30" />
        <StatCard title="Total Missions"   value={totalMissions.toString()}            detail="All service types"      trend="up"  icon={Truck}         color="bg-orange-500 shadow-orange-500/30" />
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
                <AreaChart data={revenueChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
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

      {/* ── Analytics Row 2: Mission Breakdown + Role Distribution ────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* Mission Breakdown by Type */}
        <Card className="border-none shadow-sm bg-card overflow-hidden">
          <CardHeader className="bg-secondary/30 border-b border-border/10 p-6">
            <SectionHeader icon={Layers} title="Mission Breakdown" subtitle="Completed missions by service type" />
          </CardHeader>
          <CardContent className="p-6">
            <ChartContainer config={missionChartConfig} className="w-full" style={{ height: 260 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={missionBreakdown} margin={{ top: 0, right: 0, left: -30, bottom: 0 }} barCategoryGap="30%">
                  <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-muted/30" />
                  <XAxis dataKey="name" tickLine={false} axisLine={false} className="text-[10px] font-bold text-muted-foreground" />
                  <YAxis tickLine={false} axisLine={false} className="text-[9px] text-muted-foreground" allowDecimals={false} />
                  <Tooltip
                    cursor={{ fill: 'hsl(var(--muted))', opacity: 0.3 }}
                    contentStyle={{ background: 'hsl(var(--background))', border: '1px solid hsl(var(--border))', borderRadius: 12, fontSize: 11, fontWeight: 700 }}
                    formatter={(v: any) => [`${v} missions`, '']}
                  />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                    {missionBreakdown.map((entry, i) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartContainer>

            {/* legend */}
            <div className="flex flex-wrap gap-3 mt-4">
              {missionBreakdown.map(m => (
                <div key={m.name} className="flex items-center gap-1.5">
                  <div className="size-2.5 rounded-full" style={{ background: m.color }} />
                  <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{m.name}</span>
                  <Badge variant="secondary" className="text-[8px] h-4 font-black">{m.count}</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Role Distribution */}
        <Card className="border-none shadow-sm bg-card overflow-hidden">
          <CardHeader className="bg-secondary/30 border-b border-border/10 p-6">
            <SectionHeader icon={PieIcon} title="Role Distribution" subtitle="All registered roles across the platform" />
          </CardHeader>
          <CardContent className="p-6">
            {roleDistribution.length === 0 ? (
              <div className="h-[260px] flex items-center justify-center text-muted-foreground text-xs uppercase tracking-widest font-bold opacity-40">No data yet</div>
            ) : (
              <>
                <div style={{ height: 220 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={roleDistribution}
                        dataKey="count"
                        nameKey="role"
                        cx="50%"
                        cy="50%"
                        outerRadius={90}
                        innerRadius={50}
                        paddingAngle={3}
                        label={({ role, percent }) => `${role} ${(percent * 100).toFixed(0)}%`}
                        labelLine={false}
                      >
                        {roleDistribution.map((_, i) => (
                          <Cell key={i} fill={ROLE_COLORS[i % ROLE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{ background: 'hsl(var(--background))', border: '1px solid hsl(var(--border))', borderRadius: 12, fontSize: 11, fontWeight: 700 }}
                        formatter={(v: any, name: string) => [`${v} members`, name]}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-2 mt-2">
                  {roleDistribution.map((r, i) => (
                    <div key={r.role} className="flex items-center gap-1.5">
                      <div className="size-2.5 rounded-full" style={{ background: ROLE_COLORS[i % ROLE_COLORS.length] }} />
                      <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{r.role}</span>
                      <Badge variant="secondary" className="text-[8px] h-4 font-black">{r.count}</Badge>
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ── Location Usage Chart ────────────────────────────────────────── */}
      <Card className="border-none shadow-sm bg-card overflow-hidden">
        <CardHeader className="bg-secondary/30 border-b border-border/10 p-6">
          <SectionHeader icon={MapPin} title="Location Usage" subtitle="Top cities by completed mission volume" />
        </CardHeader>
        <CardContent className="p-6">
          {locationData.length === 0 ? (
            <div className="h-[220px] flex flex-col items-center justify-center gap-3 text-muted-foreground">
              <MapPin size={32} className="opacity-20" />
              <p className="text-xs uppercase tracking-widest font-bold opacity-40">Location data will appear as missions are completed</p>
            </div>
          ) : (
            <ChartContainer config={missionChartConfig} className="w-full" style={{ height: 240 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={locationData} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }} barCategoryGap="20%">
                  <CartesianGrid horizontal={false} strokeDasharray="3 3" className="stroke-muted/30" />
                  <XAxis type="number" tickLine={false} axisLine={false} className="text-[9px] text-muted-foreground" allowDecimals={false} />
                  <YAxis type="category" dataKey="city" tickLine={false} axisLine={false} width={100} className="text-[10px] font-bold text-muted-foreground" />
                  <Tooltip
                    cursor={{ fill: 'hsl(var(--muted))', opacity: 0.3 }}
                    contentStyle={{ background: 'hsl(var(--background))', border: '1px solid hsl(var(--border))', borderRadius: 12, fontSize: 11, fontWeight: 700 }}
                    formatter={(v: any) => [`${v} missions`, 'Volume']}
                  />
                  <Bar dataKey="count" radius={[0, 6, 6, 0]} fill="hsl(var(--primary))" />
                </BarChart>
              </ResponsiveContainer>
            </ChartContainer>
          )}

          {/* Top 3 cities spotlight */}
          {locationData.length > 0 && (
            <div className="grid grid-cols-3 gap-4 mt-6 pt-6 border-t border-border/30">
              {locationData.slice(0, 3).map((loc, i) => (
                <div key={loc.city} className="text-center space-y-1">
                  <Badge variant={i === 0 ? 'default' : 'secondary'} className={cn('text-[8px] font-black uppercase tracking-widest mb-1', i === 0 && 'shadow-md shadow-primary/20')}>
                    #{i + 1}
                  </Badge>
                  <p className="font-black text-sm truncate">{loc.city}</p>
                  <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground opacity-60">{loc.count} missions</p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── Admin Quick Links ───────────────────────────────────────────── */}
      <AdminQuickLinks />

      {/* ── PWA Install + Website Analytics ────────────────────────────── */}
      <InstallAnalyticsPanel />

      {/* ── Live Dispatch ───────────────────────────────────────────────── */}
      <Card className="border-none shadow-sm overflow-hidden bg-card">
        <CardHeader className="bg-secondary/30 border-b border-border/10">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <CardTitle className="text-xl font-black">Live Dispatch Monitoring</CardTitle>
              <CardDescription className="text-xs font-medium uppercase tracking-wider mt-1">Real-time status of all ongoing operations</CardDescription>
            </div>
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-green-500/10 text-green-500 text-[10px] font-black uppercase tracking-widest animate-pulse border border-green-500/20">
              <div className="size-2 bg-green-500 rounded-full" />
              System Operational
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <DispatchPanel />
        </CardContent>
      </Card>
    </div>
  );
}
