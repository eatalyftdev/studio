'use client';

import React, { useMemo, useState } from 'react';
import { Area, AreaChart, CartesianGrid, XAxis } from 'recharts';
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
} from 'lucide-react';
import DispatchPanel from '@/components/admin/dispatch-panel';
import ActivityFeed from './activity-feed';
import { Button } from '@/components/ui/button';
import { format, subDays } from 'date-fns';

const chartConfig = {
  sales: {
    label: "Sales",
    color: "hsl(var(--primary))",
  },
} satisfies ChartConfig;

// Data fetching is disabled. Using static data for UI development.
export default function DesktopAdminDashboard() {
  const { isAdmin, isLoading: isAdminLoading } = useAdmin();
  const [analyticsTimespan, setAnalyticsTimespan] = useState<'daily' | 'weekly'>('daily');

  const { totalRevenue, totalUsers, totalOrders, totalVendors } = useMemo(() => {
      // Using static values
      return { totalRevenue: 0, totalUsers: 0, totalOrders: 0, totalVendors: 0 };
  }, []);
  
  const analyticsChartData = useMemo(() => {
    // Return empty array for chart
    return Array.from({ length: 7 }, (_, i) => {
        const date = subDays(new Date(), 6 - i);
        const day = format(date, 'eee');
        return { day, sales: 0 };
    });
  }, [analyticsTimespan]);


  if (isAdminLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <p>Loading Dashboard...</p>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="flex h-full items-center justify-center">
        <p>You are not authorized to view this page.</p>
      </div>
    );
  }

  return (
    <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
      <h2 className="text-3xl font-bold tracking-tight">Dashboard</h2>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">₣{totalRevenue.toLocaleString(undefined, { maximumFractionDigits: 0 })}</div>
            <p className="text-xs text-muted-foreground">
              From all completed transactions
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Users</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">+{totalUsers}</div>
            <p className="text-xs text-muted-foreground">
              Registered users on the platform
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Orders</CardTitle>
            <ShoppingCart className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">+{totalOrders}</div>
            <p className="text-xs text-muted-foreground">
              Across all vendors
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Vendors</CardTitle>
            <Package className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">+{totalVendors}</div>
            <p className="text-xs text-muted-foreground">
              Verified and pending partners
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-7">
        <Card className="col-span-1 lg:col-span-4">
            <CardHeader className="flex flex-row items-center justify-between">
                <div>
                    <CardTitle>Analytics</CardTitle>
                    <CardDescription>Transaction Volume</CardDescription>
                </div>
                <div className="flex items-center gap-2 rounded-lg bg-secondary p-1">
                    <Button 
                        size="sm" 
                        onClick={() => setAnalyticsTimespan('daily')} 
                        className={`rounded-md h-8 px-3 text-xs ${analyticsTimespan === 'daily' ? 'bg-primary' : 'bg-transparent text-muted-foreground hover:bg-muted/50 hover:text-white'}`}>
                        Daily
                    </Button>
                     <Button 
                        size="sm" 
                        onClick={() => setAnalyticsTimespan('weekly')} 
                        className={`rounded-md h-8 px-3 text-xs ${analyticsTimespan === 'weekly' ? 'bg-primary' : 'bg-transparent text-muted-foreground hover:bg-muted/50 hover:text-white'}`}>
                        Weekly
                    </Button>
                </div>
            </CardHeader>
            <CardContent className="h-[350px] w-full p-2">
                <ChartContainer config={chartConfig} className="w-full h-full">
                    <AreaChart
                        data={analyticsChartData}
                        margin={{
                            top: 5,
                            right: 10,
                            left: -20,
                            bottom: 0,
                        }}
                    >
                        <defs>
                            <linearGradient id="fillSales" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.8}/>
                                <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0.1}/>
                            </linearGradient>
                        </defs>
                        <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-muted/20" />
                        <XAxis
                            dataKey="day"
                            tickLine={false}
                            axisLine={false}
                            tickMargin={8}
                            tickFormatter={(value) => value.charAt(0)}
                            className="text-xs"
                        />
                        <ChartTooltip
                            cursor={false}
                            content={
                                <ChartTooltipContent 
                                    indicator="dot"
                                    formatter={(value) => `₣${(Number(value) / 1000).toFixed(1)}k`}
                                    className="bg-background/90 backdrop-blur-md"
                                />
                            }
                        />
                        <Area
                            dataKey="sales"
                            type="monotone"
                            fill="url(#fillSales)"
                            stroke="hsl(var(--primary))"
                            strokeWidth={2}
                            dot={{
                                r: 4,
                                strokeWidth: 2,
                                stroke: 'hsl(var(--background))',
                                fill: 'hsl(var(--primary))'
                            }}
                            activeDot={{
                                r: 6,
                                 strokeWidth: 2,
                                stroke: 'hsl(var(--background))',
                                fill: 'hsl(var(--primary))'
                            }}
                        />
                    </AreaChart>
                </ChartContainer>
            </CardContent>
        </Card>
        
        <ActivityFeed />
      </div>

       <Card>
        <CardHeader>
            <CardTitle>Live Dispatch Panel</CardTitle>
            <CardDescription>Real-time monitoring of all ongoing platform activities.</CardDescription>
        </CardHeader>
        <CardContent>
            <DispatchPanel />
        </CardContent>
      </Card>
    </div>
  );
}
