'use client';

import { AreaChart, Area, XAxis, CartesianGrid, ResponsiveContainer } from 'recharts';
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartConfig } from '@/components/ui/chart';

const chartConfig = {
  sales: {
    label: "Sales",
    color: "hsl(var(--primary))",
  },
} satisfies ChartConfig;

export default function VendorRevenueChart({ data }: { data: any[] }) {
    return (
        <ChartContainer config={chartConfig} className="w-full h-full">
            <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data} margin={{ top: 20, right: 20, left: 0, bottom: 0 }}>
                    <defs>
                        <linearGradient id="fillSales" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3}/>
                            <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
                        </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-muted/30" />
                    <XAxis
                        dataKey="date"
                        tickLine={false}
                        axisLine={false}
                        tickMargin={12}
                        tickFormatter={(value: string) => value.split(' ')[1] || value}
                        className="text-[10px] font-black text-muted-foreground uppercase tracking-widest"
                    />
                    <ChartTooltip
                        cursor={{ stroke: 'hsl(var(--primary))', strokeWidth: 1, strokeDasharray: '4 4' }}
                        content={<ChartTooltipContent indicator="line" className="bg-background/95 backdrop-blur-md border-primary/20 shadow-2xl rounded-2xl p-4 font-black" />}
                    />
                    <Area
                        dataKey="sales"
                        type="monotone"
                        fill="url(#fillSales)"
                        stroke="hsl(var(--primary))"
                        strokeWidth={4}
                        dot={{ r: 4, strokeWidth: 2, fill: 'hsl(var(--background))', stroke: 'hsl(var(--primary))' }}
                        activeDot={{ r: 8, strokeWidth: 4, stroke: 'hsl(var(--background))', fill: 'hsl(var(--primary))' }}
                    />
                </AreaChart>
            </ResponsiveContainer>
        </ChartContainer>
    );
}
