'use client';

/**
 * @fileOverview Redefined Agent Command Hub.
 * Implements Transparency Protocol: Displays Gross Mission Volume alongside Net Earnings.
 * Enforces One-Active-Job rule: Automatically scans for and assigns both Food and Parcel missions.
 *
 * Data: API routes backed by Firebase Admin SDK — no client Firestore or RTDB SDK.
 */

import { apiClient } from '@/lib/api-client';
import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { useUser } from '@/firebase';
import { useAuthV2 } from '@/hooks/use-auth-v2';
import { V2AuthBadge } from '@/components/auth/v2-auth-badge';
import { useFireDoc } from '@/hooks/use-fire-doc';
import { useFireCollection } from '@/hooks/use-fire-collection';
import { getValidV2AccessToken } from '@/lib/auth-v2-client';
import LoadingSpinner from '@/components/loading-spinner';
import { useToast } from '@/hooks/use-toast';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/navigation';
import { playNotificationSound } from '@/lib/sound';
import { useGeolocation } from '@/hooks/use-geolocation';
import { useBackgroundLocation } from '@/hooks/use-background-location';
import { LocationPermissionBanner } from '@/components/location/LocationPermissionBanner';
import { haversineDistance, cn } from '@/lib/utils';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
    Bell,
    Star,
    Package,
    ShieldCheck,
    Navigation,
    Activity,
    ArrowRight,
    Layers,
    Sun,
    Moon,
    ShieldAlert,
    Utensils,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import Link from 'next/link';
import { startOfDay } from 'date-fns';
import { autoAssignParcel } from '@/ai/flows/auto-assign-flow';

// ── Types ─────────────────────────────────────────────────────────────────────

type AgentProfile = {
  id: string;
  firstName: string;
  lastName: string;
  isVerified: boolean;
  isOnline: boolean;
  availability: 'available' | 'busy' | 'offline';
  rating: number;
  photoUrl?: string;
  currentJobId?: string;
};

type DeliveryRequest = {
  id: string;
  userId: string;
  pickupLocation: string;
  dropoffLocation: string;
  price: number;
  status: 'requested' | 'pickup' | 'in_transit' | 'delivered' | 'cancelled' | 'assigned';
  orderType: 'parcel' | 'food';
  pickupCoords?: { lat: number; lng: number };
  createdAt: any;
  totalAmount?: number;
};

/** Parse date value from ISO string or Firestore shim. */
const toDate = (v: any): Date => {
  if (!v) return new Date(0);
  if (typeof v === 'string') return new Date(v);
  if (typeof v?.toDate === 'function') return v.toDate();
  if (v?.seconds) return new Date(v.seconds * 1000);
  return new Date(0);
};

// ── Sub-components ─────────────────────────────────────────────────────────────

