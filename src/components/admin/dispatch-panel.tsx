'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Car, Package, Utensils, Wrench, Clock, AlertCircle, Wifi, WifiOff, User } from 'lucide-react';
import DriverMap from './driver-map';
import { Badge } from '../ui/badge';
import React, { useMemo } from 'react';

// Data fetching is disabled for this component.

function ActivityList({ emptyMessage }: { emptyMessage: string }) {
    return <p className="text-center text-muted-foreground p-8">{emptyMessage} (Feed disabled)</p>;
}

function FleetList({ status }: { status: 'online' | 'offline' }) {
    const emptyMessage = status === 'online' ? 'No one is currently online.' : 'Everyone is online.';
    return <p className="text-center text-muted-foreground p-8">{emptyMessage} (Feed disabled)</p>;
}

export default function DispatchPanel() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1">
             <Tabs defaultValue="activity">
                <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="activity">Live Activity</TabsTrigger>
                    <TabsTrigger value="tracking">Fleet Tracking</TabsTrigger>
                </TabsList>
                <TabsContent value="activity">
                     <Tabs defaultValue="rides" className="mt-4">
                        <TabsList className="grid w-full grid-cols-4">
                            <TabsTrigger value="rides"><Car /></TabsTrigger>
                            <TabsTrigger value="orders"><Utensils /></TabsTrigger>
                            <TabsTrigger value="parcels"><Package /></TabsTrigger>
                            <TabsTrigger value="jobs"><Wrench /></TabsTrigger>
                        </TabsList>
                        <TabsContent value="rides" className="max-h-[450px] overflow-y-auto pr-2">
                            <ActivityList emptyMessage="No active rides." />
                        </TabsContent>
                        <TabsContent value="orders" className="max-h-[450px] overflow-y-auto pr-2">
                            <ActivityList emptyMessage="No active food orders." />
                        </TabsContent>
                        <TabsContent value="parcels" className="max-h-[450px] overflow-y-auto pr-2">
                            <ActivityList emptyMessage="No active parcel deliveries." />
                        </TabsContent>
                        <TabsContent value="jobs" className="max-h-[450px] overflow-y-auto pr-2">
                            <ActivityList emptyMessage="No active handyman jobs." />
                        </TabsContent>
                    </Tabs>
                </TabsContent>
                <TabsContent value="tracking">
                    <Tabs defaultValue="online" className="mt-4">
                         <TabsList className="grid w-full grid-cols-2">
                            <TabsTrigger value="online" className="gap-2"><Wifi /> Online</TabsTrigger>
                            <TabsTrigger value="offline" className="gap-2"><WifiOff /> Offline</TabsTrigger>
                         </TabsList>
                         <TabsContent value="online" className="max-h-[450px] overflow-y-auto pr-2">
                            <FleetList status="online" />
                         </TabsContent>
                         <TabsContent value="offline" className="max-h-[450px] overflow-y-auto pr-2">
                            <FleetList status="offline" />
                         </TabsContent>
                    </Tabs>
                </TabsContent>
            </Tabs>
        </div>
        <div className="lg:col-span-2 min-h-[500px]">
            <DriverMap />
        </div>
    </div>
  );
}
