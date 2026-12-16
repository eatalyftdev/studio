'use client';

import React, { useState, useEffect } from 'react';
import { Area, AreaChart, CartesianGrid, XAxis, ResponsiveContainer, Bar, BarChart, PieChart, Pie, Cell, Tooltip, Legend } from 'recharts';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartConfig,
} from '@/components/ui/chart';
import { useAdmin } from '@/hooks/use-admin';
import {
  DollarSign,
  Package,
  Users,
  ArrowUpRight,
  ArrowDownRight,
  Truck,
  Smartphone,
  MousePointerClick,
  Globe,
  TrendingUp,
  Car,
  Utensils,
  Bus,
  Hotel,
  Wrench,
  Baby,
  MapPin,
} from 'lucide-react';
import DispatchPanel from '@/components/admin/dispatch-panel';
import ActivityFeed from '@/components/admin/activity-feed';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import LoadingSpinner from '@/components/loading-spinner';
import { getAdminDashboardStats, getServiceUsageStatsAction, getLocationUsageStatsAction } from './admin-actions';

import { AdminStats, ServiceStats, LocationStat } from '@/types/dashboard';

const chartConfig = {
  sales: {
    label: "Sales",
    color: "hsl(var(--primary))",
  },
  installs: {
    label: "PWA Installs",
    color: "hsl(var(--primary))",
  },
  clicks: {
    label: "Install Clicks",
    color: "hsl(140, 60%, 50%)",
  },
} satisfies ChartConfig;

const SERVICE_COLORS = [
  'hsl(var(--primary))',
  '#3b82f6',
  '#f97316',
  '#10b981',
  '#8b5cf6',
  '#f59e0b',
  '#ec4899',
];

const SERVICE_ICONS: Record<string, React.ElementType> = {
  rides: Car,
  food: Utensils,
  parcels: Package,
  hotels: Hotel,
  bus: Bus,
  handyman: Wrench,
  nanny: Baby,
};

const SERVICE_LABELS: Record<string, string> = {
  rides: 'Ride Missions',
  food: 'Food Orders',
  parcels: 'Parcels',
  hotels: 'Hotel Stays',
  bus: 'Bus Tickets',
  handyman: 'FixHub Jobs',
  nanny: 'LyftCare Jobs',
};

const StatCard = ({ title, value, detail, trend, icon: Icon, color }: { title: string, value: string, detail: string, trend: 'up' | 'down', icon: React.ElementType, color: string }) => (
    <Card className="border-none shadow-sm hover:shadow-md transition-all duration-300 group bg-card h-full">
        <CardContent className="p-5 flex flex-col h-full justify-between">
            <div className="flex justify-between items-start mb-4">
                <div className={cn("size-11 rounded-xl flex items-center justify-center text-white shadow-lg transition-transform group-hover:scale-110", color)}>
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
            <p className="text-[9px] text-muted-foreground mt-4 flex items-center gap-1 uppercase tracking-tighter opacity-60">
                {detail}
            </p>
        </CardContent>
    </Card>
);

interface CustomPieLabelProps {
    cx: number;
    cy: number;
    midAngle: number;
    innerRadius: number;
    outerRadius: number;
    percent: number;
}

const CustomPieLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, percent }: CustomPieLabelProps) => {
    if (percent < 0.05) return null;
    const RADIAN = Math.PI / 180;
    const radius = innerRadius + (outerRadius - innerRadius) * 0.5;
    const x = cx + radius * Math.cos(-midAngle * RADIAN);
    const y = cy + radius * Math.sin(-midAngle * RADIAN);
    return (
        <text x={x} y={y} fill="white" textAnchor="middle" dominantBaseline="central" className="text-[9px] font-black">
            {`${(percent * 100).toFixed(0)}%`}
        </text>
    );
};

