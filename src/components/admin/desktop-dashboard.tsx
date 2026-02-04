'use client';

import React, { useMemo, useState } from 'react';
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
import { format, subDays, startOfMonth, endOfMonth } from 'date-fns';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, collectionGroup, query, where } from 'firebase/firestore';
import { cn } from '@/lib/utils';
import LoadingSpinner from '@/components/loading-spinner';

type Ride = {
  id: string;
  fare: number;
  status: string;
  createdAt: any;
};

type Order = {
  id: string;
  totalAmount: number;
  status: string;
  orderDate: any;
};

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
  const [analyticsTimespan, setAnalyticsTimespan] = useState<'daily' | 'weekly'>('daily');
  const firestore = useFirestore();

  const usersQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'users')) : null, [firestore]);
  const completedRidesQuery = useMemoFirebase(() => firestore ? query(collectionGroup(firestore, 'rides'), where('status', '==', 'completed')) : null, [firestore]);
  const deliveredOrdersQuery = useMemoFirebase(() => firestore ? query(collectionGroup(firestore, 'food_orders'), where('status', '==', 'delivered')) : null, [firestore]);
  const vendorsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'vendors')) : null, [firestore]);
  
  const { data: users, isLoading: usersLoading } = useCollection(usersQuery);
  const { data: completedRides, isLoading: ridesLoading } = useCollection<Ride>(completedRidesQuery);
  const { data: deliveredOrders, isLoading: ordersLoading } = useCollection<Order>(deliveredOrdersQuery);
  const { data: vendors, isLoading: vendorsLoading } = useCollection(vendorsQuery);

  const { totalRevenue, totalUsers, totalMissions, totalVendors } = useMemo(() => {
      const rideRevenue = completedRides?.reduce((sum, ride) => sum + (ride.fare || 0), 0) || 0;
      const orderRevenue = deliveredOrders?.reduce((sum, order) => sum + (order.totalAmount || 0), 0) || 0;
      return { 
        totalRevenue: rideRevenue + orderRevenue, 
        totalUsers: users?.filter(u => u.id !== '_init').length || 0, 
        totalMissions: (completedRides?.length || 0) + (deliveredOrders?.length || 0),
        totalVendors: vendors?.filter(v => v.id !== '_init').length || 0,
      };
  }, [completedRides, deliveredOrders, users, vendors]);
  
  const analyticsChartData = useMemo(() => {
     const combinedTransactions = [
        ...(completedRides || []).map(r => ({ 
            date: r.createdAt?.toDate ? r.createdAt.toDate() : (r.createdAt?.seconds ? new Date(r.createdAt.seconds * 1000) : new Date()), 
            amount: r.fare 
        })),
        ...(deliveredOrders || []).map(o => ({ 
            date: o.orderDate?.toDate ? o.orderDate.toDate() : (o.orderDate?.seconds ? new Date(o.orderDate.seconds * 1000) : new Date()), 
            amount: o.totalAmount 
        })),
     ].filter(t => t.date && !isNaN(t.date.getTime()) && t.amount > 0);

     const salesByDay: { [key: string]: number } = {};
     
     combinedTransactions.forEach(tx => {
         if (tx.date >= subDays(new Date(), 7)) {
             const dayKey = format(tx.date, 'eee');
             salesByDay[dayKey] = (salesByDay[dayKey] || 0) + tx.amount;
         }
     });

    return Array.from({ length: 7 }, (_, i) => {
        const date = subDays(new Date(), 6 - i);
        const day = format(date, 'eee');
        return { day, sales: salesByDay[day] || 0 };
    });
  }, [completedRides, deliveredOrders]);

  if (isAdminLoading || usersLoading || ridesLoading || ordersLoading || vendorsLoading) {
      return <LoadingSpinner />;
  }

  if (!isAdmin) {
      return <div className="p-8 text-center text-foreground">Unauthorized Access</div>;
  }

  return (
    <div className="w-full space-y-6 lg:space-y-8 animate-in fade-in duration-700">
      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
        <StatCard 
            title="Total Revenue" 
            value={`₣${totalRevenue.toLocaleString()}`} 
            detail="From all completed transactions" 
            trend="up" 
            icon={DollarSign} 
            color="bg-primary shadow-primary/30"
        />
        <StatCard 
            title="Active Users" 
            value={totalUsers.toString()} 
            detail="Verified registered accounts" 
            trend="up" 
            icon={Users} 
            color="bg-blue-500 shadow-blue-500/30"
        />
        <StatCard 
            title="Total Missions" 
            value={totalMissions.toString()} 
            detail="Rides & Deliveries fulfilled" 
            trend="up" 
            icon={Truck} 
            color="bg-orange-500 shadow-orange-500/30"
        />
        <StatCard 
            title="Partner Vendors" 
            value={totalVendors.toString()} 
            detail="Verified business partners" 
            trend="up" 
            icon={Package} 
            color="bg-emerald-500 shadow-emerald-500/30"
        />
      </div>

      {/* Analytics & Activity Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Analytics Section */}
        <Card className="lg:col-span-8 border-none shadow-sm flex flex-col bg-card overflow-hidden">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-8">
                <div>
                    <CardTitle className="text-xl font-black">Transaction Analytics</CardTitle>
                    <CardDescription className="text-xs font-medium uppercase tracking-wider mt-1">Platform volume over time</CardDescription>
                </div>
                <div className="flex items-center gap-2 rounded-xl bg-secondary p-1 shrink-0">
                    <Button 
                        size="sm" 
                        onClick={() => setAnalyticsTimespan('daily')} 
                        variant={analyticsTimespan === 'daily' ? 'default' : 'ghost'}
                        className={cn("rounded-lg h-8 px-4 text-[10px] font-bold uppercase tracking-widest", analyticsTimespan === 'daily' ? "shadow-md" : "text-muted-foreground")}
                    >
                        Weekly
                    </Button>
                     <Button 
                        size="sm" 
                        onClick={() => setAnalyticsTimespan('weekly')} 
                        variant={analyticsTimespan === 'weekly' ? 'default' : 'ghost'}
                        className={cn("rounded-lg h-8 px-4 text-[10px] font-bold uppercase tracking-widest", analyticsTimespan === 'weekly' ? "shadow-md" : "text-muted-foreground")}
                    >
                        Monthly
                    </Button>
                </div>
            </CardHeader>
            <CardContent className="flex-1 w-full p-2 min-h-[300px] lg:min-h-[350px]">
                <ChartContainer config={chartConfig} className="w-full h-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart
                            data={analyticsChartData}
                            margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                        >
                            <defs>
                                <linearGradient id="fillSales" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.2}/>
                                    <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
                                </linearGradient>
                            </defs>
                            <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-muted/30" />
                            <XAxis
                                dataKey="day"
                                tickLine={false}
                                axisLine={false}
                                tickMargin={12}
                                tickFormatter={(value) => value.toUpperCase()}
                                className="text-[10px] font-bold text-muted-foreground"
                            />
                            <ChartTooltip
                                cursor={{ stroke: 'hsl(var(--primary))', strokeWidth: 1, strokeDasharray: '4 4' }}
                                content={
                                    <ChartTooltipContent 
                                        indicator="line"
                                        formatter={(value) => `₣${(Number(value) / 1000).toFixed(1)}k`}
                                        className="bg-background/95 backdrop-blur-md border-primary/20 shadow-xl"
                                    />
                                }
                            />
                            <Area
                                dataKey="sales"
                                type="monotone"
                                fill="url(#fillSales)"
                                stroke="hsl(var(--primary))"
                                strokeWidth={3}
                                dot={{
                                    r: 4,
                                    strokeWidth: 2,
                                    stroke: 'hsl(var(--background))',
                                    fill: 'hsl(var(--primary))'
                                }}
                                activeDot={{
                                    r: 6,
                                    strokeWidth: 3,
                                    stroke: 'hsl(var(--background))',
                                    fill: 'hsl(var(--primary))',
                                    className: "shadow-lg shadow-primary/50"
                                }}
                            />
                        </AreaChart>
                    </ResponsiveContainer>
                </ChartContainer>
            </CardContent>
        </Card>
        
        {/* Activity Feed Section */}
        <div className="lg:col-span-4 flex flex-col h-full">
            <ActivityFeed />
        </div>
      </div>

      {/* Dispatch Monitoring */}
       <Card className="border-none shadow-sm overflow-hidden bg-card">
        <CardHeader className="bg-secondary/30 border-b border-border/10">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                    <CardTitle className="text-xl font-black">Live Dispatch Monitoring</CardTitle>
                    <CardDescription className="text-xs font-medium uppercase tracking-wider mt-1">Real-time status of all ongoing operations</CardDescription>
                </div>
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-green-500/10 text-green-500 text-[10px] font-black uppercase tracking-widest animate-pulse border border-green-500/20">
                    <div className="size-2 bg-green-500 rounded-full"></div>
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