const StatNode = ({ title, value, icon: Icon, color }: { title: string; value: string; icon: any; color: string }) => (
  <div className="flex flex-col gap-2 rounded-[2.5rem] p-6 bg-card border border-border/50 shadow-sm transition-all hover:border-primary/30 group relative overflow-hidden">
    <div className="flex items-center justify-between relative z-10">
      <p className="text-muted-foreground text-[9px] font-black uppercase tracking-[0.2em]">{title}</p>
      <div className={cn("p-2 rounded-xl bg-secondary group-hover:bg-primary/10 transition-colors", color)}>
        <Icon size={16} />
      </div>
    </div>
    <p className="text-foreground text-2xl font-black tracking-tighter relative z-10 leading-none">{value}</p>
    <div className="absolute -right-2 -bottom-2 size-12 bg-primary/5 rounded-full blur-xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
  </div>
);

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function AgentDashboardPage() {
  const { user, isUserLoading } = useUser();
  const { toast } = useToast();
  const router = useRouter();
  const authV2 = useAuthV2();
  const { location: agentLocation } = useGeolocation();

  const [rejectedIds, setRejectedIds] = useState<Set<string>>(new Set());
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const theme = localStorage.getItem('theme') || 'light';
    setIsDark(theme === 'dark');
  }, []);

  const toggleTheme = () => {
    const next = !isDark;
    setIsDark(next);
    localStorage.setItem('theme', next ? 'dark' : 'light');
    document.documentElement.classList.toggle('dark', next);
  };

  // ── Data via API routes ───────────────────────────────────────────────────

  const { data: agent, isLoading: isAgentLoading, mutate: mutateAgent } =
    useFireDoc<AgentProfile>('/api/profile/me', { dataKey: 'profile', pollInterval: 15000 });

  useBackgroundLocation({
    enabled:           !!(agent?.isOnline && user?.uid),
    userId:            user?.uid || '',
    role:              'agent',
    accessToken:       authV2.v2User ? (typeof window !== 'undefined' ? localStorage.getItem('eal_access_token') ?? undefined : undefined) : undefined,
    minDistanceMetres: 10,
    maxIntervalMs:     8_000,
  });

  const { data: foodOrders } = useFireCollection<any>('/api/data/orders', { dataKey: 'orders' });
  const { data: parcels }    = useFireCollection<any>('/api/data/parcels', { dataKey: 'parcels' });
  const { data: reviews }    = useFireCollection<any>('/api/data/reviews', { dataKey: 'reviews' });

  const { data: rawRequests, mutate: mutateRequests } =
    useFireCollection<DeliveryRequest>('/api/data/requests', {
      dataKey: 'requests',
      pollInterval: 3000,
      enabled: !!(agent?.isOnline),
    });

  // Poll current job status in both food_orders and parcels
  const { data: currentFoodJob } = useFireDoc<any>(
    agent?.currentJobId ? `/api/data/doc?col=food_orders&id=${agent.currentJobId}` : null,
    { dataKey: 'doc', pollInterval: 5000, enabled: !!agent?.currentJobId },
  );
  const { data: currentParcelJob } = useFireDoc<any>(
    agent?.currentJobId ? `/api/data/doc?col=parcels&id=${agent.currentJobId}` : null,
    { dataKey: 'doc', pollInterval: 5000, enabled: !!agent?.currentJobId },
  );
  const activeJobStatus = currentFoodJob?.status || currentParcelJob?.status || null;

  // Auto-clear lock when job is completed/cancelled
  useEffect(() => {
    if (!activeJobStatus || !agent?.currentJobId) return;
    if (activeJobStatus === 'delivered' || activeJobStatus === 'cancelled') {
      fetch('/api/profile/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ currentJobId: null, availability: 'available' }),
      })
        .then(() => mutateAgent())
        .catch(console.error);
    }
  }, [activeJobStatus]);

  // Geospatial heartbeat — push location when agent is online
  useEffect(() => {
    if (!agent?.isOnline || !agentLocation) return;
    fetch('/api/profile/me', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        location: {
          latitude:  agentLocation.latitude,
          longitude: agentLocation.longitude,
        },
      }),
    }).catch(console.error);
  }, [agent?.isOnline, agentLocation?.latitude, agentLocation?.longitude]);

  // ── Financial Audit Engine ─────────────────────────────────────────────────

  const { walletBalance, missionVolume, earningsToday, averageRating } = useMemo(() => {
    const deliveredFood    = (foodOrders ?? []).filter(o => o.id !== '_init');
    const deliveredParcels = (parcels   ?? []).filter(p => p.id !== '_init');
    const validReviews     = (reviews   ?? []).filter(r => r.id !== '_init');

    const totalVolume =
      deliveredFood.reduce((s, o) => s + (o.totalAmount || 0), 0) +
      deliveredParcels.reduce((s, p) => s + (p.price || 0), 0);

    const netEarnings = Math.floor(totalVolume * 0.8);

    const today = startOfDay(new Date());
    const todayVolume =
      deliveredFood.filter(o => toDate(o.orderDate) >= today).reduce((s, o) => s + (o.totalAmount || 0), 0) +
      deliveredParcels.filter(p => toDate(p.createdAt) >= today).reduce((s, p) => s + (p.price || 0), 0);

    const avgRating = validReviews.length > 0
      ? validReviews.reduce((s, r) => s + (r.rating || 0), 0) / validReviews.length
      : (agent?.rating || 5.0);

    return {
      walletBalance:  netEarnings,
      missionVolume:  totalVolume,
      earningsToday:  Math.floor(todayVolume * 0.8),
      averageRating:  avgRating,
    };
  }, [foodOrders, parcels, reviews, agent]);

  // ── Available Requests (proximity filtered) ───────────────────────────────

  const allRequests = (rawRequests ?? []).filter(r => r.id !== '_init');

  const availableRequests = useMemo(() => {
    return allRequests.filter(req => {
      if (rejectedIds.has(req.id)) return false;
      if (!agentLocation || !req.pickupCoords) return true;
      const dist = haversineDistance(
        { latitude: agentLocation.latitude, longitude: agentLocation.longitude },
        { latitude: req.pickupCoords.lat,   longitude: req.pickupCoords.lng },
      );
      return dist <= 25;
    });
  }, [allRequests, agentLocation, rejectedIds]);

  const prevCount = React.useRef(0);
  useEffect(() => {
    if (availableRequests.length > prevCount.current) playNotificationSound();
    prevCount.current = availableRequests.length;
  }, [availableRequests.length]);

  // ── Mutations ─────────────────────────────────────────────────────────────

  const handleStatusChange = useCallback(async (isOnline: boolean) => {
    const availability = isOnline ? 'available' : 'offline';
    try {
      await fetch('/api/profile/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ isOnline, availability }),
      });
      mutateAgent();
      toast({ title: `EataSync Node: ${availability.toUpperCase()}` });

      if (isOnline) {
        // ONE-ACTIVE-JOB Protocol: scan for available manifests in both pools
        const requestsData = await fetch('/api/data/requests', { credentials: 'include' })
          .then(r => r.json())
          .catch(() => ({ requests: [] }));

        const firstRequest = (requestsData.requests ?? [])[0];
        if (!firstRequest) return;

        if (firstRequest.orderType === 'parcel') {
          autoAssignParcel({ parcelId: firstRequest.id }).catch(console.error);
        } else if (firstRequest.orderType === 'food') {
          const token = await getValidV2AccessToken().catch(() => null);
          apiClient('/api/services/assign', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
            },
            credentials: 'include',
            body: JSON.stringify({ serviceId: firstRequest.id, type: 'food' }),
          }).catch(console.error);
        }
      }
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Sync Error', description: e.message });
    }
  }, [mutateAgent, toast]);

  const handleAcceptMission = useCallback(async (request: DeliveryRequest) => {
    try {
      const res = await fetch('/api/data/accept-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ requestId: request.id, orderType: request.orderType }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Assignment failed');

      mutateAgent();
      mutateRequests();
      toast({ title: 'Mission Authorized', description: 'Proceed to pickup hub.' });
      router.push(`/agent/delivery/${request.id}?type=${request.orderType}`);
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Sync Failure', description: err.message });
    }
  }, [mutateAgent, mutateRequests, router, toast]);

  // ── Render guards ─────────────────────────────────────────────────────────

  if (isUserLoading || isAgentLoading) return <LoadingSpinner />;

  if (agent?.currentJobId && activeJobStatus &&
      activeJobStatus !== 'delivered' && activeJobStatus !== 'cancelled') {
    return (
      <div className={cn("flex h-screen flex-col items-center justify-center p-8 pb-32 text-center gap-10 animate-in fade-in duration-1000", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>
        <div className="relative">
          <div className="absolute inset-0 bg-primary/20 rounded-[2.5rem] blur-3xl animate-pulse"></div>
          <div className="relative size-24 rounded-[2.2rem] bg-primary/10 flex items-center justify-center text-primary border-2 border-primary/20 shadow-2xl">
            <Package size={48} className="animate-bounce" />
          </div>
        </div>
        <div className="space-y-3">
          <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground">Mission Locked</h2>
          <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-[0.3em] opacity-60">
            Logistics terminal AM-04 occupied. Complete current manifest to unlock radar.
          </p>
        </div>
        <Button
          onClick={() => router.push(`/agent/delivery/${agent.currentJobId}`)}
          className="h-16 px-12 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] shadow-2xl shadow-primary/30 active:scale-[0.98] transition-all"
        >
          Return to Manifest
        </Button>
      </div>
    );
  }

  return (
    <div className={cn("flex min-h-screen w-full flex-col overflow-x-hidden text-foreground font-display transition-colors duration-700", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>

      {/* ── Header ── */}
      <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-3 sm:gap-5 min-w-0">
          <Link href="/agent/profile" className="relative group active:scale-95 transition-transform shrink-0">
            <Avatar className="size-11 sm:size-14 border-2 border-primary/20 p-0.5 shadow-xl relative z-10 rounded-2xl">
              <AvatarImage
                src={agent?.photoUrl || PlaceHolderImages.find(p => p.id === 'driver-portrait')?.imageUrl}
                className="object-cover"
              />
              <AvatarFallback className="font-black bg-secondary text-primary">
                {agent?.firstName?.[0]}
              </AvatarFallback>
            </Avatar>
            <div className={cn(
              "absolute -bottom-1 -right-1 size-4 rounded-full border-2 border-background shadow-lg z-20",
              agent?.isOnline ? "bg-green-500" : "bg-slate-500",
            )}></div>
          </Link>
          <div className="flex flex-col min-w-0">
            <span className="text-[9px] font-black text-primary uppercase tracking-[0.25em] truncate">Operational Hub</span>
            <h1 className="text-base sm:text-xl md:text-2xl font-black uppercase tracking-tighter leading-none truncate">
              {agent?.firstName} {agent?.lastName}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <V2AuthBadge authV2={authV2} className="hidden md:flex" />
          <Button
            variant="ghost"
            size="icon"
            className="rounded-2xl size-11 bg-secondary/50 hover:bg-secondary transition-all"
            onClick={toggleTheme}
          >
            {isDark ? <Sun size={20} /> : <Moon size={20} />}
          </Button>
          <div className="hidden sm:flex items-center gap-3 bg-secondary/50 px-5 py-2.5 rounded-2xl border border-border/50 shadow-inner">
            <span className="text-[10px] font-black uppercase tracking-[0.2em]">
              {agent?.isOnline ? 'Online' : 'Offline'}
            </span>
            <Switch checked={agent?.isOnline || false} onCheckedChange={handleStatusChange} />
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="relative size-11 rounded-2xl bg-secondary/50 hover:bg-secondary border border-border/50 transition-all"
          >
            <Bell size={20} />
            {availableRequests.length > 0 && (
              <span className="absolute top-2.5 right-2.5 size-2.5 bg-primary rounded-full animate-pulse border-2 border-background shadow-lg"></span>
            )}
          </Button>
        </div>
      </header>

      {/* GPS permission prompt — shows only when permission is missing or blocked */}
      <div className="px-6 pt-4">
        <LocationPermissionBanner role="agent" />
      </div>

      {/* ── Main ── */}
      <main className="max-w-7xl mx-auto w-full p-4 sm:p-6 md:p-10 lg:p-12 pb-36">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">

          {/* ── Left: Wallet + Stats ── */}
          <aside className="lg:col-span-4 space-y-6 animate-in fade-in slide-in-from-left-4 duration-1000 min-w-0">
            {/* Wallet card */}
            <div className="p-6 sm:p-8 lg:p-10 rounded-[2rem] sm:rounded-[3rem] bg-gradient-to-br from-[#1c2434] via-primary to-red-900 text-white shadow-2xl relative overflow-hidden group">
              <div className="absolute -right-10 -top-10 size-64 bg-white/10 rounded-full blur-[80px] group-hover:scale-110 transition-transform duration-1000"></div>

              <div className="relative z-10 space-y-8">
                <div className="space-y-2">
                  <p className="text-white/40 text-[10px] font-black uppercase tracking-[0.4em]">Settlement Balance</p>
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span className="text-white/60 text-xl sm:text-2xl font-black">₣</span>
                    <h2 className="text-3xl sm:text-5xl font-black tracking-tighter leading-none break-all">
                      {walletBalance.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </h2>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="p-4 rounded-2xl bg-white/10 border border-white/10 backdrop-blur-md">
                    <span className="text-white/40 text-[8px] font-black uppercase tracking-widest">Today</span>
                    <p className="text-xl font-black text-white mt-1">₣{earningsToday.toLocaleString()}</p>
                  </div>
                  <div className="p-4 rounded-2xl bg-white/10 border border-white/10 backdrop-blur-md">
                    <span className="text-white/40 text-[8px] font-black uppercase tracking-widest">Rating</span>
                    <p className="text-xl font-black text-white mt-1 flex items-center gap-1.5">
                      {averageRating.toFixed(1)}
                      <Star size={12} className="fill-current text-amber-400" />
                    </p>
                  </div>
                </div>

                <Button
                  asChild
                  className="w-full h-16 bg-white text-primary hover:bg-slate-100 font-black rounded-2xl text-xs uppercase tracking-[0.2em] shadow-xl transition-all group/btn"
                >
                  <Link href="/agent/wallet">
                    Execute Payout
                    <ArrowRight size={18} className="ml-2 group-hover/btn:translate-x-1 transition-transform" />
                  </Link>
                </Button>
              </div>
            </div>

            {/* Stat nodes */}
            <section className="grid grid-cols-2 gap-4">
              <StatNode
                title="Mission Volume"
                value={`₣${missionVolume.toLocaleString()}`}
                icon={Layers}
                color="text-primary"
              />
              <StatNode
                title="Hub Proximity"
                value="25 KM"
                icon={Navigation}
                color="text-blue-500"
              />
            </section>

            {/* Mobile status toggle */}
            <div className="sm:hidden p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 flex items-center justify-between shadow-inner">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest">{agent?.isOnline ? 'Active Now' : 'Offline'}</p>
                <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">Signal: {agent?.availability ?? 'unknown'}</p>
              </div>
              <Switch checked={agent?.isOnline || false} onCheckedChange={handleStatusChange} />
            </div>

            {/* Security shield */}
            <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 text-center space-y-4 shadow-inner">
              <div className={cn("size-12 rounded-xl mx-auto flex items-center justify-center border border-border shadow-sm text-primary", isDark ? "bg-[#1a1a1a]" : "bg-white")}>
                <ShieldCheck size={24} />
              </div>
              <h4 className="text-sm font-black uppercase tracking-widest">Protocol Guard Active</h4>
              <p className="text-[9px] text-muted-foreground font-bold px-4 leading-relaxed uppercase tracking-widest opacity-60">
                Identity and mission manifests are end-to-end secured. Node AM-04 verified.
              </p>
            </div>
          </aside>

          {/* ── Right: Mission Radar ── */}
          <div className="lg:col-span-8 space-y-10 animate-in fade-in slide-in-from-right-4 duration-1000">
            <div className="flex items-center justify-between px-1">
              <div className="flex flex-col gap-1">
                <h3 className="text-3xl font-black uppercase tracking-tighter leading-none">Mission Radar</h3>
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.2em] opacity-60">
                  High-Fidelity Grid Synchronization
                </p>
              </div>
              {agent?.isOnline && (
                <Badge
                  variant="outline"
                  className="h-10 px-5 rounded-xl font-black text-[9px] bg-primary/5 border-primary/20 text-primary uppercase tracking-[0.2em] animate-pulse"
                >
                  <Activity size={14} className="mr-2 animate-pulse" /> Live Dispatch
                </Badge>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {availableRequests.length > 0 ? (
                availableRequests.map((request) => (
                  <div
                    key={request.id}
                    className="bg-card border border-border/50 hover:border-primary/30 transition-all duration-700 rounded-[2.5rem] p-8 shadow-sm hover:shadow-2xl overflow-hidden relative group active:scale-[0.99]"
                  >
                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary to-transparent opacity-20"></div>

                    <div className="flex justify-between items-start mb-10 relative z-10">
                      <div className="flex items-center gap-5">
                        <div className={cn(
                          "size-14 rounded-2xl flex items-center justify-center shadow-inner border transition-all",
                          request.orderType === 'food'
                            ? "bg-orange-500/10 text-orange-500 border-orange-500/20"
                            : "bg-primary/10 text-primary border-primary/20"
                        )}>
                          {request.orderType === 'food' ? <Utensils size={28} /> : <Package size={28} />}
                        </div>
                        <div className="space-y-1">
                          <h3 className="text-xl font-black uppercase tracking-tighter leading-none text-foreground">
                            {request.orderType === 'food' ? 'Food Order' : 'Parcel'}
                          </h3>
                          <p className="text-[10px] font-black text-primary uppercase tracking-widest">
                            ₣{(request.price || request.totalAmount || 0).toLocaleString()}
                          </p>
                        </div>
                      </div>
                      <Badge
                        variant="outline"
                        className="border-primary/20 text-primary bg-primary/5 font-black text-[8px] uppercase tracking-widest h-6 px-2"
                      >
                        {request.orderType.toUpperCase()}
                      </Badge>
                    </div>

                    <div className="space-y-4 mb-10 relative z-10">
                      <div className="flex gap-3 items-start">
                        <div className="size-2 mt-1.5 rounded-full bg-primary shrink-0"></div>
                        <div>
                          <p className="text-[9px] text-muted-foreground font-black uppercase tracking-widest">Pickup Hub</p>
                          <p className="text-sm font-bold uppercase truncate text-foreground">{request.pickupLocation}</p>
                        </div>
                      </div>
                      <div className="flex gap-3 items-start">
                        <div className="size-2 mt-1.5 rounded-full bg-foreground shrink-0"></div>
                        <div>
                          <p className="text-[9px] text-muted-foreground font-black uppercase tracking-widest">Drop Hub</p>
                          <p className="text-sm font-bold uppercase truncate text-foreground">{request.dropoffLocation}</p>
                        </div>
                      </div>
                    </div>

                    {agentLocation && request.pickupCoords && (
                      <div className="flex items-center gap-2 mb-8 px-4 py-3 rounded-xl bg-secondary/50 border border-border/50 relative z-10">
                        <Navigation size={12} className="text-primary shrink-0" />
                        <span className="text-[9px] font-black uppercase tracking-widest text-foreground">
                          {haversineDistance(
                            { latitude: agentLocation.latitude, longitude: agentLocation.longitude },
                            { latitude: request.pickupCoords.lat, longitude: request.pickupCoords.lng },
                          ).toFixed(1)} km from your position
                        </span>
                      </div>
                    )}

                    <div className="flex gap-3 relative z-10">
                      <Button
                        variant="ghost"
                        className="flex-1 h-14 rounded-2xl bg-secondary/50 hover:bg-destructive/10 text-muted-foreground hover:text-destructive font-black uppercase tracking-widest text-[10px] transition-all"
                        onClick={() => setRejectedIds(prev => new Set([...prev, request.id]))}
                      >
                        Decline
                      </Button>
                      <Button
                        className="flex-[2] h-14 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] text-[10px] shadow-xl shadow-primary/30 group/btn overflow-hidden relative"
                        onClick={() => handleAcceptMission(request)}
                      >
                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover/btn:translate-x-full transition-transform duration-700"></div>
                        <span className="relative z-10">Authorize Mission</span>
                        <ArrowRight size={16} className="ml-2 group-hover/btn:translate-x-1 transition-transform relative z-10" />
                      </Button>
                    </div>

                    <div className="absolute -right-4 -bottom-4 size-24 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                  </div>
                ))
              ) : (
                <div className="md:col-span-2 py-32 text-center flex flex-col items-center gap-6 opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[3rem] bg-secondary/10">
                  {agent?.isOnline ? (
                    <>
                      <Activity size={64} className="text-muted-foreground mb-4 animate-pulse" />
                      <div className="space-y-2">
                        <h3 className="text-2xl font-black uppercase tracking-tighter">Radar Scanning</h3>
                        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest max-w-[200px] mx-auto leading-relaxed">
                          Monitoring ecosystem grid for incoming manifests...
                        </p>
                      </div>
                    </>
                  ) : (
                    <>
                      <ShieldAlert size={64} className="text-muted-foreground mb-4" />
                      <div className="space-y-2">
                        <h3 className="text-2xl font-black uppercase tracking-tighter">Radar Offline</h3>
                        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest max-w-[200px] mx-auto leading-relaxed">
                          Activate your status toggle to begin receiving mission manifests.
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        className="rounded-2xl font-black uppercase tracking-widest text-[10px] border-primary/30 text-primary hover:bg-primary hover:text-white transition-all"
                        onClick={() => handleStatusChange(true)}
                      >
                        Go Online
                      </Button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
