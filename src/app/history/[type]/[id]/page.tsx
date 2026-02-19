'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useUser, useFirestore } from '@/firebase';
import { doc, getDoc, collectionGroup, query, where, getDocs } from 'firebase/firestore';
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
    
    const [invoiceData, setInvoiceData] = useState<any | null>(null);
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

                if (type === 'ride') {
                    const rideSnap = await getDoc(doc(firestore, 'rides', id));
                    if (rideSnap.exists()) data = rideSnap.data();
                    normalizedType = 'Ride';
                } else if (type === 'parcel') {
                    const parcelSnap = await getDoc(doc(firestore, 'parcels', id));
                    if (parcelSnap.exists()) data = parcelSnap.data();
                    normalizedType = 'Parcel';
                } else if (type === 'bus') {
                    const busSnap = await getDoc(doc(firestore, 'bus', id));
                    if (busSnap.exists()) {
                        data = { id: busSnap.id, ...busSnap.data() };
                        if (data.tripId) {
                            const tripSnap = await getDoc(doc(firestore, 'trips', data.tripId));
                            if (tripSnap.exists()) {
                                const tripData = tripSnap.data();
                                if (tripData.status === 'completed' || tripData.status === 'cancelled') {
                                    data.status = tripData.status;
                                }
                            }
                        }
                    }
                    normalizedType = 'Bus';
                } else if (type === 'food') {
                    const foodSnap = await getDoc(doc(firestore, 'food_orders', id));
                    if (foodSnap.exists()) {
                        data = foodSnap.data();
                    } else {
                        // Fallback query for collection group if needed
                        const q = query(collectionGroup(firestore, 'food_orders'), where('id', '==', id));
                        const qSnap = await getDocs(q);
                        if (!qSnap.empty) data = qSnap.docs[0].data();
                    }
                    normalizedType = 'Food';
                } else if (type === 'nanny') {
                    const jobSnap = await getDoc(doc(firestore, 'nanny_jobs', id));
                    if (jobSnap.exists()) data = jobSnap.data();
                    normalizedType = 'Nanny' as any;
                } else if (type === 'handyman') {
                    const jobSnap = await getDoc(doc(firestore, 'handyman_jobs', id));
                    if (jobSnap.exists()) data = jobSnap.data();
                    normalizedType = 'Handyman' as any;
                } else if (type === 'transaction') {
                    const q = query(collectionGroup(firestore, 'transactions'), where('id', '==', id));
                    const txSnap = await getDocs(q);
                    if (!txSnap.empty) data = txSnap.docs[0].data();
                    normalizedType = 'Transaction';
                }

                if (!data) throw new Error("Mission record not found in ecosystem cluster.");

                // --- STATE AUDIT PROTOCOL ---
                const status = (data.status || '').toLowerCase();
                const terminalStates = ['completed', 'delivered', 'used', 'paid', 'resolved', 'cancelled', 'failed', 'expired'];
                const isActive = !terminalStates.includes(status);

                if (isActive && !isAdmin) {
                    if (type === 'parcel') {
                        router.replace(`/parcel/${id}`);
                        return;
                    }
                    if (type === 'ride') {
                        router.replace(`/ride/${id}`);
                        return;
                    }
                    if (type === 'food') {
                        router.replace(`/food/track/${id}`);
                        return;
                    }
                }

                // SECURITY CHECK UPDATE: Allow Vendor, Agent, and Agency access to manifests
                const isCustomer = data.userId === user.uid;
                const isVendor = data.vendorId === user.uid;
                const isAgent = data.agentId === user.uid || data.driverId === user.uid;
                const isAgency = data.agencyId === user.uid;
                const isNanny = data.nannyId === user.uid;
                const isHandyman = data.handymanId === user.uid;

                if (!isAdmin && !isCustomer && !isVendor && !isAgent && !isAgency && !isNanny && !isHandyman) {
                    throw new Error("Security Violation: Access denied to this mission ledger.");
                }

                const items: InvoiceItem[] = [];
                const total = data.fare || data.price || data.amount || data.totalAmount || data.totalCost || data.estimatedCost || 0;
                const tax = data.taxAmount || 0;
                const netAmount = total - tax;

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
                    date: safeDate(data.createdAt || data.orderDate || data.transactionDate || data.departureDate || data.scheduledAt),
                    status: data.status || 'Verified',
                    type: normalizedType,
                    customer: {
                        name: data.customerName || (user.displayName || 'Horizon User'),
                        email: data.userEmail || user.email || '',
                        address: data.pickupLocation || data.pickupAddress || data.deliveryAddress || data.address || 'Verified Corridor'
                    },
                    provider: {
                        name: data.vendorId ? 'Eatz Partner' : (data.driverId ? 'Mobility Pilot' : (data.nannyId ? 'LyftCare Pro' : 'Eatalyft Ecosystem')),
                        details: data.trackingId ? `Tracking ID: ${data.trackingId}` : (data.rideClass || 'Standard Service Tier')
                    },
                    items,
                    subtotal: netAmount,
                    tax: tax,
                    fees: 0, 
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
