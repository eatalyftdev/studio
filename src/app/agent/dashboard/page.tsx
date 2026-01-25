'use client';
/**
 * Agent dashboard: uses canonical fields and RTDB presence.
 * - agent can accept parcels via transaction-safe flow
 */

import React, { useEffect, useMemo } from 'react';
import { collection, query, where, orderBy, limit, doc, runTransaction } from 'firebase/firestore';
import { useFirestore, useUser, useDoc, useCollection, useMemoFirebase, useFirebaseApp } from '@/firebase';
import { getDatabase } from 'firebase/database';
import { startRtdbPresence } from '@/lib/presence-rtdb';
import LoadingSpinner from '@/components/loading-spinner';
import { useToast } from '@/hooks/use-toast';
<<<<<<< HEAD
import Link from 'next/link';
import { format, subDays, isToday } from 'date-fns';
import {
  ChartContainer,
} from '@/components/ui/chart';
import { sendRideAcceptedNotification } from '@/ai/flows/ride-status-flow';
import { Order } from '@/lib/types';
import { VerifiedBadge } from '@/components/ui/verified-badge';
import { autoAssignParcel } from '@/ai/flows/auto-assign-flow';


const agentPortrait = PlaceHolderImages.find(p => p.id === 'driver-portrait');
const pizzaImage = PlaceHolderImages.find(p => p.id === 'item-3b');
const mapImage = PlaceHolderImages.find(p => p.id === 'map-background');


type AgentProfile = {
  id: string;
  firstName: string;
  isVerified: boolean;
  isOnline: boolean;
  availability: 'available' | 'busy' | 'offline';
  rating: number;
  photoUrl?: string;
  activeParcelId?: string;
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
    agentId?: string | null;
    createdAt: {
        toDate: () => Date;
    };
}

=======
>>>>>>> f76d84822213b86ed791e882590c5e719ac232ea

export default function AgentDashboardPage() {
  const firestore = useFirestore();
  const firebaseApp = useFirebaseApp();
  const rtdb = firebaseApp ? getDatabase(firebaseApp) : null;
  const { user, isUserLoading } = useUser();
  const { toast } = useToast();

  const agentProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'agents', user.uid);
  }, [firestore, user]);

<<<<<<< HEAD
    // This query finds parcels that are OPEN for anyone to take
    const parcelRequestsQuery = useMemoFirebase(() => {
        if (!firestore || !agent?.isOnline || agent?.availability !== 'available') return null;
        return query(
            collection(firestore, 'parcels'),
            where('publicToAgents', '==', true), 
            orderBy('createdAt', 'desc'),
            limit(10)
        );
    }, [firestore, agent?.isOnline, agent?.availability]);
=======
  const { data: agent, isLoading: isAgentLoading } = useDoc(agentProfileRef);
