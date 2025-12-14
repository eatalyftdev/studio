'use client';

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { DollarSign, Banknote, ArrowRight } from 'lucide-react';
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';

const mockPayouts = [
    { id: 'PAYOUT001', amount: 55000, status: 'Completed', date: '2024-05-15' },
    { id: 'PAYOUT002', amount: 72000, status: 'Completed', date: '2024-05-01' },
    { id: 'PAYOUT003', amount: 48000, status: 'Pending', date: '2024-05-28' },
];

export default function PayoutsPage() {

    return (
        <div className="flex-1 space-y-6 p-4 pt-6 md:p-8">
            <h2 className="text-3xl font-bold tracking-tight">Payouts & Earnings</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Available for Payout</CardTitle>
                        <DollarSign className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-bold">₣125,400</div>
                        <p className="text-xs text-muted-foreground">Based on completed orders</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Total Earnings (All Time)</CardTitle>
                        <Banknote className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                     <CardContent>
                        <div className="text-3xl font-bold">₣1,280,500</div>
                        <p className="text-xs text-muted-foreground">Across all completed payouts</p>
                    </CardContent>
                </Card>
            </div>
            <Card>
                <CardHeader>
                    <CardTitle>Request Payout</CardTitle>
                    <CardDescription>Transfer your available balance to your linked bank account.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Button>
                        Request Payout (₣125,400)
                        <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                     <p className="text-xs text-muted-foreground mt-3">Payouts are processed within 2-3 business days. A small transaction fee may apply.</p>
                </CardContent>
            </Card>
             <Card>
                <CardHeader>
                    <CardTitle>Payout History</CardTitle>
                    <CardDescription>A record of all your past and pending payouts.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                            <TableHead>Payout ID</TableHead>
                            <TableHead>Date</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="text-right">Amount</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {mockPayouts.map(payout => (
                                <TableRow key={payout.id}>
                                    <TableCell className="font-mono">{payout.id}</TableCell>
                                    <TableCell>{payout.date}</TableCell>
                                    <TableCell><Badge variant={payout.status === 'Completed' ? 'default' : 'secondary'}>{payout.status}</Badge></TableCell>
                                    <TableCell className="text-right font-bold">₣{payout.amount.toLocaleString()}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
    )
}
