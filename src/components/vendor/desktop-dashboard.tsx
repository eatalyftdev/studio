
'use client';

import React, { useMemo } from 'react';
import { AreaChart, Area, XAxis, CartesianGrid } from 'recharts';
import {
  DollarSign,
  ShoppingCart,
  Star,
} from 'lucide-react';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { useUser, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, doc } from 'firebase/firestore';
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
  orderDate: {
    toDate: () => Date;
  };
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

    const { totalRevenue, revenueGrowth, totalOrders, chartData } = useMemo(() => {
        if (!orders) {
            return { totalRevenue: 0, revenueGrowth: 0, totalOrders: 0, chartData: [] };
        }

        const now = new Date();
        const startOfCurrentMonth = startOfMonth(now);
        const endOfCurrentMonth = endOfMonth(now);
        const startOfPreviousMonth = startOfMonth(subDays(startOfCurrentMonth, 1));
        const endOfPreviousMonth = endOfMonth(startOfPreviousMonth);

        let currentMonthRevenue = 0;
        let previousMonthRevenue = 0;
        let currentMonthOrders = 0;

        const salesByDay: { [key: string]: number } = {};
        const thirtyDaysAgo = subDays(now, 29);

        const validOrders = orders.filter(o => o.id !== '_init' && o.orderDate?.toDate);

        validOrders.forEach(order => {
            const orderDate = order.orderDate.toDate();

            if (orderDate >= startOfCurrentMonth && orderDate <= endOfCurrentMonth) {
                currentMonthOrders++;
                if (order.status === 'delivered') {
                    currentMonthRevenue += order.totalAmount;
                }
            } else if (orderDate >= startOfPreviousMonth && orderDate <= endOfPreviousMonth) {
                if (order.status === 'delivered') {
                    previousMonthRevenue += order.totalAmount;
                }
            }
            
            if (orderDate >= thirtyDaysAgo && orderDate <= now && order.status === 'delivered') {
                 const day = format(orderDate, 'MMM d');
                 salesByDay[day] = (salesByDay[day] || 0) + order.totalAmount;
            }
        });
        
        const growth = previousMonthRevenue > 0
            ? ((currentMonthRevenue - previousMonthRevenue) / previousMonthRevenue) * 100
            : currentMonthRevenue > 0 ? 100 : 0;
            
        const chartDataPoints = Array.from({ length: 30 }, (_, i) => {
            const date = subDays(now, i);
            const day = format(date, 'MMM d');
            return {
                date: day,
                sales: salesByDay[day] || 0,
            };
        }).reverse();

        return {
            totalRevenue: currentMonthRevenue,
            revenueGrowth: growth,
            totalOrders: currentMonthOrders,
            chartData: chartDataPoints,
        };

    }, [orders]);
    
    const totalReviews = reviews ? reviews.filter(r => r.id !== '_init').length : 0;
    
    const averageRating = useMemo(() => {
        if (!reviews || totalReviews === 0) return 0;
        return reviews.filter(r => r.id !== '_init').reduce((sum, review) => sum + review.rating, 0) / totalReviews;
    }, [reviews, totalReviews]);
    
    if (isUserLoading || areOrdersLoading || areReviewsLoading) {
        return <LoadingSpinner />;
    }
    
    if (!user) {
        router.push('/vendor/login');
        return <LoadingSpinner />;
    }

  return (
    <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
      <div className="flex items-center justify-between">
         <h2 className="text-3xl font-bold tracking-tight">Dashboard</h2>
         <Button variant="outline" onClick={() => router.push('/vendor/reports/orders')}>View Reports</Button>
      </div>
      
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">₣{totalRevenue.toLocaleString()}</div>
            <p className={cn("text-xs", revenueGrowth >= 0 ? "text-green-500" : "text-destructive")}>
              {revenueGrowth.toFixed(1)}% from last month
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Orders (This Month)</CardTitle>
            <ShoppingCart className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalOrders}</div>
             <p className="text-xs text-muted-foreground">
              {orders?.filter(o => o.status === 'pending').length || 0} pending
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Average Rating</CardTitle>
            <Star className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{averageRating.toFixed(1)}</div>
            <p className="text-xs text-muted-foreground">
              From {totalReviews} reviews
            </p>
          </CardContent>
        </Card>
      </div>

       <Card>
            <CardHeader>
                <CardTitle>Sales Overview (Last 30 Days)</CardTitle>
            </CardHeader>
            <CardContent className="h-[350px] w-full p-2">
                 <ChartContainer config={chartConfig} className="w-full h-full">
                    <AreaChart
                        data={chartData}
                        margin={{
                            top: 5,
                            right: 10,
                            left: 10,
                            bottom: 0,
                        }}
                    >
                        <defs>
                            <linearGradient id="fillSales" x1="0" y1="0" x2="0" y2="1">
                                <stop
                                    offset="5%"
                                    stopColor="hsl(var(--primary))"
                                    stopOpacity={0.8}
                                />
                                <stop
                                    offset="95%"
                                    stopColor="hsl(var(--primary))"
                                    stopOpacity={0.1}
                                />
                            </linearGradient>
                        </defs>
                         <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-muted/50" />
                        <XAxis
                            dataKey="date"
                            tickLine={false}
                            axisLine={false}
                            tickMargin={8}
                            tickFormatter={(value) => value.slice(0, 3)}
                        />
                        <ChartTooltip
                            cursor={{
                                fill: "hsla(var(--primary) / 0.1)",
                            }}
                            content={<ChartTooltipContent indicator="dot" />}
                        />
                        <Area
                            dataKey="sales"
                            type="natural"
                            fill="url(#fillSales)"
                            stroke="hsl(var(--primary))"
                            stackId="a"
                        />
                    </AreaChart>
                </ChartContainer>
            </CardContent>
        </Card>
    </div>
  );
}
