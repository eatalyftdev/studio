'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useUser, useFirestore } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import InvoiceView, { type InvoiceData, type InvoiceItem } from '@/components/invoice-view';
import BusTicketView from '@/components/bus-ticket-view';
import { Button } from '@/components/ui/button';
import { History } from 'lucide-react';
import { useAdmin } from '@/hooks/use-admin';
import { isValid } from 'date-fns';

export default function MissionDetailPage() {
    const params = useParams();
    const router = useRouter();
    const { user, isUserLoading } = useUser();
    const { isAdmin, isLoading: isAdminLoading } = useAdmin();
    const firestore = useFirestore();
    
    const [invoiceData, setInvoiceData] = useState<any>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const type = params.type as string;
    const id = params.id as string;

    const safeDate = (val: any): Date => {
        if (!val) return new Date();
        let d: Date;
        if (typeof val.toDate === 'function') d = val.toDate();
        else if (typeof val === 'object' && 'seconds' in val) d = new Date(val.seconds * 1000);
        else d = new Date(val);
        return isValid(d) ? d : new Date();
    };

    useEffect(() => {
        if (!user || !firestore || !id || !type || isAdminLoading) return;

        const fetchData = async () => {
            setIsLoading(true);
            try {
                // Support Protocol: Bypasses Invoice System and redirects to Chat Node
                if (type === 'support') {
                    router.replace(`/profile/support/${id}`);
                    return;
                }

                let data: any = null;
                let normalizedType: InvoiceData['type'] = 'Ride';
                let collectionName = '';

                if (type === 'ride') {
                    collectionName = 'rides';
                    normalizedType = 'Ride';
                } else if (type === 'parcel') {
                    collectionName = 'parcels';
                    normalizedType = 'Parcel';
                } else if (type === 'bus') {
                    collectionName = 'bus';
                    normalizedType = 'Bus';
                } else if (type === 'food') {
                    collectionName = 'food_orders';
                    normalizedType = 'Food';
                } else if (type === 'flight') {
                    collectionName = 'flights';
                    normalizedType = 'Ride';
                } else if (type === 'hotel') {
                    collectionName = 'hotel_bookings';
                    normalizedType = 'Ride';
                } else if (type === 'nanny') {
                    collectionName = 'nanny_jobs';
                    normalizedType = 'Transaction';
                } else if (type === 'handyman') {
                    collectionName = 'handyman_jobs';
                    normalizedType = 'Transaction';
                }

                if (!collectionName) throw new Error("Invalid vertical identifier.");

                const missionSnap = await getDoc(doc(firestore, collectionName, id));
                if (!missionSnap.exists()) throw new Error("Mission record not found in ecosystem cluster.");
                data = missionSnap.data();

                // --- STATE AUDIT & REDIRECTION PROTOCOL ---
                const status = (data.status || 'pending').toLowerCase();
                const isFinalized = ['completed', 'delivered', 'used', 'resolved', 'closed', 'cancelled'].includes(status);

                if (!isFinalized && !isAdmin) {
                    // Redirect to active mission terminal based on vertical
                    if (type === 'food') {
                        router.replace(`/food/track/${id}`);
                        return;
                    } else if (type === 'ride') {
                        router.replace(`/ride/${id}`);
                        return;
                    } else if (type === 'parcel') {
                        router.replace(`/track/${id}`);
                        return;
                    }
                }

                // --- ENHANCED BUS DATA SYNC (Fetch Agency Logo) ---
                if (type === 'bus' && data.tripId) {
                    const tripSnap = await getDoc(doc(firestore, 'trips', data.tripId));
                    if (tripSnap.exists()) {
                        const tripData = tripSnap.data();
                        if (tripData.agencyId) {
                            const agencySnap = await getDoc(doc(firestore, 'agencies', tripData.agencyId));
                            if (agencySnap.exists()) {
                                data.agencyLogo = agencySnap.data().logoUrl;
                                data.agencyName = agencySnap.data().name;
                            }
                        }
                    }
                }

                const items: InvoiceItem[] = [];
                const total = data.totalAmount || data.fare || data.price || data.totalCost || data.estimatedCost || 0;
                const tax = data.taxAmount || 0;
                const fees = data.deliveryFee || data.fees || 0;
                const netAmount = total - tax - fees;

                if (data.items && Array.isArray(data.items)) {
                    data.items.forEach((i: any) => items.push({ 
                        description: i.name || 'Service Asset', 
                        quantity: i.quantity || 1, 
                        price: i.price || (netAmount / (data.items.length || 1)) 
                    }));
                } else {
                    items.push({ 
                        description: data.details || data.subject || data.serviceType || data.category || `${normalizedType} Mission execution`, 
                        quantity: 1, 
                        price: netAmount 
                    });
                }
                
                setInvoiceData({
                    ...data,
                    id: data.id || id,
                    date: safeDate(data.createdAt || data.orderDate || data.transactionDate || data.departureDate || data.scheduledAt || data.completedAt),
                    status: data.status || 'Verified',
                    type: normalizedType,
                    customer: {
                        name: data.customerName || (user.displayName || 'Horizon User'),
                        email: data.userEmail || user.email || '',
                        address: data.pickupLocation || data.pickupAddress || data.deliveryAddress || data.address || 'Verified Corridor'
                    },
                    provider: {
                        name: data.agencyName || (data.vendorId ? 'Eatz Partner' : (data.driverId ? 'Mobility Pilot' : (data.nannyId ? 'LyftCare Pro' : 'Eatalyft Ecosystem'))),
                        details: data.trackingId ? `Tracking ID: ${data.trackingId}` : (data.rideClass || 'Standard Service Tier')
                    },
                    logoUrl: data.agencyLogo || null,
                    items,
                    subtotal: netAmount,
                    tax: tax,
                    fees: fees, 
                    total: total,
                    taxRate: data.taxRate || undefined,
                    notes: data.message || `Securely processed via Cluster Node-AM-04. GPS Tracking verified.`
                });

            } catch (err: any) {
                console.error("Mission data fetch failed:", err);
                setError(err.message);
            } finally {
                setIsLoading(false);
            }
        };

        fetchData();
    }, [user, firestore, id, type, isAdmin, isAdminLoading, router]);

    if (isUserLoading || isLoading || isAdminLoading) return <LoadingSpinner />;
    
    if (error || !invoiceData) {
        return (
            <div className="flex flex-col items-center justify-center min-h-screen p-8 text-center bg-background">
                <div className="size-20 rounded-[2.5rem] bg-secondary flex items-center justify-center mb-6">
                    <History className="text-muted-foreground size-10" />
                </div>
                <h2 className="text-2xl font-black uppercase tracking-tighter text-foreground">Record Not Found</h2>
                <p className="text-muted-foreground mt-2 max-w-xs font-medium">The requested mission intelligence could not be retrieved from the cluster.</p>
                <button onClick={() => router.back()} className="mt-8 rounded-xl h-12 px-8 font-black uppercase tracking-widest text-[10px] bg-primary text-white shadow-lg">
                    Return to Hub
                </button>
            </div>
        );
    }

    if (type === 'bus') {
        return <BusTicketView data={invoiceData} onBack={() => router.back()} />;
    }

    return <InvoiceView data={invoiceData} />;
}