export default function DesktopAdminDashboard() {
  const { isAdmin, isLoading: isAdminLoading } = useAdmin();
  const [adminStats, setAdminStats] = useState<AdminStats | null>(null);
  const [isStatsLoading, setIsStatsLoading] = useState(true);
  const [serviceStats, setServiceStats] = useState<ServiceStats | null>(null);
  const [locationStats, setLocationStats] = useState<LocationStat[]>([]);
  const [isAnalyticsLoading, setIsAnalyticsLoading] = useState(true);

  useEffect(() => {
      if (isAdmin) {
          getAdminDashboardStats().then(result => {
              if (result.success && result.stats) setAdminStats(result.stats);
              setIsStatsLoading(false);
          });
          Promise.all([
              getServiceUsageStatsAction(),
              getLocationUsageStatsAction(),
          ]).then(([svc, loc]) => {
              if (svc.success) setServiceStats(svc.stats as ServiceStats);
              if (loc.success) setLocationStats(loc.stats as LocationStat[]);
              setIsAnalyticsLoading(false);
          });
      }
  }, [isAdmin]);

  // Time-series feeds are not exposed by the current dashboard actions.
  // Keep these panels honest until a verified server-side feed is available.
  const analyticsChartData: { day: string; sales: number }[] = [];
  const installChartData: { day: string; installs: number; clicks: number }[] = [];

  if (isAdminLoading || isStatsLoading) return <LoadingSpinner />;

  const conversionRate = (adminStats?.totalPWAClicks ?? 0) > 0
    ? (((adminStats?.totalPWAInstalls ?? 0) / (adminStats?.totalPWAClicks ?? 1)) * 100).toFixed(1)
    : '0.0';

  const serviceChartData = serviceStats
    ? Object.entries(serviceStats)
        .filter(([, v]) => (v as number) > 0)
        .map(([key, value], i) => ({
            name: SERVICE_LABELS[key] || key,
            value: value as number,
            fill: SERVICE_COLORS[i % SERVICE_COLORS.length],
            key,
        }))
    : [];

  const totalServices = serviceChartData.reduce((s, d) => s + d.value, 0) || 1;

  return (
    <div className="w-full space-y-6 lg:space-y-8 animate-in fade-in duration-700">

      {/* Core KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
        <StatCard 
            title="Total Revenue" 
            value={`₣${adminStats?.totalRevenue?.toLocaleString() || '0'}`} 
            detail="Privileged Admin SDK Read" 
            trend="up" 
            icon={DollarSign} 
            color="bg-primary shadow-primary/30"
        />
        <StatCard 
            title="Active Users" 
            value={adminStats?.totalUsers?.toString() || '0'} 
            detail="Registered on platform" 
            trend="up" 
            icon={Users} 
            color="bg-blue-500 shadow-blue-500/30"
        />
        <StatCard 
            title="Total Missions" 
            value={adminStats?.totalMissions?.toString() || '0'} 
            detail="Aggregated Analytics Node" 
            trend="up" 
            icon={Truck} 
            color="bg-orange-500 shadow-orange-500/30"
        />
        <StatCard 
            title="Partner Vendors" 
            value={adminStats?.totalVendors?.toString() || '0'} 
            detail="Direct Registry Access" 
            trend="up" 
            icon={Package} 
            color="bg-emerald-500 shadow-emerald-500/30"
        />
      </div>

      {/* Analytics KPIs */}
      <div>
        <div className="flex items-center gap-2 mb-4">
          <TrendingUp className="size-4 text-primary" />
          <h2 className="text-sm font-black uppercase tracking-[0.2em] text-muted-foreground">Platform Analytics</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 md:gap-6">
          <StatCard
              title="Page Views"
              value={adminStats?.totalPageViews?.toLocaleString() || '0'}
              detail="Total website visits tracked"
              trend="up"
              icon={Globe}
              color="bg-violet-500 shadow-violet-500/30"
          />
          <StatCard
              title="PWA Install Clicks"
              value={adminStats?.totalPWAClicks?.toLocaleString() || '0'}
              detail="Install button interactions"
              trend="up"
              icon={MousePointerClick}
              color="bg-sky-500 shadow-sky-500/30"
          />
          <StatCard
              title="PWA Installs"
              value={`${adminStats?.totalPWAInstalls?.toLocaleString() || '0'} (${conversionRate}%)`}
              detail="Successful app installations"
              trend={(adminStats?.totalPWAInstalls ?? 0) > 0 ? 'up' : 'down'}
              icon={Smartphone}
              color="bg-teal-500 shadow-teal-500/30"
          />
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <Card className="lg:col-span-8 border-none shadow-sm flex flex-col bg-card overflow-hidden">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-8">
                <div>
                    <CardTitle className="text-xl font-black">Transaction Analytics</CardTitle>
                    <CardDescription className="text-xs font-medium uppercase tracking-wider mt-1">Ecosystem volume over time</CardDescription>
                </div>
            </CardHeader>
            <CardContent className="flex-1 w-full p-2 min-h-[300px] lg:min-h-[350px]">
              {analyticsChartData.length === 0 ? (
                <div role="status" className="flex min-h-[280px] items-center justify-center px-6 text-center text-sm text-muted-foreground">
                  Transaction time-series data will appear when a verified analytics feed is available.
                </div>
              ) : <ChartContainer config={chartConfig} className="w-full h-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={analyticsChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                            <defs>
                                <linearGradient id="fillSales" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.2}/>
                                    <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
                                </linearGradient>
                            </defs>
                            <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-muted/30" />
                            <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={12} className="text-[10px] font-bold text-muted-foreground uppercase" />
                            <ChartTooltip cursor={{ stroke: 'hsl(var(--primary))' }} content={<ChartTooltipContent indicator="line" />} />
                            <Area dataKey="sales" type="monotone" fill="url(#fillSales)" stroke="hsl(var(--primary))" strokeWidth={3} />
                        </AreaChart>
                    </ResponsiveContainer>
                </ChartContainer>}
            </CardContent>
        </Card>
        
        <div className="lg:col-span-4">
            <ActivityFeed />
        </div>
      </div>

      {/* Service Usage + Location Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">

        {/* Service Usage Donut */}
        <Card className="lg:col-span-5 border-none shadow-sm bg-card overflow-hidden">
            <CardHeader className="bg-secondary/30 border-b border-border/10">
                <div className="flex items-center gap-3">
                    <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                        <TrendingUp className="size-5" />
                    </div>
                    <div>
                        <CardTitle className="text-lg font-black">Service Usage</CardTitle>
                        <CardDescription className="text-xs font-medium uppercase tracking-wider mt-0.5">Mission type breakdown</CardDescription>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="p-4">
                {isAnalyticsLoading ? (
                    <div className="flex items-center justify-center h-[220px]">
                        <div className="size-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                    </div>
                ) : serviceChartData.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-[220px] text-center text-muted-foreground">
                        <TrendingUp className="size-10 opacity-20 mb-2" />
                        <p className="text-xs font-bold uppercase tracking-widest">No service data yet</p>
                    </div>
                ) : (
                    <div className="flex flex-col gap-4">
                        <div className="flex justify-center">
                            <PieChart width={200} height={200}>
                                <Pie
                                    data={serviceChartData}
                                    cx={95}
                                    cy={95}
                                    innerRadius={55}
                                    outerRadius={90}
                                    paddingAngle={2}
                                    dataKey="value"
                                    labelLine={false}
                                    label={CustomPieLabel}
                                >
                                    {serviceChartData.map((entry, index) => (
                                        <Cell key={index} fill={entry.fill} />
                                    ))}
                                </Pie>
                                <Tooltip
                                    formatter={(value: number, name: string) => [`${value} (${Math.round((value / totalServices) * 100)}%)`, name]}
                                    contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12, fontSize: 11, fontWeight: 700 }}
                                />
                            </PieChart>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            {serviceChartData.map((item, i) => {
                                const Icon = SERVICE_ICONS[item.key] || Package;
                                return (
                                    <div key={i} className="flex items-center gap-2 p-2 rounded-xl bg-secondary/30">
                                        <div className="size-6 rounded-lg flex items-center justify-center" style={{ backgroundColor: item.fill + '20' }}>
                                            <Icon className="size-3.5" style={{ color: item.fill }} />
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground truncate">{item.name}</p>
                                            <p className="text-xs font-black text-foreground">{item.value.toLocaleString()}</p>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}
            </CardContent>
        </Card>

        {/* Usage Location Chart */}
        <Card className="lg:col-span-7 border-none shadow-sm bg-card overflow-hidden">
            <CardHeader className="bg-secondary/30 border-b border-border/10">
                <div className="flex items-center gap-3">
                    <div className="size-10 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-500">
                        <MapPin className="size-5" />
                    </div>
                    <div>
                        <CardTitle className="text-lg font-black">Usage by Location</CardTitle>
                        <CardDescription className="text-xs font-medium uppercase tracking-wider mt-0.5">Top Cameroon cities — rides, food & parcels</CardDescription>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="p-4">
                {isAnalyticsLoading ? (
                    <div className="flex items-center justify-center h-[280px]">
                        <div className="size-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                    </div>
                ) : locationStats.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-[280px] text-center text-muted-foreground">
                        <MapPin className="size-10 opacity-20 mb-2" />
                        <p className="text-xs font-bold uppercase tracking-widest">No location data yet</p>
                        <p className="text-[10px] mt-1 opacity-60">Starts tracking once rides/orders are placed</p>
                    </div>
                ) : (
                    <div className="space-y-3 pt-2">
                        {locationStats.map((item, i) => (
                            <div key={i} className="flex items-center gap-3">
                                <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground w-24 shrink-0 truncate">{item.city}</span>
                                <div className="flex-1 h-7 bg-secondary/50 rounded-lg overflow-hidden relative">
                                    <div
                                        className="h-full rounded-lg transition-all duration-1000 flex items-center px-3"
                                        style={{
                                            width: `${item.pct}%`,
                                            background: `linear-gradient(90deg, hsl(var(--primary)), hsl(var(--primary)/0.7))`,
                                            minWidth: item.pct > 0 ? '2rem' : 0,
                                        }}
                                    />
                                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[9px] font-black text-muted-foreground">
                                        {item.count} ({item.pct}%)
                                    </span>
                                </div>
                            </div>
                        ))}
                        <p className="text-[9px] text-muted-foreground uppercase tracking-widest pt-2 opacity-50">
                            Extracted from address strings across all service types
                        </p>
                    </div>
                )}
            </CardContent>
        </Card>
      </div>

      {/* PWA Install Analytics Chart */}
      <Card className="border-none shadow-sm overflow-hidden bg-card">
        <CardHeader className="bg-secondary/30 border-b border-border/10">
            <div className="flex items-center gap-3">
              <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                <Smartphone className="size-5" />
              </div>
              <div>
                <CardTitle className="text-xl font-black">PWA Install Analytics</CardTitle>
                <CardDescription className="text-xs font-medium uppercase tracking-wider mt-1">Install button clicks vs successful installs (7-day trend)</CardDescription>
              </div>
            </div>
        </CardHeader>
        <CardContent className="p-4 min-h-[260px]">
            {installChartData.length === 0 ? (
              <div role="status" className="flex h-[220px] items-center justify-center px-6 text-center text-sm text-muted-foreground">
                No verified PWA trend data is available for this period.
              </div>
            ) : <ChartContainer config={chartConfig} className="w-full h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={installChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }} barGap={4}>
                        <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-muted/30" />
                        <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={8} className="text-[10px] font-bold text-muted-foreground uppercase" />
                        <ChartTooltip cursor={{ fill: 'hsl(var(--primary)/0.05)' }} content={<ChartTooltipContent />} />
                        <Bar dataKey="clicks" fill="hsl(var(--primary)/0.3)" radius={[4, 4, 0, 0]} name="Install Clicks" />
                        <Bar dataKey="installs" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} name="Installs" />
                    </BarChart>
                </ResponsiveContainer>
            </ChartContainer>}
            <div className="flex items-center gap-6 mt-2 px-2">
              <div className="flex items-center gap-2">
                <div className="size-3 rounded-sm bg-primary/30"></div>
                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Install Clicks</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="size-3 rounded-sm bg-primary"></div>
                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Successful Installs</span>
              </div>
              <div className="ml-auto flex items-center gap-1.5 px-3 py-1 bg-primary/10 rounded-lg">
                <span className="text-[10px] font-black text-primary uppercase tracking-widest">Conversion: {conversionRate}%</span>
              </div>
            </div>
        </CardContent>
      </Card>

       <Card className="border-none shadow-sm overflow-hidden bg-card">
        <CardHeader className="bg-secondary/30 border-b border-border/10">
            <CardTitle className="text-xl font-black">Live Dispatch Monitoring</CardTitle>
            <CardDescription className="text-xs font-medium uppercase tracking-wider mt-1">Admin SDK Enabled Real-time Oversight</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
            <DispatchPanel />
        </CardContent>
      </Card>
    </div>
  );
}