>>>>>>> f76d84822213b86ed791e882590c5e719ac232ea

  const parcelRequestsQuery = useMemoFirebase(() => {
    if (!firestore || !agent) return null;
    const isOnlineCanonical = agent.status === 'online';
    const isAvailableLegacy = agent.isAvailable === true || agent.availability === 'online';
    if (!isOnlineCanonical || !isAvailableLegacy) return null;
    return query(collection(firestore, 'parcels'), where('publicToAgents', '==', true), orderBy('createdAt', 'desc'), limit(10));
  }, [firestore, agent?.status, agent?.isAvailable, agent?.availability]);

  const { data: parcelRequests } = useCollection(parcelRequestsQuery);

  useEffect(() => {
    if (!rtdb || !firestore || !user || !agent) return;
    const { stop } = startRtdbPresence({ rtdb, firestore, userId: user.uid, role: 'agent' });
    return () => stop();
  }, [rtdb, firestore, user, agent]);

  async function acceptParcel(request: any) {
    if (!firestore || !user || !agentProfileRef) return;
    const parcelRef = doc(firestore, 'parcels', request.id);
    try {
      await runTransaction(firestore, async (tx) => {
        const parcelSnap = await tx.get(parcelRef);
        const agentSnap = await tx.get(agentProfileRef);

        if (!parcelSnap.exists()) throw new Error('Parcel not found');
        const parcelData = parcelSnap.data();
        if (parcelData.status !== 'requested') throw new Error('Parcel not available');

        const agentData = agentSnap.data();
        const isAvailable = agentData && (agentData.status === 'online' || agentData.isAvailable === true || agentData.availability === 'online');
        if (!isAvailable) throw new Error('Agent no longer available');

<<<<<<< HEAD
                if (!firestore) return;

                const detailedRequests = await Promise.all(unassignedParcels.map(async (request) => {
                    const userDocRef = doc(firestore, 'users', request.userId);
                    const userDoc = await getDoc(userDocRef);
                    if(userDoc.exists()){
                         const userData = userDoc.data();
                        return { ...request, orderType: 'parcel' as const, userName: userData.firstName };
                    }
                    return { ...request, orderType: 'parcel' as const };
                }));

                setIncomingRequests(detailedRequests);
            } else {
                setIncomingRequests([]);
            }
        };
        fetchRequestDetails();
    }, [parcelRequests, firestore, incomingRequests.length]);


    const { todaysEarnings, todaysTrips } = useMemo(() => {
        if (!deliveredOrders && !deliveredParcels) return { todaysEarnings: 0, todaysTrips: 0 };
        
        const todaysDeliveredOrders = deliveredOrders?.filter(order => order.createdAt && isToday(order.createdAt.toDate())) || [];
        const todaysDeliveredParcels = deliveredParcels?.filter(parcel => parcel.createdAt && isToday(parcel.createdAt.toDate())) || [];
        
        const orderEarnings = todaysDeliveredOrders.reduce((total, order) => total + order.totalAmount, 0);
        const parcelEarnings = todaysDeliveredParcels.reduce((total, parcel) => total + parcel.price, 0);

        const trips = todaysDeliveredOrders.length + todaysDeliveredParcels.length;

        return {
            todaysEarnings: orderEarnings + parcelEarnings,
            todaysTrips: trips
        };
    }, [deliveredOrders, deliveredParcels]);

    useEffect(() => {
        if (isUserLoading) return;
        if (!user) {
            router.replace('/login');
            return;
        }

        const checkRoleAndRedirect = async () => {
            if (!firestore) return;
            const agentDoc = await getDoc(doc(firestore, 'agents', user.uid));
            if (agentDoc.exists()) {
                setIsAgent(true);
            } else {
                setIsAgent(false);
                 // This check is in the layout now, but as a fallback
                router.replace('/dashboard');
            }
        };
        checkRoleAndRedirect();

    }, [user, isUserLoading, firestore, router]);

    const handleStatusChange = (isOnline: boolean) => {
        if (!agentProfileRef) return;
        const availability = isOnline ? 'available' : 'offline';
        if (isOnline) {
            onlineSoundRef.current?.play().catch(e => console.error("Audio play failed:", e));
        } else {
            offlineSoundRef.current?.play().catch(e => console.error("Audio play failed:", e));
        }
        setDocumentNonBlocking(agentProfileRef, { isOnline, availability, lastSeen: serverTimestamp() }, { merge: true });
        toast({
            title: `You are now ${availability}`,
=======
        tx.update(parcelRef, {
          status: 'assigned',
          agentId: user.uid,
          assignedBy: 'agent',
          assignedAt: new Date(),
          publicToAgents: false,
>>>>>>> f76d84822213b86ed791e882590c5e719ac232ea
        });

        tx.update(agentProfileRef, {
          status: 'busy',
          isAvailable: false,
          availability: 'busy',
          currentJobId: request.id,
          lastSeen: new Date(),
        });
      });

      toast({ title: 'Parcel accepted', description: 'You have accepted the parcel.' });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Could not accept parcel', description: err?.message || String(err) });
    }
  }

  if (isUserLoading || isAgentLoading) return <LoadingSpinner />;

  return (
    <div>
      {parcelRequests && parcelRequests.length > 0 ? (
        <div>
          <h3>Available Parcels</h3>
          <pre>{JSON.stringify(parcelRequests[0], null, 2)}</pre>
          <button onClick={() => acceptParcel(parcelRequests[0])}>Accept Parcel</button>
        </div>
<<<<<<< HEAD
        <Link href="/notifications" className="flex items-center justify-center size-10 rounded-full bg-surface-dark/50 hover:bg-surface-highlight transition-colors text-white relative">
            <Bell className="text-[22px]" />
            {incomingRequests.length > 0 && <span className="absolute top-2 right-2.5 size-2 bg-primary rounded-full"></span>}
        </Link>
      </header>

      <main className="flex-1 space-y-2">
        <div className="px-5 py-2">
            <div className="flex items-center justify-between gap-4 rounded-xl border border-white/5 bg-surface-dark p-4 shadow-lg">
                <div className="flex flex-col">
                    <p className="text-white text-base font-bold">{agent.isOnline ? 'Go Offline' : 'Go Online'}</p>
                    <p className="text-white/50 text-xs font-normal">You are currently {agent.isOnline ? 'online' : 'offline'}</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                    <input checked={agent.isOnline} onChange={(e) => handleStatusChange(e.target.checked)} className="sr-only peer" type="checkbox" value=""/>
                    <div className="w-12 h-7 bg-surface-highlight peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-primary"></div>
                </label>
            </div>
        </div>
        
        {activeDelivery ? (
            <div className="px-5 py-4">
                <div className="bg-primary/10 rounded-xl p-4 border border-primary/20 shadow-lg shadow-primary/10">
                    <h3 className="text-sm font-bold text-primary uppercase tracking-wider mb-2">Active Delivery</h3>
                    <p className="text-white font-medium">You have an assigned delivery. Tap to view details and start the delivery process.</p>
                    <Button onClick={() => router.push(`/agent/delivery/${activeDelivery.id}`)} className="w-full mt-4">
                        View Delivery
                    </Button>
                </div>
            </div>
        ) : (
        <>
            <div className="px-5 py-4">
                <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary to-[#8f0606] p-6 shadow-xl shadow-primary/20">
                    <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10 blur-3xl"></div>
                    <div className="relative z-10 flex flex-col gap-1">
                        <div className="flex items-start justify-between">
                            <p className="text-white/80 text-sm font-medium">Today's Earnings</p>
                            <div className="flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 backdrop-blur-md">
                                <TrendingUp className="text-[14px] text-green-300" />
                                <span className="text-xs font-bold text-white">+12%</span>
                            </div>
                        </div>
                        <div className="flex items-baseline gap-1 mt-2">
                            <h1 className="text-4xl font-bold text-white tracking-tight">₣{todaysEarnings.toFixed(2)}</h1>
                        </div>
                        <div className="mt-4 h-1 w-full rounded-full bg-black/20 overflow-hidden">
                            <div className="h-full w-3/4 rounded-full bg-white/90 shadow-[0_0_10px_rgba(255,255,255,0.5)]"></div>
                        </div>
                        <p className="mt-2 text-xs text-white/60">Goal: ₣20,000.00</p>
                    </div>
                </div>
            </div>

            <div className="px-5 pt-2 pb-4">
                <div className="flex items-center justify-between mb-3">
                    <h3 className="text-lg font-bold">Daily Metrics</h3>
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-2 rounded-xl bg-surface-dark p-4 border border-white/5">
                        <div className="flex items-center gap-2 text-white/50">
                            <Package className="text-[20px]" />
                            <span className="text-xs font-medium uppercase tracking-wider">Trips</span>
                        </div>
                        <p className="text-xl font-bold">{todaysTrips}</p>
                    </div>
                    <div className="flex flex-col gap-2 rounded-xl bg-surface-dark p-4 border border-white/5">
                        <div className="flex items-center gap-2 text-white/50">
                            <Hourglass className="text-[20px]" />
                            <span className="text-xs font-medium uppercase tracking-wider">Hours</span>
                        </div>
                        <p className="text-xl font-bold">4.5h</p>
                    </div>
                    <div className="flex flex-col gap-2 rounded-xl bg-surface-dark p-4 border border-white/5">
                        <div className="flex items-center gap-2 text-white/50">
                            <Star className="text-[20px]" />
                            <span className="text-xs font-medium uppercase tracking-wider">Rating</span>
                        </div>
                        <p className="text-xl font-bold flex items-center gap-1">{agent.rating.toFixed(1)} <span className="text-yellow-500 text-sm">★</span></p>
                    </div>
                    <div className="flex flex-col gap-2 rounded-xl bg-surface-dark p-4 border border-white/5">
                        <div className="flex items-center gap-2 text-white/50">
                            <Bolt className="text-[20px]" />
                            <span className="text-xs font-medium uppercase tracking-wider">Energy</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <p className="text-xl font-bold">82%</p>
                            <div className="h-2 w-8 rounded-full bg-surface-highlight overflow-hidden">
                                <div className="h-full w-[82%] bg-green-500"></div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <div className="px-5 py-2">
                <div className="flex items-center justify-between mb-3 px-1">
                    <h3 className="text-lg font-bold">New Requests</h3>
                    {incomingRequests.length > 0 && <span className="bg-primary/20 text-primary text-xs font-bold px-2 py-1 rounded-full">{incomingRequests.length} New</span>}
                </div>
                {incomingRequests.length > 0 ? (
                    <div className="flex flex-col gap-3">
                        {incomingRequests.map((request) => (
                            <div key={request.id} className="bg-surface-dark rounded-xl p-4 border border-white/5 relative overflow-hidden">
                                <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary"></div>
                                <div className="flex justify-between items-start mb-4 pl-2">
                                    <div className="flex items-center gap-3">
                                        <div className="size-12 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                                            {request.orderType === 'parcel' ? <Package/> : <Utensils />}
                                        </div>
                                        <div>
                                            <h4 className="font-bold capitalize">{request.orderType} Delivery</h4>
                                            <div className="flex items-center gap-2 mt-0.5">
                                                <span className="text-xs text-white/50 flex items-center gap-1"><Map className="text-[12px]" /> {request.pickupLocation.split(',')[0]}</span>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-xl font-bold text-white">₣{request.price.toFixed(2)}</p>
                                        <p className="text-[10px] text-white/40 uppercase font-bold tracking-wider">Est. Earnings</p>
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 gap-3 pl-2">
                                    <Button onClick={() => handleDeclineRequest(request.id)} variant="outline" className="py-2.5 rounded-lg border-white/10 text-white/60 font-medium text-sm hover:bg-white/5 transition-colors">Decline</Button>
                                    <Button onClick={() => handleAcceptRequest(request)} className="py-2.5 rounded-lg bg-primary text-white font-bold text-sm hover:bg-red-600 shadow-lg shadow-primary/20 transition-colors">Accept</Button>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="text-center text-white/40 py-10 bg-surface-dark rounded-xl border border-white/5">No new requests</div>
                )}
            </div>
        </>
        )}
      </main>

=======
      ) : (
        <div>No parcels available</div>
      )}
>>>>>>> f76d84822213b86ed791e882590c5e719ac232ea
    </div>
  );
}

    