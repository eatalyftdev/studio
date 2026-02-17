'use client';

import React, { useEffect, useMemo, useState, useRef } from 'react';
import { collection, query, where, orderBy, limit, doc, runTransaction, getDoc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { useFirestore, useUser, useDoc, useMemoFirebase, useFirebaseApp } from '@/firebase';
import { getDatabase, ref, onChildAdded, onChildRemoved, off, remove, set, onValue } from 'firebase/database';
import { startRtdbPresence } from '@/lib/presence-rtdb';
import LoadingSpinner from '@/components/loading-spinner';
import { useToast } from '@/hooks/use-toast';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/navigation';
import { playNotificationSound } from '@/lib/sound';
import { useGeolocation } from '@/hooks/use-geolocation';
import { haversineDistance, cn } from '@/lib/utils';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { 
    Bell, 
    Power, 
    Star, 
    MapPin, 
    Package, 
    ChevronRight, 
    ShieldCheck, 
    X, 
    Check, 
    Navigation,
    Clock,
    Activity,
    AlertCircle,
    Camera,
    Loader2,
    ArrowRight,
    TrendingUp,
    Zap,
    CircleDot
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import Link from 'next/link';
import { useS3Upload } from '@/hooks/use-s3-upload';
import { Label } from '@/components/ui/label';
import { updateProfile } from 'firebase/auth';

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
    userName?: string;
    userPhoto?: string;
    status: 'requested' | 'pickup' | 'in_transit' | 'delivered' | 'cancelled' | 'assigned';
    orderType: 'parcel' | 'food';
    pickupCoords?: { lat: number; lng: number };
    createdAt: any;
}

export default function AgentDashboardPage() {
  const firestore = useFirestore();
  const firebaseApp = useFirebaseApp();
  const rtdb = firebaseApp ? getDatabase(firebaseApp) : null;
  const { user, isUserLoading } = useUser();
  const { toast } = useToast();
  const router = useRouter();
  const { location: agentLocation } = useGeolocation();
  const { uploadFile, isUploading } = useS3Upload();

  const [allRequests, setAllRequests] = useState<DeliveryRequest[]>([]);
  const [rejectedIds, setRejectedIds] = useState<Set<string>>(new Set());
  const presenceStopperRef = useRef<(() => void) | null>(null);

  const agentProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'agents', user.uid);
  }, [firestore, user]);

  const { data: agent, isLoading: isAgentLoading } = useDoc<AgentProfile>(agentProfileRef);

  // 1. Manage RTDB Presence & Sync Location to Firestore
  useEffect(() => {
    if (!rtdb || !firestore || !user || !agent) return;

    if (agent.isOnline) {
      if (!presenceStopperRef.current) {
        const { stop } = startRtdbPresence({ rtdb, firestore, userId: user.uid, role: 'agent' });
        presenceStopperRef.current = stop;
      }
    } else {
      if (presenceStopperRef.current) {
        presenceStopperRef.current();
        presenceStopperRef.current = null;
      }
    }
    
    // Sync current location to agent's Firestore doc for auto-assign logic
    if (agent.isOnline && agentLocation && agentProfileRef) {
        updateDoc(agentProfileRef, {
            currentLocation: {
                latitude: agentLocation.latitude,
                longitude: agentLocation.longitude
            },
            lastSeen: serverTimestamp()
        }).catch(console.error);
    }

    return () => {
      // Clean up handled in unmount via presenceStopperRef
    };
  }, [agent?.isOnline, agentLocation, rtdb, firestore, user]);

  // 2. Listen for RTDB Pending Parcels
  useEffect(() => {
    if (!rtdb || !agent?.isOnline) {
      setAllRequests([]);
      return;
    }

    const pendingParcelsRef = ref(rtdb, 'pending_parcels');
    
    const addListener = onChildAdded(pendingParcelsRef, (snapshot) => {
      const newParcel = { id: snapshot.key, ...snapshot.val() } as DeliveryRequest;
      setAllRequests(prev => [newParcel, ...prev.filter(r => r.id !== newParcel.id)]);
    });

    const removeListener = onChildRemoved(pendingParcelsRef, (snapshot) => {
        setAllRequests(prev => prev.filter(r => r.id !== snapshot.key));
    });

    return () => {
      off(pendingParcelsRef, 'child_added', addListener);
      off(pendingParcelsRef, 'child_removed', removeListener);
    };
  }, [rtdb, agent?.isOnline]);

  // 3. Filter Requests by Proximity (20km) and Rejection
  const availableRequests = useMemo(() => {
    return allRequests.filter(req => {
        if (rejectedIds.has(req.id)) return false;
        if (!agentLocation || !req.pickupCoords) return true;

        const distance = haversineDistance(
            { latitude: agentLocation.latitude, longitude: agentLocation.longitude },
            { latitude: req.pickupCoords.lat, longitude: req.pickupCoords.lng }
        );

        return distance <= 20; 
    });
  }, [allRequests, agentLocation, rejectedIds]);

  useEffect(() => {
      if (availableRequests.length > 0) {
          playNotificationSound();
      }
  }, [availableRequests.length]);

  const handleStatusChange = (isOnline: boolean) => {
    if (!agentProfileRef) return;
    const availability = isOnline ? 'available' : 'offline';
    updateDoc(agentProfileRef, { isOnline, availability, lastSeen: serverTimestamp() })
        .then(() => toast({ title: `Status: ${availability.toUpperCase()}` }))
        .catch(e => toast({ variant: 'destructive', title: 'Status Error', description: e.message }));
  };

  const handleReject = (id: string) => {
      setRejectedIds(prev => new Set(prev).add(id));
      toast({ title: "Request Dismissed" });
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file || !user || !agentProfileRef) return;

      const result = await uploadFile(file, 'agents');
      if (result) {
          await updateDoc(agentProfileRef, { 
              photoUrl: result.publicUrl,
              updatedAt: serverTimestamp() 
          });
          const userRef = doc(firestore!, 'users', user.uid);
          await updateDoc(userRef, { photoURL: result.publicUrl });
          await updateProfile(user, { photoURL: result.publicUrl });
          toast({ title: "Identity Hub Synced" });
      }
  };

  async function acceptParcel(request: DeliveryRequest) {
    if (!firestore || !user || !agentProfileRef || !rtdb) return;

    try {
      await runTransaction(firestore, async (tx) => {
        const parcelRef = doc(firestore, 'parcels', request.id);
        const parcelSnap = await tx.get(parcelRef);
        const agentSnap = await tx.get(agentProfileRef);

        if (!parcelSnap.exists()) throw new Error('Mission node expired.');
        const parcelData = parcelSnap.data();
        if (parcelData.status !== 'requested') throw new Error('Mission already claimed.');

        const agentData = agentSnap.data();
        if (!agentData || agentData.availability !== 'available') {
            throw new Error('You are currently on another mission.');
        }

        tx.update(parcelRef, {
          status: 'assigned',
          agentId: user.uid,
          assignedBy: 'agent',
          assignedAt: serverTimestamp(),
          publicToAgents: false,
        });

        tx.update(agentProfileRef, {
          availability: 'busy',
          currentJobId: request.id,
          lastSeen: serverTimestamp(),
        });
      });
      
      await remove(ref(rtdb, `pending_parcels/${request.id}`));
      toast({ title: 'Mission Accepted', description: 'Proceed to pickup node.' });
      router.push(`/agent/delivery/${request.id}`);

    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Sync Failure', description: err.message });
    }
  }

  if (isUserLoading || isAgentLoading) return <LoadingSpinner />;

  if (agent?.currentJobId) {
      return (
          <div className="flex h-screen flex-col items-center justify-center p-8 bg-background-dark text-center gap-10 animate-in fade-in duration-1000">
              <div className="relative">
                  <div className="absolute inset-0 bg-primary/20 rounded-[2.5rem] blur-3xl animate-pulse"></div>
                  <div className="relative size-24 rounded-[2.2rem] bg-primary/10 flex items-center justify-center text-primary border-2 border-primary/20 shadow-2xl">
                    <Package size={48} className="animate-bounce" />
                  </div>
              </div>
              <div className="space-y-3">
                <h2 className="text-3xl font-black uppercase tracking-tighter text-white">Mission Active</h2>
                <p className="text-xs text-[#cb9090] font-bold uppercase tracking-[0.3em] opacity-60">Logistics terminal locked.</p>
              </div>
              <Button onClick={() => router.push(`/agent/delivery/${agent.currentJobId}`)} className="h-16 px-12 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] shadow-2xl shadow-primary/30 active:scale-[0.98] transition-all">
                  Return to Manifest
              </Button>
          </div>
      )
  }

  return (
    <div className="flex min-h-screen w-full flex-col bg-background-dark text-white font-display antialiased transition-all duration-1000">
        
        {/* Responsive Global Header */}
        <header className="sticky top-0 z-50 bg-background-dark/95 backdrop-blur-xl border-b border-white/5 px-6 md:px-10 py-4">
            <div className="max-w-7xl mx-auto flex items-center justify-between">
                <div className="flex items-center gap-5">
                    <div className="relative group/avatar cursor-pointer">
                        <div className="absolute inset-0 bg-primary/20 blur-xl rounded-full opacity-0 group-hover/avatar:opacity-100 transition-opacity"></div>
                        <Avatar className="size-14 border-2 border-primary p-0.5 shadow-2xl relative z-10 transition-transform active:scale-95">
                            <AvatarImage src={agent?.photoUrl || PlaceHolderImages.find(p => p.id === 'driver-portrait')?.imageUrl} className="object-cover" />
                            <AvatarFallback className="font-black bg-secondary text-primary">{agent?.firstName[0]}</AvatarFallback>
                        </Avatar>
                        <div className={cn("absolute -bottom-1 -right-1 size-4.5 rounded-full border-2 border-background-dark shadow-lg z-20", agent?.isOnline ? "bg-green-500" : "bg-slate-500")}></div>
                        <input type="file" id="agent-avatar-sync" className="sr-only" onChange={handleAvatarUpload} accept="image/*" disabled={isUploading} />
                        <Label htmlFor="agent-avatar-sync" className="absolute inset-0 rounded-full bg-black/40 flex items-center justify-center opacity-0 group-hover/avatar:opacity-100 transition-opacity cursor-pointer z-30">
                            {isUploading ? <Loader2 className="animate-spin size-4" /> : <Camera className="size-4" />}
                        </Label>
                    </div>
                    <div className="flex flex-col">
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.3em]">Fleet Terminal</span>
                        <h1 className="text-xl md:text-2xl font-black uppercase tracking-tighter leading-none">{agent?.firstName} {agent?.lastName}</h1>
                    </div>
                </div>

                <div className="flex items-center gap-4">
                    <div className="hidden md:flex items-center gap-3 bg-white/5 px-5 py-2.5 rounded-2xl border border-white/10 shadow-inner">
                        <span className="text-[10px] font-black uppercase tracking-[0.2em]">{agent?.isOnline ? 'Online' : 'Offline'}</span>
                        <Switch checked={agent?.isOnline} onCheckedChange={handleStatusChange} className="data-[state=checked]:bg-primary" />
                    </div>
                    <Button variant="ghost" size="icon" className="relative size-12 rounded-2xl bg-white/5 hover:bg-white/10 text-white transition-all border border-white/5">
                        <Bell size={24} />
                        <span className="absolute top-3 right-3 size-2.5 bg-primary rounded-full animate-pulse border-2 border-background-dark shadow-[0_0_8px_rgba(242,13,13,0.6)]"></span>
                    </Button>
                </div>
            </div>
        </header>

        <main className="max-w-7xl mx-auto w-full p-6 md:p-10 lg:p-12 space-y-12 pb-40">
            
            {/* Command Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
                
                {/* Status & Analytics Pane */}
                <div className="lg:col-span-4 space-y-8 animate-in fade-in slide-in-from-left-4 duration-1000">
                    <section className="bg-white/5 rounded-[2.5rem] p-8 border border-white/10 shadow-inner flex flex-col gap-8">
                        <div className="flex items-center justify-between">
                            <div className="space-y-1">
                                <p className="text-2xl font-black uppercase tracking-tighter">{agent?.isOnline ? 'Broadcasting' : 'Signal Passive'}</p>
                                <p className="text-[10px] font-bold text-[#cb9090] uppercase tracking-widest opacity-60">
                                    {agent?.isOnline ? 'Scanning for mission manifests...' : 'Go online to synchronize node'}
                                </p>
                            </div>
                            <Switch checked={agent?.isOnline} onCheckedChange={handleStatusChange} className="data-[state=checked]:bg-primary lg:hidden" />
                        </div>
                        
                        <div className="grid grid-cols-2 gap-4">
                            <div className="p-6 rounded-[2rem] bg-white/5 border border-white/10 flex flex-col gap-1 group hover:border-primary/30 transition-all active:scale-[0.98]">
                                <Star className="size-5 text-amber-500 mb-2 fill-current" />
                                <p className="text-3xl font-black tracking-tighter">{agent?.rating?.toFixed(1) || '5.0'}</p>
                                <p className="text-[9px] font-black text-[#cb9090] uppercase tracking-widest opacity-60">Pilot Score</p>
                            </div>
                            <div className="p-6 rounded-[2rem] bg-white/5 border border-white/10 flex flex-col gap-1 group hover:border-primary/30 transition-all active:scale-[0.98]">
                                <TrendingUp className="size-5 text-primary mb-2" />
                                <p className="text-3xl font-black tracking-tighter">98%</p>
                                <p className="text-[9px] font-black text-[#cb9090] uppercase tracking-widest opacity-60">Efficiency</p>
                            </div>
                        </div>

                        <div className="p-6 rounded-[2rem] bg-primary text-white shadow-2xl shadow-primary/20 relative overflow-hidden group">
                            <div className="relative z-10 space-y-4">
                                <div className="flex justify-between items-start">
                                    <div className="size-10 rounded-xl bg-white/20 flex items-center justify-center"><Zap size={20}/></div>
                                    <Badge className="bg-white/20 text-white border-none font-black text-[8px] uppercase px-2 h-5">AM-04 NODE</Badge>
                                </div>
                                <div className="space-y-1">
                                    <span className="text-[9px] font-black uppercase tracking-[0.3em] opacity-60">Wallet Intelligence</span>
                                    <h3 className="text-3xl font-black tracking-tighter leading-none">₣ 12,450.00</h3>
                                </div>
                                <Button className="w-full h-12 rounded-xl bg-white text-primary font-black uppercase tracking-widest text-[9px] shadow-xl hover:scale-[0.98] transition-all">
                                    Execute Payout
                                </Button>
                            </div>
                            <ShieldCheck className="absolute -right-4 -bottom-4 size-24 opacity-10 rotate-12 transition-transform group-hover:rotate-0" />
                        </div>
                    </section>

                    <div className="hidden lg:block p-8 rounded-[3rem] bg-white/5 border border-white/10 text-center space-y-6 shadow-inner">
                        <div className="size-16 rounded-3xl bg-background-dark mx-auto flex items-center justify-center border border-white/5 shadow-2xl">
                            <ShieldCheck className="size-10 text-primary" />
                        </div>
                        <div className="space-y-2">
                            <h4 className="text-lg font-black uppercase tracking-tighter">Protocol Shield Active</h4>
                            <p className="text-[10px] text-[#cb9090] font-medium px-4 leading-relaxed uppercase tracking-widest opacity-60">
                                Logistics data is end-to-end synchronized with the Eatalyft national grid. Node AM-04 operational.
                            </p>
                        </div>
                    </div>
                </div>

                {/* Mission Radar Pane */}
                <div className="lg:col-span-8 space-y-8 animate-in fade-in slide-in-from-right-4 duration-1000">
                    <div className="flex items-center justify-between px-1">
                        <div className="flex flex-col">
                            <h3 className="text-3xl font-black uppercase tracking-tighter">Mission Radar</h3>
                            <p className="text-[10px] font-black text-[#cb9090] uppercase tracking-[0.2em] opacity-60">Real-time Logistics Corridors</p>
                        </div>
                        {agent?.isOnline && (
                            <Badge variant="outline" className="h-10 px-5 rounded-xl font-black text-[10px] bg-green-500/5 border-green-500/20 text-green-500 uppercase tracking-[0.2em] animate-pulse">
                                <Activity className="size-3.5 mr-2" /> Live Grid Sync
                            </Badge>
                        )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {availableRequests.length > 0 ? (
                            availableRequests.map((request) => (
                                <div key={request.id} className="bg-card-dark border border-white/5 hover:border-primary/30 transition-all duration-700 rounded-[2.5rem] p-8 shadow-2xl overflow-hidden relative group active:scale-[0.99] animate-in zoom-in-95">
                                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary to-transparent opacity-20"></div>
                                    
                                    <div className="flex justify-between items-start mb-10 relative z-10">
                                        <div className="flex items-center gap-5">
                                            <div className="size-16 rounded-3xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all duration-700 shadow-sm border border-white/5">
                                                <Package size={32} />
                                            </div>
                                            <div>
                                                <Badge className="bg-primary/90 text-white border-none font-black text-[9px] uppercase px-2 h-5 tracking-widest mb-2 shadow-lg shadow-primary/20">₣{request.price.toLocaleString()}</Badge>
                                                <h4 className="text-sm font-black uppercase tracking-[0.2em] text-white/40">#{request.id.substring(0,8).toUpperCase()}</h4>
                                            </div>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-2xl font-black text-white tracking-tighter leading-none">
                                                {agentLocation && request.pickupCoords ? 
                                                    `${haversineDistance(
                                                        { latitude: agentLocation.latitude, longitude: agentLocation.longitude },
                                                        { latitude: request.pickupCoords.lat, longitude: request.pickupCoords.lng }
                                                    ).toFixed(1)}km` 
                                                : '--'}
                                            </p>
                                            <p className="text-[9px] font-black text-[#cb9090] uppercase tracking-widest mt-2 opacity-60">Proximity</p>
                                        </div>
                                    </div>

                                    <div className="space-y-10 mb-12 relative pl-2">
                                        <div className="absolute left-[11px] top-3 bottom-3 w-px border-l-2 border-dashed border-white/10"></div>
                                        <div className="flex gap-6 items-center relative z-10">
                                            <div className="size-3 rounded-full bg-primary ring-4 ring-background-dark shadow-neon"></div>
                                            <div className="flex-1 min-w-0">
                                                <span className="text-[9px] font-black uppercase text-primary tracking-widest block mb-1">Pickup Hub</span>
                                                <p className="text-sm font-bold uppercase truncate pr-4 text-white/80">{request.pickupLocation}</p>
                                            </div>
                                        </div>
                                        <div className="flex gap-6 items-center relative z-10">
                                            <div className="size-3 rounded-none rotate-45 bg-white ring-4 ring-background-dark shadow-xl"></div>
                                            <div className="flex-1 min-w-0">
                                                <span className="text-[9px] font-black uppercase text-white/40 tracking-widest block mb-1">Destination Node</span>
                                                <p className="text-sm font-bold uppercase truncate pr-4 text-white/80">{request.dropoffLocation}</p>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex gap-4 relative z-10">
                                        <Button variant="ghost" onClick={() => handleReject(request.id)} className="flex-1 h-16 rounded-2xl bg-white/5 hover:bg-destructive/10 text-white/60 hover:text-destructive font-black uppercase tracking-widest text-[11px] border border-white/5 transition-all">Decline</Button>
                                        <Button onClick={() => acceptParcel(request)} className="flex-[2] h-16 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] text-[11px] shadow-2xl shadow-primary/40 group overflow-hidden relative">
                                            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                                            <span className="relative z-10">Accept Mission</span>
                                            <ArrowRight size={18} className="ml-2 group-hover:translate-x-1 transition-transform relative z-10" />
                                        </Button>
                                    </div>
                                    <div className="absolute -right-6 -bottom-6 size-32 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                                </div>
                            ))
                        ) : (
                            <div className="col-span-full py-40 text-center flex flex-col items-center justify-center p-10 border-2 border-dashed border-white/10 rounded-[3.5rem] bg-white/5 opacity-30 grayscale group hover:opacity-50 transition-all duration-700">
                                <div className="relative mb-8">
                                    <CircleDot className="size-16 text-muted-foreground animate-ping absolute inset-0 opacity-20" />
                                    <Navigation size={64} className="text-muted-foreground relative z-10" />
                                </div>
                                <div className="space-y-2">
                                    <h3 className="text-3xl font-black uppercase tracking-tighter text-white">Radar Passive</h3>
                                    <p className="text-xs font-bold text-[#cb9090] uppercase tracking-widest max-w-[280px] mx-auto leading-relaxed">
                                        {agent?.isOnline ? 'Scanning global logistics corridors for incoming manifests...' : 'Go online to synchronize with the mission pool.'}
                                    </p>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </main>

        {/* Global Nav failsafe for mobile - Desktop uses sidebar */}
        <div className="fixed bottom-24 left-0 right-0 flex justify-center pointer-events-none px-6 z-[60]">
            <div className="bg-primary/10 backdrop-blur-xl border border-primary/20 rounded-full px-6 py-2 pointer-events-auto flex items-center gap-3 shadow-2xl shadow-black/50">
                <div className="size-2 rounded-full bg-primary animate-pulse"></div>
                <span className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">AM-04 Core Synchronized</span>
            </div>
        </div>
    </div>
  );
}

