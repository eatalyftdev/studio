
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
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, collectionGroup, query, where } from 'firebase/firestore';
import ActivityFeed from './activity-feed';
import { Button } from '@/components/ui/button';
import { format, subDays } from 'date-fns';

const chartConfig = {
  sales: {
    label: "Sales",
    color: "hsl(var(--primary))",
  },
} satisfies ChartConfig;

type Ride = {
  id: string;
  fare: number;
  status: string;
  createdAt: { toDate: () => Date };
};

type Order = {
  id: string;
  totalAmount: number;
  status: string;
  orderDate: { toDate: () => Date };
}

export default function DesktopAdminDashboard() {
  const { isAdmin, isLoading: isAdminLoading } = useAdmin();
  const firestore = useFirestore();
  const [analyticsTimespan, setAnalyticsTimespan] = useState<'daily' | 'weekly'>('daily');

  const usersQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'users'));
  }, [firestore]);
  
  const completedRidesQuery = useMemoFirebase(() => {
      if (!firestore) return null;
      return query(collectionGroup(firestore, 'rides'), where('status', '==', 'completed'));
  }, [firestore]);

  const deliveredOrdersQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collectionGroup(firestore, 'food_orders'), where('status', '==', 'delivered'));
  }, [firestore]);
  
  const allOrdersQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collectionGroup(firestore, 'food_orders'));
  }, [firestore]);

  const vendorsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'vendors'));
  }, [firestore]);


  const { data: users, isLoading: areUsersLoading } = useCollection(usersQuery);
  const { data: completedRides, isLoading: areRidesLoading } = useCollection<Ride>(completedRidesQuery);
  const { data: deliveredOrders, isLoading: areDeliveredOrdersLoading } = useCollection<Order>(deliveredOrdersQuery);
  const { data: allOrders, isLoading: areAllOrdersLoading } = useCollection(allOrdersQuery);
  const { data: vendors, isLoading: areVendorsLoading } = useCollection(vendorsQuery);

  const { totalRevenue, totalUsers, totalOrders, totalVendors } = useMemo(() => {
      const rideRevenue = completedRides?.reduce((sum, ride) => sum + (ride.fare || 0), 0) || 0;
      const orderRevenue = deliveredOrders?.reduce((sum, order) => sum + (order.totalAmount || 0), 0) || 0;
      const usersCount = users?.length || 0;
      const ordersCount = allOrders?.filter(o => o.id !== '_init').length || 0;
      const vendorsCount = vendors?.filter(v => v.id !== '_init').length || 0;
      return { totalRevenue: rideRevenue + orderRevenue, totalUsers: usersCount, totalOrders: ordersCount, totalVendors: vendorsCount };
  }, [completedRides, deliveredOrders, users, allOrders, vendors]);
  
  const analyticsChartData = useMemo(() => {
    const combinedTransactions = [
        ...(completedRides || []).map(r => ({ date: r.createdAt?.toDate(), amount: r.fare })),
        ...(deliveredOrders || []).map(o => ({ date: o.orderDate?.toDate(), amount: o.totalAmount })),
    ].filter(t => t.date);

    const salesByDay: { [key: string]: number } = {};
    const now = new Date();
    const daysToShow = analyticsTimespan === 'daily' ? 7 : 30;

    combinedTransactions.forEach(tx => {
        if (tx.date >= subDays(now, daysToShow - 1)) {
            const day = format(tx.date, 'eee'); // M, T, W...
            salesByDay[day] = (salesByDay[day] || 0) + tx.amount;
        }
    });
    
    // For daily, we want the last 7 days ending today
    if (analyticsTimespan === 'daily') {
        return Array.from({ length: 7 }, (_, i) => {
            const date = subDays(now, 6 - i);
            const day = format(date, 'eee');
            return { day, sales: salesByDay[day] || 0 };
        });
    }

    // This is a placeholder for a weekly aggregation logic
    // For now, it will show the same as daily but can be expanded
     return Array.from({ length: 7 }, (_, i) => {
        const date = subDays(now, 6 - i);
        const day = format(date, 'eee');
        return { day, sales: salesByDay[day] || 0 };
    });

  // By stringifying the data, we create a stable dependency for the memoization
  }, [JSON.stringify(completedRides), JSON.stringify(deliveredOrders), analyticsTimespan]);


  const isLoading = isAdminLoading || areUsersLoading || areRidesLoading || areAllOrdersLoading || areVendorsLoading || areDeliveredOrdersLoading;

  if (isLoading) {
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
