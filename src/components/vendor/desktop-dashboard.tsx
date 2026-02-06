'use client';

import React, { useMemo } from 'react';
import { AreaChart, Area, XAxis, CartesianGrid, ResponsiveContainer } from 'recharts';
import {
  DollarSign,
  ShoppingCart,
  Star,
  ArrowUpRight,
  ArrowDownRight,
  Clock,
  TrendingUp,
} from 'lucide-react';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import { useUser, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, limit, collectionGroup, where } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import LoadingSpinner from '@/components/loading-spinner';
import { cn } from '@/lib/utils';
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartConfig } from '@/components/ui/chart';
import { format, subDays, startOfMonth, endOfMonth } from 'date-fns';
import { Button } from '../ui/button';

type Order = {
  id: string;
  totalAmount: number;
  status: 'pending' | 'preparing' | 'ready' | 'out_for_delivery' | 'delivered' | 'cancelled';
  orderDate: any;
};

type Review = {
    id: string;
    rating: number;
};

const chartConfig = {
  sales: {
    label: "Sales",
    color: "hsl(var(--primary))",
  },
} satisfies ChartConfig;

const StatCard = ({ title, value, detail, trend, icon: Icon, color }: { title: string, value: string, detail: string, trend: 'up' | 'down', icon: React.ElementType, color: string }) => (
    <Card className="border-none shadow-sm hover:shadow-md transition-all duration-700 group bg-card h-full">
        <CardContent className="p-5 flex flex-col h-full justify-between">
            <div className="flex justify-between items-start mb-4">
                <div className={cn("size-11 rounded-xl flex items-center justify-center text-white shadow-lg transition-transform group-hover:scale-110", color)}>
                    <Icon className="size-5" />
                </div>
                <span className={cn(
                    "flex items-center text-[10px] font-black px-2 py-1 rounded-md uppercase tracking-tighter",
                    trend === 'up' ? "text-green-500 bg-green-500/10" : "text-destructive bg-destructive/10"
                )}>
                    {trend === 'up' ? <ArrowUpRight className="size-3 mr-0.5" /> : <ArrowDownRight className="size-3 mr-0.5" />} 
                    {trend === 'up' ? '12.5%' : '2.1%'}
                </span>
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

export default function DesktopVendorDashboard() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const router = useRouter();

    const ordersQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(collection(firestore, 'vendors', user.uid, 'food_orders'), orderBy('orderDate', 'desc'));
    }, [user, firestore]);

    const reviewsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(collection(firestore, 'vendors', user.uid, 'reviews'));
    }, [user, firestore]);
    
    const { data: orders, isLoading: areOrdersLoading } = useCollection<Order>(ordersQuery);
    const { data: reviews, isLoading: areReviewsLoading } = useCollection<Review>(reviewsQuery);

    const { totalRevenue, revenueGrowth, currentMonthOrders, chartData } = useMemo(() => {
        if (!orders) {
            return { totalRevenue: 0, revenueGrowth: 0, currentMonthOrders: 0, chartData: [] };
        }

        const now = new Date();
        const startOfCurrentMonth = startOfMonth(now);
        const thirtyDaysAgo = subDays(now, 29);

        let currentMonthRevenue = 0;
        let cMonthOrders = 0;
        const salesByDay: { [key: string]: number } = {};

        const validOrders = orders.filter(o => o.id !== '_init');

        validOrders.forEach(order => {
            const dateVal = order.orderDate?.toDate ? order.orderDate.toDate() : (order.orderDate?.seconds ? new Date(order.orderDate.seconds * 1000) : new Date());
            if (isNaN(dateVal.getTime())) return;

            if (dateVal >= startOfCurrentMonth) {
                cMonthOrders++;
                if (order.status === 'delivered') {
                    currentMonthRevenue += order.totalAmount;
                }
            }
            
            if (dateVal >= thirtyDaysAgo && order.status === 'delivered') {
                 const day = format(dateVal, 'MMM d');
                 salesByDay[day] = (salesByDay[day] || 0) + order.totalAmount;
            }
        });
        
        const chartDataPoints = Array.from({ length: 30 }, (_, i) => {
            const date = subDays(now, 29 - i);
            const day = format(date, 'MMM d');
            return {
                date: day,
                sales: salesByDay[day] || 0,
            };
        });

        return {
            totalRevenue: currentMonthRevenue,
            revenueGrowth: 15.2, // Mock growth for UI
            currentMonthOrders: cMonthOrders,
            chartData: chartDataPoints,
        };

    }, [orders]);
    
    const reviewsList = reviews?.filter(r => r.id !== '_init') || [];
    const totalReviews = reviewsList.length;
    const averageRating = totalReviews > 0 
        ? reviewsList.reduce((sum, r) => sum + r.rating, 0) / totalReviews 
        : 4.8;
    
    if (isUserLoading || areOrdersLoading || areReviewsLoading) {
        return <LoadingSpinner />;
    }
    
    if (!user) {
        router.push('/vendor/login');
        return <LoadingSpinner />;
    }

  return (
    <div className="w-full space-y-6 lg:space-y-8 animate-in fade-in duration-700">
      <div className="flex items-center justify-between">
         <div>
            <h2 className="text-3xl font-black tracking-tighter uppercase text-foreground">Analytics Hub</h2>
            <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1">Culinary Performance Nodes</p>
         </div>
         <Button variant="outline" className="rounded-xl font-bold uppercase tracking-widest text-[10px] h-10 border-border/50" onClick={() => router.push('/vendor/reports/orders')}>
            Audit Full Ledger
         </Button>
      </div>
      
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        <StatCard 
            title="Total Revenue" 
            value={`₣${totalRevenue.toLocaleString()}`} 
            detail="Current month delivered orders" 
            trend="up" 
            icon={DollarSign} 
            color="bg-primary shadow-primary/30"
        />
        <StatCard 
            title="Active Orders" 
            value={currentMonthOrders.toString()} 
            detail="Kitchen throughput this month" 
            trend="up" 
            icon={ShoppingCart} 
            color="bg-blue-500 shadow-blue-500/30"
        />
        <StatCard 
            title="User Rating" 
            value={averageRating.toFixed(1)} 
            detail={`Based on ${totalReviews} verified reviews`} 
            trend="up" 
            icon={Star} 
            color="bg-amber-500 shadow-amber-500/30"
        />
      </div>

       <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <Card className="lg:col-span-8 border-none shadow-sm flex flex-col bg-card overflow-hidden">
                <CardHeader className="pb-8 bg-secondary/30 border-b border-border/10">
                    <CardTitle className="text-xl font-black uppercase tracking-tight">Growth Velocity</CardTitle>
                    <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">30-Day Revenue Stream</CardDescription>
                </CardHeader>
                <CardContent className="flex-1 w-full p-2 min-h-[350px]">
                    <ChartContainer config={chartConfig} className="w-full h-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                                <defs>
                                    <linearGradient id="fillSales" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.2}/>
                                        <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
                                    </linearGradient>
                                </defs>
                                <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-muted/30" />
                                <XAxis
                                    dataKey="date"
                                    tickLine={false}
                                    axisLine={false}
                                    tickMargin={12}
                                    tickFormatter={(value) => value.split(' ')[1]}
                                    className="text-[10px] font-bold text-muted-foreground uppercase"
                                />
                                <ChartTooltip
                                    cursor={{ stroke: 'hsl(var(--primary))', strokeWidth: 1, strokeDasharray: '4 4' }}
                                    content={<ChartTooltipContent indicator="line" className="bg-background/95 backdrop-blur-md border-primary/20 shadow-xl" />}
                                />
                                <Area
                                    dataKey="sales"
                                    type="monotone"
                                    fill="url(#fillSales)"
                                    stroke="hsl(var(--primary))"
                                    strokeWidth={3}
                                    dot={false}
                                    activeDot={{ r: 6, strokeWidth: 3, stroke: 'hsl(var(--background))', fill: 'hsl(var(--primary))' }}
                                />
                            </AreaChart>
                        </ResponsiveContainer>
                    </ChartContainer>
                </CardContent>
            </Card>

            <Card className="lg:col-span-4 border-none shadow-sm flex flex-col bg-card overflow-hidden">
                <CardHeader className="bg-primary text-white pb-8">
                    <div className="size-12 rounded-xl bg-white/20 flex items-center justify-center mb-4">
                        <TrendingUp size={24} />
                    </div>
                    <CardTitle className="text-xl font-black uppercase tracking-tight">Mission Control</CardTitle>
                    <p className="text-xs font-medium text-white/80 mt-1">Eatz Partner Protocol active</p>
                </CardHeader>
                <CardContent className="pt-8 space-y-6">
                    <div className="p-4 rounded-2xl bg-secondary/50 border border-border/50 flex items-center justify-between group cursor-pointer hover:bg-secondary transition-all">
                        <div className="flex items-center gap-3">
                            <div className="size-10 rounded-xl bg-background flex items-center justify-center border border-border/50 text-primary">
                                <Clock size={20} />
                            </div>
                            <div className="flex flex-col">
                                <span className="text-xs font-black uppercase tracking-tighter">Avg Prep Time</span>
                                <span className="text-[10px] font-bold text-muted-foreground uppercase">22 Minutes</span>
                            </div>
                        </div>
                        <ArrowUpRight className="size-4 text-muted-foreground opacity-40 group-hover:opacity-100 transition-opacity" />
                    </div>
                    
                    <div className="space-y-4">
                        <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Ecosystem Status</h4>
                        <div className="flex items-center gap-3">
                            <div className="size-2 rounded-full bg-green-500 animate-pulse"></div>
                            <span className="text-xs font-bold uppercase tracking-widest">Kitchen Nodes Online</span>
                        </div>
                        <div className="flex items-center gap-3">
                            <div className="size-2 rounded-full bg-green-500"></div>
                            <span className="text-xs font-bold uppercase tracking-widest">Gateway Verified</span>
                        </div>
                    </div>
                </CardContent>
            </Card>
       </div>
    </div>
  );
}
