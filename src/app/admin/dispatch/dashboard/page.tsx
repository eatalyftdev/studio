'use client';

import { apiClient } from '@/lib/api-client';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import { Activity, MapPin, Truck, Users, Zap, RefreshCw, Radio } from 'lucide-react';
import { useUser } from '@/firebase';
import LoadingSpinner from '@/components/loading-spinner';

interface NearbyDriver {
  userId: string;
  role: string;
  lat: number;
  lng: number;
  distanceKm: number;
  lastSeen: number;
}

interface NearbyJob {
  type: string;
  id: string;
  distanceKm: number;
  data: any;
}

const SERVICE_ICONS: Record<string, string> = {
  ride: '🚕',
  food: '🍔',
  parcel: '📦',
  service: '🔧',
};

export default function DispatchDashboardPage() {
  const { toast } = useToast();
  const { user } = useUser();
  const firestore = useFirestore();

  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [dispatchRadius, setDispatchRadius] = useState(30);
  const [driverRadius, setDriverRadius] = useState(20);

  const [nearbyDrivers, setNearbyDrivers] = useState<NearbyDriver[]>([]);
  const [nearbyJobs, setNearbyJobs] = useState<NearbyJob[]>([]);
  const [loading, setLoading] = useState(false);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  const [wsOnlineCount, setWsOnlineCount] = useState<number | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Load proximity settings from Firestore
  const settingsRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return doc(firestore, 'system/settings/proximity', 'config');
  }, [firestore]);

  const { data: proximityConfig } = useDoc<any>(settingsRef);

  useEffect(() => {
    if (proximityConfig) {
      setDispatchRadius(proximityConfig.dispatchRadiusKm || 30);
      setDriverRadius(proximityConfig.driverRadiusKm || 20);
    }
  }, [proximityConfig]);

  // Check WebSocket engine health
  useEffect(() => {
    const wsUrl = process.env.NEXT_PUBLIC_WS_URL || 'http://localhost:3001';
    fetch(`${wsUrl}/health`)
      .then(r => r.json())
      .then(d => setWsOnlineCount((d.onlineDrivers || 0) + (d.onlineAgents || 0)))
      .catch(() => setWsOnlineCount(null));
  }, [lastRefresh]);

  const fetchData = useCallback(async () => {
    if (!lat || !lng || !user) return;
    if (!isFinite(parseFloat(lat)) || !isFinite(parseFloat(lng))) {
      toast({ variant: 'destructive', title: 'Invalid Coordinates' });
      return;
    }

    setLoading(true);
    try {
      const token: string = await (user as any).getIdToken?.() ?? '';
      const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

      const [driversResp, jobsResp] = await Promise.all([
        apiClient(`/api/drivers/nearby?lat=${lat}&lng=${lng}&radius=${dispatchRadius}&roles=driver,agent`),
        apiClient(`/api/jobs/nearby?lat=${lat}&lng=${lng}&radius=${driverRadius}&types=ride,food,parcel,service`),
      ]);

      if (driversResp.ok) {
        const d = await driversResp.json();
        setNearbyDrivers(d.nearby || []);
      }
      if (jobsResp.ok) {
        const d = await jobsResp.json();
        setNearbyJobs(d.jobs || []);
      }

      setLastRefresh(new Date());
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Fetch Failed', description: e.message });
    } finally {
      setLoading(false);
    }
  }, [lat, lng, dispatchRadius, driverRadius, user]);

  // Auto-refresh every 10 seconds when coords are set
  useEffect(() => {
    if (lat && lng) {
      intervalRef.current = setInterval(fetchData, 10000);
    }
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [lat, lng, fetchData]);

  const useCurrentLocation = () => {
    if (!navigator.geolocation) { toast({ variant: 'destructive', title: 'Geolocation not supported' }); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
        toast({ title: 'Location set', description: `${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}` });
      },
      () => toast({ variant: 'destructive', title: 'Could not get location' })
    );
  };

  const formatLastSeen = (ts: number) => {
    if (!ts) return 'Unknown';
    const diff = Math.floor((Date.now() - ts) / 1000);
    if (diff < 10) return 'Just now';
    if (diff < 60) return `${diff}s ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    return `${Math.floor(diff / 3600)}h ago`;
  };

  return (
    <div className="flex-1 space-y-6 p-4 pt-6 md:p-8 animate-in fade-in duration-700">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-black tracking-tighter uppercase text-foreground">Dispatch Center</h2>
          <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1">
            Real-time proximity-based job and driver management
          </p>
        </div>
        <div className="flex items-center gap-3">
          {wsOnlineCount !== null && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-green-500/10 border border-green-500/20">
              <Radio className="size-3 text-green-500 animate-pulse" />
              <span className="text-xs font-bold text-green-600">{wsOnlineCount} online</span>
            </div>
          )}
          <Button
            onClick={fetchData}
            disabled={loading || !lat || !lng}
            className="h-12 px-6 font-black uppercase tracking-widest text-xs"
          >
            <RefreshCw className={`size-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Scanning...' : 'Scan'}
          </Button>
        </div>
      </div>

      {/* Controls */}
      <Card className="border-none shadow-sm bg-card">
        <CardContent className="pt-6">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4 items-end">
            <div className="space-y-1">
              <label className="text-[10px] font-black uppercase opacity-60">Center Latitude</label>
              <Input
                placeholder="e.g. 5.9597"
                value={lat}
                onChange={e => setLat(e.target.value)}
                className="bg-background font-mono font-bold h-10"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-black uppercase opacity-60">Center Longitude</label>
              <Input
                placeholder="e.g. 10.1460"
                value={lng}
                onChange={e => setLng(e.target.value)}
                className="bg-background font-mono font-bold h-10"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-black uppercase opacity-60">Driver Radius (km)</label>
              <Input
                type="number"
                value={driverRadius}
                onChange={e => setDriverRadius(Number(e.target.value))}
                className="bg-background font-black h-10"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-black uppercase opacity-60">Dispatch Radius (km)</label>
              <Input
                type="number"
                value={dispatchRadius}
                onChange={e => setDispatchRadius(Number(e.target.value))}
                className="bg-background font-black h-10"
              />
            </div>
            <Button
              variant="outline"
              onClick={useCurrentLocation}
              className="h-10 font-black uppercase tracking-widest text-xs"
            >
              <MapPin className="size-4 mr-2" />
              Use My Location
            </Button>
          </div>
          {lastRefresh && (
            <p className="text-[10px] text-muted-foreground mt-3 font-medium">
              Last scan: {lastRefresh.toLocaleTimeString()} · Auto-refreshes every 10s
            </p>
          )}
        </CardContent>
      </Card>

      {/* Stats Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { icon: Users, label: 'Drivers in Radius', value: nearbyDrivers.filter(d => d.role === 'driver').length, color: 'text-blue-500' },
          { icon: Truck, label: 'Agents in Radius', value: nearbyDrivers.filter(d => d.role === 'agent').length, color: 'text-purple-500' },
          { icon: Activity, label: 'Open Jobs', value: nearbyJobs.length, color: 'text-amber-500' },
          { icon: Zap, label: 'Nearest Partner (km)', value: nearbyDrivers[0]?.distanceKm ?? '—', color: 'text-green-500' },
        ].map(stat => (
          <Card key={stat.label} className="border-none shadow-sm bg-card">
            <CardContent className="pt-4 pb-4 flex items-center gap-4">
              <div className={`p-2.5 rounded-xl bg-secondary/50 ${stat.color}`}>
                <stat.icon className="size-5" />
              </div>
              <div>
                <p className="text-2xl font-black">{stat.value}</p>
                <p className="text-[10px] font-bold uppercase opacity-60">{stat.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Nearby Drivers + Jobs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* Nearby Drivers */}
        <Card className="border-none shadow-sm bg-card">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-black uppercase tracking-tight flex items-center gap-2">
              <Users className="size-4" />
              Nearby Partners ({nearbyDrivers.length})
              <Badge variant="outline" className="ml-auto text-[10px]">≤ {dispatchRadius}km</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {nearbyDrivers.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-muted-foreground text-sm font-medium">
                  {lat && lng ? 'No online partners in range' : 'Enter coordinates and scan to see partners'}
                </p>
              </div>
            ) : (
              <div className="space-y-2 max-h-[400px] overflow-y-auto pr-1">
                {nearbyDrivers.map((driver, i) => (
                  <div key={driver.userId} className="flex items-center gap-3 p-3 rounded-xl bg-secondary/20 hover:bg-secondary/40 transition-colors">
                    <div className="size-9 rounded-full bg-primary/10 flex items-center justify-center text-lg font-black text-primary">
                      {i + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-sm truncate">{driver.userId.substring(0, 12)}…</p>
                      <p className="text-[10px] text-muted-foreground">
                        {driver.lat.toFixed(4)}, {driver.lng.toFixed(4)} · {formatLastSeen(driver.lastSeen)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <Badge
                        variant="outline"
                        className={`text-[10px] mb-1 ${driver.role === 'driver' ? 'border-blue-500 text-blue-600' : 'border-purple-500 text-purple-600'}`}
                      >
                        {driver.role === 'driver' ? '🚕' : '📦'} {driver.role}
                      </Badge>
                      <p className="text-[10px] font-black text-green-600">{driver.distanceKm} km</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Nearby Open Jobs */}
        <Card className="border-none shadow-sm bg-card">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-black uppercase tracking-tight flex items-center gap-2">
              <Activity className="size-4" />
              Open Jobs ({nearbyJobs.length})
              <Badge variant="outline" className="ml-auto text-[10px]">≤ {driverRadius}km</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {nearbyJobs.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-muted-foreground text-sm font-medium">
                  {lat && lng ? 'No open jobs in this area' : 'Enter coordinates and scan to see jobs'}
                </p>
              </div>
            ) : (
              <div className="space-y-2 max-h-[400px] overflow-y-auto pr-1">
                {nearbyJobs.map(job => (
                  <div key={`${job.type}-${job.id}`} className="flex items-center gap-3 p-3 rounded-xl bg-secondary/20 hover:bg-secondary/40 transition-colors">
                    <span className="text-2xl">{SERVICE_ICONS[job.type] || '⚙️'}</span>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-sm capitalize">{job.type} #{job.id.substring(0, 6).toUpperCase()}</p>
                      <p className="text-[10px] text-muted-foreground truncate">
                        {job.data.pickupAddress || job.data.pickupLocation || job.data.restaurantName || 'No address'}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <Badge variant="secondary" className="text-[10px] mb-1 capitalize">{job.data.status}</Badge>
                      <p className="text-[10px] font-black text-amber-600">{job.distanceKm} km</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

      </div>
    </div>
  );
}
