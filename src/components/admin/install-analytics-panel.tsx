'use client';

import React, { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartConfig } from '@/components/ui/chart';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, limit } from 'firebase/firestore';
import { Bar, BarChart, CartesianGrid, XAxis, ResponsiveContainer, Cell, PieChart, Pie } from 'recharts';
import { Download, Smartphone, Eye, MousePointerClick, TrendingUp, MonitorSmartphone } from 'lucide-react';
import { format, subDays, startOfDay } from 'date-fns';
import { cn } from '@/lib/utils';

type AnalyticsEvent = {
  id: string;
  timestamp?: any;
  userAgent?: string;
  page?: string;
  action?: 'button_click' | 'installed' | 'dismissed';
  referrer?: string;
};

const installChartConfig: ChartConfig = {
  installed: { label: 'Installed', color: 'hsl(var(--primary))' },
  clicks: { label: 'Clicks', color: 'hsl(var(--muted-foreground))' },
};

const viewChartConfig: ChartConfig = {
  views: { label: 'Page Views', color: 'hsl(var(--primary))' },
};

function detectDevice(ua: string = ''): 'iOS' | 'Android' | 'Desktop' {
  if (/iphone|ipad|ipod/i.test(ua)) return 'iOS';
  if (/android/i.test(ua)) return 'Android';
  return 'Desktop';
}

function eventDate(e: AnalyticsEvent): Date | null {
  const t = e.timestamp;
  if (!t) return null;
  if (t.toDate) return t.toDate();
  if (t.seconds) return new Date(t.seconds * 1000);
  return null;
}

