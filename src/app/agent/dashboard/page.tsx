
'use client';

import React, { useEffect, useMemo, useState } from 'react';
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
    ArrowRight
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
  const [presenceStopper, setPresenceStopper] = useState<(() => void) | null>(null);

  const agentProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'agents', user.uid);
  }, [firestore, user]);

  const { data: agent, isLoading: isAgentLoading } = useDoc<AgentProfile>(agentProfileRef);

  // 1. Manage RTDB Presence & Sync Location to Firestore
  useEffect(() => {
    if (!rtdb || !firestore || !user || !agent) return;

    if (agent.isOnline && !presenceStopper) {
      const { stop } = startRtdbPresence({ rtdb, firestore, userId: user.uid, role: 'agent' });
      setPresenceStopper(() => stop);
    } else if (!agent.isOnline && presenceStopper) {
      presenceStopper();
      setPresenceStopper(null);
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
      if (presenceStopper) presenceStopper();
    };
  }, [agent?.isOnline, agentLocation, rtdb, firestore, user, agent]);

  // 2. Listen for RTDB Pending Parcels
  useEffect(() => {
    if (!rtdb || !agent?.isOnline) {
      setAllRequests([]);
      return;
    }

    const pendingParcelsRef = ref(rtdb, 'pending_parcels');
    
    // Listen for new requests
    const addListener = onChildAdded(pendingParcelsRef, (snapshot) => {
      const newParcel = { id: snapshot.key, ...snapshot.val() } as DeliveryRequest;
      setAllRequests(prev => [newParcel, ...prev.filter(r => r.id !== newParcel.id)]);
    });

    // Clean up when requests are taken by others or cancelled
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
        if (!agentLocation || !req.pickupCoords) return true; // Show if location unknown

        const distance = haversineDistance(
            { latitude: agentLocation.latitude, longitude: agentLocation.longitude },
            { latitude: req.pickupCoords.lat, longitude: req.pickupCoords.lng }
        );

        return distance <= 20; // 20km search radius
    });
  }, [allRequests, agentLocation, rejectedIds]);

  // Trigger sound when a new request enters the filtered list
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
          // Sync to Agent Doc
          await updateDoc(agentProfileRef, { 
              photoUrl: result.publicUrl,
              updatedAt: serverTimestamp() 
          });
          // Sync to Central Identity
          const userRef = doc(firestore!, 'users', user.uid);
          await updateDoc(userRef, { photoURL: result.publicUrl });
          // Sync to Auth Profile
          await updateProfile(user, { photoURL: result.publicUrl });
          
          toast({ title: "Identity Hub Synced", description: "Your pilot portrait has been updated." });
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
      
      // Remove from RTDB after successful transaction
      await remove(ref(rtdb, `pending_parcels/${request.id}`));
      
      toast({ title: 'Mission Accepted', description: 'Proceed to pickup node.' });
      router.push(`/agent/delivery/${request.id}`);

    } catch (err: any) {
      console.error("Failed to accept parcel:", err);
      toast({ variant: 'destructive', title: 'Sync Failure', description: err.message });
    }
  }

  if (isUserLoading || isAgentLoading) return <LoadingSpinner />;

  if (agent?.currentJobId) {
      return (
          <div className="flex h-screen flex-col items-center justify-center p-8 bg-background-dark text-center gap-6">
              <div className="size-20 rounded-[2.5rem] bg-primary/10 flex items-center justify-center text-primary animate-bounce shadow-2xl shadow-primary/20">
                  <Package size={40} />
              </div>
              <div className="space-y-2">
                <h2 className="text-2xl font-black uppercase tracking-tighter text-white">Active Mission</h2>
                <p className="text-xs text-[#cb9090] font-bold uppercase tracking-widest opacity-60">You have an ongoing delivery node.</p>
              </div>
              <Button onClick={() => router.push(`/agent/delivery/${agent.currentJobId}`)} className="h-16 px-10 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest shadow-xl shadow-primary/30">
                  Return to Manifest
              </Button>
          </div>
      )
  }

  return (
    <div className="flex h-full min-h-screen w-full flex-col bg-background-dark text-white font-display antialiased pb-32">
        <header className="sticky top-0 z-50 bg-background-dark/95 backdrop-blur-xl border-b border-white/5 px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-4">
                <div className="relative group/avatar">
                    <Avatar className="size-12 border-2 border-primary p-0.5 shadow-xl">
                        <AvatarImage src={agent?.photoUrl || PlaceHolderImages.find(p => p.id === 'driver-portrait')?.imageUrl} className="object-cover" />
                        <AvatarFallback className="font-black bg-secondary text-primary">{agent?.firstName[0]}</AvatarFallback>
                    </Avatar>
                    <div className={cn("absolute -bottom-1 -right-1 size-4 rounded-full border-2 border-background-dark shadow-lg", agent?.isOnline ? "bg-green-500" : "bg-slate-500")}></div>
                    <input type="file" id="agent-header-avatar" className="sr-only" onChange={handleAvatarUpload} accept="image/*" disabled={isUploading} />
                    <Label htmlFor="agent-header-avatar" className="absolute inset-0 rounded-full bg-black/40 flex items-center justify-center opacity-0 group-hover/avatar:opacity-100 transition-opacity cursor-pointer">
                        {isUploading ? <Loader2 className="animate-spin size-4" /> : <Camera className="size-4" />}
                    </Label>
                </div>
                <div>
                    <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Logistics Pilot</span>
                    <h1 className="text-xl font-black uppercase tracking-tighter leading-none">{agent?.firstName} {agent?.lastName[0]}.</h1>
                </div>
            </div>
            <Button variant="ghost" size="icon" className="relative size-11 rounded-2xl bg-white/5 hover:bg-white/10 text-white transition-all">
                <Bell size={20} />
                <span className="absolute top-2.5 right-2.5 size-2 bg-primary rounded-full animate-pulse border-2 border-background-dark"></span>
            </Button>
        </header>

        <main className="p-6 space-y-10 max-w-md mx-auto w-full">
            <section className="bg-white/5 rounded-[2rem] p-6 border border-white/10 shadow-inner flex items-center justify-between group">
                <div className="space-y-1">
                    <p className="text-lg font-black uppercase tracking-tighter">{agent?.isOnline ? 'Active on Grid' : 'Offline Mode'}</p>
                    <p className="text-[10px] font-bold text-[#cb9090] uppercase tracking-widest opacity-60">
                        {agent?.isOnline ? 'Scanning 20km radius...' : 'Reconnect to receive missions'}
                    </p>
                </div>
                <Switch checked={agent?.isOnline} onCheckedChange={handleStatusChange} className="data-[state=checked]:bg-primary" />
            </section>

            <section className="space-y-6">
                <div className="flex items-center justify-between px-1">
                    <div className="flex flex-col">
                        <h3 className="text-xl font-black uppercase tracking-tighter">Mission Radar</h3>
                        <p className="text-[9px] font-black text-[#cb9090] uppercase tracking-[0.2em] opacity-60">Real-time Proximity Audits</p>
                    </div>
                    {agent?.isOnline && (
                        <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-green-500/10 border border-green-500/20 text-green-500 text-[8px] font-black uppercase tracking-widest animate-pulse">
                            <Activity size={10} /> Live
                        </div>
                    )}
                </div>

                <div className="space-y-4">
                    {availableRequests.length > 0 ? (
                        availableRequests.map((request) => (
                            <div key={request.id} className="bg-card-dark border border-white/5 hover:border-primary/30 transition-all duration-500 rounded-[2.5rem] p-6 shadow-2xl overflow-hidden relative group animate-in slide-in-from-bottom-4">
                                <div className="flex justify-between items-start mb-6">
                                    <div className="flex items-center gap-4">
                                        <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all shadow-sm">
                                            <Package size={24} />
                                        </div>
                                        <div>
                                            <Badge variant="outline" className="text-[8px] font-black uppercase tracking-widest border-primary/20 text-primary h-5 mb-1.5">₣{request.price.toLocaleString()}</Badge>
                                            <h4 className="text-sm font-black uppercase tracking-tighter text-white">#{request.id.substring(0,8).toUpperCase()}</h4>
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-sm font-black text-white leading-none">
                                            {agentLocation && request.pickupCoords ? 
                                                `${haversineDistance(
                                                    { latitude: agentLocation.latitude, longitude: agentLocation.longitude },
                                                    { latitude: request.pickupCoords.lat, longitude: request.pickupCoords.lng }
                                                ).toFixed(1)} km` 
                                            : 'Near'}
                                        </p>
                                        <p className="text-[8px] font-bold text-[#cb9090] uppercase tracking-widest mt-1">Distance</p>
                                    </div>
                                </div>

                                <div className="space-y-4 mb-8">
                                    <div className="flex items-start gap-4">
                                        <div className="flex flex-col items-center gap-1 pt-1.5">
                                            <div className="size-2 rounded-full bg-primary shadow-[0_0_8px_rgba(242,13,13,0.6)]"></div>
                                            <div className="w-px h-10 border-l border-dashed border-white/20"></div>
                                            <div className="size-2 rounded-full bg-white/20"></div>
                                        </div>
                                        <div className="flex flex-col gap-4">
                                            <div>
                                                <span className="text-[8px] font-black text-primary uppercase tracking-widest">Pickup Node</span>
                                                <p className="text-xs font-bold uppercase truncate max-w-[200px] text-white/80">{request.pickupLocation}</p>
                                            </div>
                                            <div>
                                                <span className="text-[8px] font-black text-white/40 uppercase tracking-widest">Target Hub</span>
                                                <p className="text-xs font-bold uppercase truncate max-w-[200px] text-white/80">{request.dropoffLocation}</p>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="flex gap-3">
                                    <Button variant="ghost" onClick={() => handleReject(request.id)} className="flex-1 h-14 rounded-2xl bg-white/5 hover:bg-destructive/10 text-white/60 hover:text-destructive font-black uppercase tracking-widest text-[10px] border border-white/5 transition-all">
                                        <X size={16} className="mr-2" /> Decline
                                    </Button>
                                    <Button onClick={() => acceptParcel(request)} className="flex-[2] h-14 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/30 transition-all active:scale-95 gap-2 group">
                                        Accept Mission
                                        <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
                                    </Button>
                                </div>
                                <div className="absolute -right-4 -bottom-4 size-24 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                            </div>
                        ))
                    ) : (
                        <div className="py-24 text-center flex flex-col items-center justify-center p-8 border-2 border-dashed border-white/10 rounded-[3rem] bg-white/5 opacity-30 grayscale">
                            <Navigation size={48} className="text-muted-foreground mb-6" />
                            <h3 className="text-xl font-black uppercase tracking-tighter text-white">Radar Passive</h3>
                            <p className="mt-2 text-[10px] font-bold text-[#cb9090] uppercase tracking-widest max-w-[200px] text-center leading-relaxed">
                                {agent?.isOnline ? 'Scanning logistics corridors for incoming manifests...' : 'Go online to synchronize with the mission pool.'}
                            </p>
                        </div>
                    )}
                </div>
            </section>

            <section className="pt-4 grid grid-cols-2 gap-4">
                <div className="p-6 rounded-[2rem] bg-white/5 border border-white/10 shadow-sm flex flex-col gap-1 group hover:border-primary/20 transition-all">
                    <Star className="size-5 text-amber-500 mb-2 fill-current" />
                    <p className="text-2xl font-black tracking-tighter text-white">{agent?.rating || '5.0'}</p>
                    <p className="text-[8px] font-black text-[#cb9090] uppercase tracking-widest">Pilot Score</p>
                </div>
                <div className="p-6 rounded-[2rem] bg-white/5 border border-white/10 shadow-sm flex flex-col gap-1 group hover:border-primary/20 transition-all">
                    <Activity className="size-5 text-primary mb-2" />
                    <p className="text-2xl font-black tracking-tighter text-white">98%</p>
                    <p className="text-[8px] font-black text-[#cb9090] uppercase tracking-widest">Sync Accuracy</p>
                </div>
            </section>
        </main>

        <div className="fixed bottom-24 left-0 right-0 flex justify-center pointer-events-none px-6">
            <div className="bg-primary/10 backdrop-blur-xl border border-primary/20 rounded-full px-6 py-2 pointer-events-auto flex items-center gap-3 shadow-2xl">
                <div className="size-2 rounded-full bg-primary animate-pulse"></div>
                <span className="text-[9px] font-black uppercase tracking-[0.3em] text-primary">AM-04 Core Synchronized</span>
            </div>
        </div>
    </div>
  );
}
