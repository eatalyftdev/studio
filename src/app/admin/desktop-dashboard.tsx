'use client';

import React, { useState, useEffect } from 'react';
import { Area, AreaChart, CartesianGrid, XAxis, ResponsiveContainer } from 'recharts';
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
  ShoppingCart,
  Users,
  ArrowUpRight,
  ArrowDownRight,
  Truck,
} from 'lucide-react';
import DispatchPanel from '@/components/admin/dispatch-panel';
import ActivityFeed from './activity-feed';
import { Button } from '@/components/ui/button';
import { format, subDays } from 'date-fns';
import { cn } from '@/lib/utils';
import LoadingSpinner from '@/components/loading-spinner';
import { getAdminDashboardStats } from './admin-actions';

const chartConfig = {
  sales: {
    label: "Sales",
    color: "hsl(var(--primary))",
  },
} satisfies ChartConfig;

const StatCard = ({ title, value, detail, trend, icon: Icon, color }: { title: string, value: string, detail: string, trend: 'up' | 'down', icon: React.ElementType, color: string }) => (
    <Card className="border-none shadow-sm hover:shadow-md transition-all duration-300 group bg-card h-full">
        <CardContent className="p-5 flex flex-col h-full justify-between">
            <div className="flex justify-between items-start mb-4">
                <div className={cn("size-11 rounded-xl flex items-center justify-center text-white shadow-lg transition-transform group-hover:scale-110", color)}>
                    <Icon className="size-5" />
                </div>
                {trend === 'up' ? (
                    <span className="flex items-center text-[10px] font-black text-green-500 bg-green-500/10 px-2 py-1 rounded-md uppercase tracking-tighter">
                        <ArrowUpRight className="size-3 mr-0.5" /> 12.5%
                    </span>
                ) : (
                    <span className="flex items-center text-[10px] font-black text-destructive bg-destructive/10 px-2 py-1 rounded-md uppercase tracking-tighter">
                        <ArrowDownRight className="size-3 mr-0.5" /> 2.1%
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

export default function DesktopAdminDashboard() {
  const { isAdmin, isLoading: isAdminLoading } = useAdmin();
  const [adminStats, setAdminStats] = useState<any>(null);
  const [isStatsLoading, setIsStatsLoading] = useState(true);

  useEffect(() => {
      if (isAdmin) {
          getAdminDashboardStats().then(result => {
              if (result.success) setAdminStats(result.stats);
              setIsStatsLoading(false);
          });
      }
  }, [isAdmin]);

  const [analyticsChartData, setAnalyticsChartData] = useState<{ day: string; sales: number }[]>([]);

  useEffect(() => {
    setAnalyticsChartData(
      Array.from({ length: 7 }, (_, i) => {
        const date = subDays(new Date(), 6 - i);
        return { day: format(date, 'eee'), sales: Math.floor(Math.random() * 500000) + 100000 };
      })
    );
  }, []);

  if (isAdminLoading || isStatsLoading) return <LoadingSpinner />;

  return (
    <div className="w-full space-y-6 lg:space-y-8 animate-in fade-in duration-700">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
        <StatCard 
            title="Total Revenue" 
            value={`₣${adminStats?.totalRevenue.toLocaleString() || '0'}`} 
            detail="Privileged Admin SDK Read" 
            trend="up" 
            icon={DollarSign} 
            color="bg-primary shadow-primary/30"
        />
        <StatCard 
            title="Active Users" 
            value={adminStats?.totalUsers.toString() || '0'} 
            detail="Bypassing Security Rules" 
            trend="up" 
            icon={Users} 
            color="bg-blue-500 shadow-blue-500/30"
        />
        <StatCard 
            title="Total Missions" 
            value={adminStats?.totalMissions.toString() || '0'} 
            detail="Aggregated Analytics Node" 
            trend="up" 
            icon={Truck} 
            color="bg-orange-500 shadow-orange-500/30"
        />
        <StatCard 
            title="Partner Vendors" 
            value={adminStats?.totalVendors.toString() || '0'} 
            detail="Direct Registry Access" 
            trend="up" 
            icon={Package} 
            color="bg-emerald-500 shadow-emerald-500/30"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <Card className="lg:col-span-8 border-none shadow-sm flex flex-col bg-card overflow-hidden">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-8">
                <div>
                    <CardTitle className="text-xl font-black">Transaction Analytics</CardTitle>
                    <CardDescription className="text-xs font-medium uppercase tracking-wider mt-1">Ecosystem volume over time</CardDescription>
                </div>
            </CardHeader>
            <CardContent className="flex-1 w-full p-2 min-h-[300px] lg:min-h-[350px]">
                <ChartContainer config={chartConfig} className="w-full h-full">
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
                </ChartContainer>
            </CardContent>
        </Card>
        
        <div className="lg:col-span-4">
            <ActivityFeed />
        </div>
      </div>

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