const MiniStatCard = ({ title, value, detail, icon: Icon, color }: { title: string; value: string | number; detail: string; icon: React.ElementType; color: string }) => (
  <Card className="border-none shadow-sm hover:shadow-md transition-all duration-300 group bg-card h-full">
    <CardContent className="p-5 flex flex-col h-full justify-between">
      <div className="flex justify-between items-start mb-4">
        <div className={cn("size-11 rounded-xl flex items-center justify-center text-white shadow-lg transition-transform group-hover:scale-110", color)}>
          <Icon className="size-5" />
        </div>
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

export default function InstallAnalyticsPanel() {
  const firestore = useFirestore();

  const pwaEventsQuery = useMemoFirebase(
    () => firestore ? query(collection(firestore, 'analytics', 'pwa', 'events'), orderBy('timestamp', 'desc'), limit(500)) : null,
    [firestore]
  );
  const pageViewsQuery = useMemoFirebase(
    () => firestore ? query(collection(firestore, 'analytics', 'pageviews', 'events'), orderBy('timestamp', 'desc'), limit(1000)) : null,
    [firestore]
  );

  const { data: pwaEvents } = useCollection<AnalyticsEvent>(pwaEventsQuery);
  const { data: pageViews } = useCollection<AnalyticsEvent>(pageViewsQuery);

  // Compute install stats
  const stats = useMemo(() => {
    const events = pwaEvents || [];
    const clicks = events.filter(e => e.action === 'button_click').length;
    const installed = events.filter(e => e.action === 'installed').length;
    const dismissed = events.filter(e => e.action === 'dismissed').length;
    const conversionRate = clicks > 0 ? Math.round((installed / clicks) * 100) : 0;

    // Device breakdown of installs
    const installsByDevice: Record<string, number> = { iOS: 0, Android: 0, Desktop: 0 };
    events.filter(e => e.action === 'installed').forEach(e => {
      const d = detectDevice(e.userAgent);
      installsByDevice[d] = (installsByDevice[d] || 0) + 1;
    });

    // Last 7 days install + click chart data
    const dayMap: Record<string, { installed: number; clicks: number }> = {};
    for (let i = 6; i >= 0; i--) {
      const d = format(subDays(new Date(), i), 'eee');
      dayMap[d] = { installed: 0, clicks: 0 };
    }
    events.forEach(e => {
      const d = eventDate(e);
      if (!d || d < subDays(new Date(), 7)) return;
      const key = format(d, 'eee');
      if (!dayMap[key]) return;
      if (e.action === 'installed') dayMap[key].installed++;
      else if (e.action === 'button_click') dayMap[key].clicks++;
    });
    const chartData = Object.entries(dayMap).map(([day, v]) => ({ day, ...v }));

    return { clicks, installed, dismissed, conversionRate, installsByDevice, chartData };
  }, [pwaEvents]);

  // Compute page view stats
  const viewStats = useMemo(() => {
    const events = pageViews || [];
    const total = events.length;

    // Unique pages
    const pageMap: Record<string, number> = {};
    events.forEach(e => {
      const p = e.page || '/';
      pageMap[p] = (pageMap[p] || 0) + 1;
    });
    const topPages = Object.entries(pageMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([page, count]) => ({ page, count }));

    // Last 7 days
    const dayMap: Record<string, number> = {};
    for (let i = 6; i >= 0; i--) {
      const d = format(subDays(new Date(), i), 'eee');
      dayMap[d] = 0;
    }
    let viewsLast7d = 0;
    events.forEach(e => {
      const d = eventDate(e);
      if (!d || d < subDays(new Date(), 7)) return;
      const key = format(d, 'eee');
      if (dayMap[key] !== undefined) {
        dayMap[key]++;
        viewsLast7d++;
      }
    });
    const chartData = Object.entries(dayMap).map(([day, views]) => ({ day, views }));

    // Today's views
    const today = startOfDay(new Date());
    const viewsToday = events.filter(e => {
      const d = eventDate(e);
      return d && d >= today;
    }).length;

    // Device breakdown
    const devices: Record<string, number> = { iOS: 0, Android: 0, Desktop: 0 };
    events.forEach(e => {
      const d = detectDevice(e.userAgent);
      devices[d] = (devices[d] || 0) + 1;
    });

    return { total, viewsLast7d, viewsToday, topPages, chartData, devices };
  }, [pageViews]);

  const deviceColors: Record<string, string> = {
    iOS: '#ef4444',
    Android: '#10b981',
    Desktop: '#3b82f6',
  };

  const deviceData = Object.entries(stats.installsByDevice)
    .filter(([, v]) => v > 0)
    .map(([name, value]) => ({ name, value, fill: deviceColors[name] }));

  return (
    <div className="space-y-6">
      {/* Section Title */}
      <div className="flex items-center gap-3">
        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
          <TrendingUp className="size-5" />
        </div>
        <div>
          <h2 className="text-xl font-black uppercase tracking-tighter">Install & Website Analytics</h2>
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">PWA installations and traffic insights</p>
        </div>
      </div>

      {/* Top Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6">
        <MiniStatCard
          title="App Installs"
          value={stats.installed}
          detail="Total successful installs"
          icon={Download}
          color="bg-primary shadow-primary/30"
        />
        <MiniStatCard
          title="Install Conversion"
          value={`${stats.conversionRate}%`}
          detail={`${stats.clicks} clicks → ${stats.installed} installs`}
          icon={MousePointerClick}
          color="bg-emerald-500 shadow-emerald-500/30"
        />
        <MiniStatCard
          title="Page Views (7d)"
          value={viewStats.viewsLast7d}
          detail={`${viewStats.viewsToday} today · ${viewStats.total} all time`}
          icon={Eye}
          color="bg-blue-500 shadow-blue-500/30"
        />
        <MiniStatCard
          title="Top Device"
          value={Object.entries(viewStats.devices).sort((a, b) => b[1] - a[1])[0]?.[0] || '—'}
          detail={`${viewStats.devices.iOS} iOS · ${viewStats.devices.Android} Android · ${viewStats.devices.Desktop} Desktop`}
          icon={MonitorSmartphone}
          color="bg-orange-500 shadow-orange-500/30"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Install Chart */}
        <Card className="lg:col-span-8 border-none shadow-sm bg-card overflow-hidden">
          <CardHeader>
            <CardTitle className="text-lg font-black flex items-center gap-2">
              <Download className="size-4 text-primary" /> PWA Install Activity
            </CardTitle>
            <CardDescription className="text-xs font-medium uppercase tracking-wider">Last 7 days — clicks vs installs</CardDescription>
          </CardHeader>
          <CardContent className="min-h-[260px]">
            <ChartContainer config={installChartConfig} className="w-full h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-muted/30" />
                  <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={12} className="text-[10px] font-bold" />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="clicks" fill="hsl(var(--muted-foreground))" radius={[6, 6, 0, 0]} opacity={0.4} />
                  <Bar dataKey="installed" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartContainer>
          </CardContent>
        </Card>

        {/* Device Breakdown */}
        <Card className="lg:col-span-4 border-none shadow-sm bg-card overflow-hidden">
          <CardHeader>
            <CardTitle className="text-lg font-black flex items-center gap-2">
              <Smartphone className="size-4 text-primary" /> Install by Device
            </CardTitle>
            <CardDescription className="text-xs font-medium uppercase tracking-wider">Platform distribution</CardDescription>
          </CardHeader>
          <CardContent className="min-h-[260px] flex flex-col items-center justify-center gap-4">
            {deviceData.length > 0 ? (
              <>
                <ResponsiveContainer width="100%" height={160}>
                  <PieChart>
                    <Pie data={deviceData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={40} outerRadius={70} paddingAngle={4}>
                      {deviceData.map((entry, i) => (
                        <Cell key={i} fill={entry.fill} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="grid grid-cols-3 gap-2 w-full">
                  {deviceData.map(d => (
                    <div key={d.name} className="text-center space-y-1">
                      <div className="size-2 rounded-full mx-auto" style={{ backgroundColor: d.fill }} />
                      <p className="text-[9px] font-black uppercase tracking-wider text-muted-foreground">{d.name}</p>
                      <p className="text-sm font-black">{d.value}</p>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="text-center space-y-2 py-8">
                <Smartphone className="size-10 mx-auto text-muted-foreground/40" />
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">No installs recorded yet</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Page View Chart */}
        <Card className="lg:col-span-8 border-none shadow-sm bg-card overflow-hidden">
          <CardHeader>
            <CardTitle className="text-lg font-black flex items-center gap-2">
              <Eye className="size-4 text-primary" /> Website Traffic
            </CardTitle>
            <CardDescription className="text-xs font-medium uppercase tracking-wider">Page views — last 7 days</CardDescription>
          </CardHeader>
          <CardContent className="min-h-[260px]">
            <ChartContainer config={viewChartConfig} className="w-full h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={viewStats.chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-muted/30" />
                  <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={12} className="text-[10px] font-bold" />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="views" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartContainer>
          </CardContent>
        </Card>

        {/* Top Pages */}
        <Card className="lg:col-span-4 border-none shadow-sm bg-card overflow-hidden">
          <CardHeader>
            <CardTitle className="text-lg font-black flex items-center gap-2">
              <TrendingUp className="size-4 text-primary" /> Top Pages
            </CardTitle>
            <CardDescription className="text-xs font-medium uppercase tracking-wider">Most visited routes</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {viewStats.topPages.length > 0 ? viewStats.topPages.map((p, i) => {
              const max = viewStats.topPages[0].count || 1;
              const pct = (p.count / max) * 100;
              return (
                <div key={p.page} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[10px] font-black text-muted-foreground w-4">{i + 1}.</span>
                      <span className="text-xs font-bold truncate" title={p.page}>{p.page}</span>
                    </div>
                    <span className="text-[10px] font-black text-primary shrink-0">{p.count}</span>
                  </div>
                  <div className="h-1.5 bg-secondary rounded-full overflow-hidden">
                    <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            }) : (
              <div className="text-center space-y-2 py-8">
                <Eye className="size-10 mx-auto text-muted-foreground/40" />
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">No page views recorded yet</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
