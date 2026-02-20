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
    
    const [invoiceData, setInvoiceData] = setInvoiceDataState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const type = params.type as string;
    const id = params.id as string;

    function setInvoiceDataState(initial: any): [any, React.Dispatch<React.SetStateAction<any>>] {
        return useState(initial);
    }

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
                    }
                    normalizedType = 'Bus';
                } else if (type === 'food') {
                    const foodSnap = await getDoc(doc(firestore, 'food_orders', id));
                    if (foodSnap.exists()) data = foodSnap.data();
                    normalizedType = 'Food';
                } else if (type === 'flight') {
                    const flightSnap = await getDoc(doc(firestore, 'flights', id));
                    if (flightSnap.exists()) data = flightSnap.data();
                    normalizedType = 'Ride'; // Reuse ride layout for generic flight manifest
                } else if (type === 'hotel') {
                    const hotelSnap = await getDoc(doc(firestore, 'hotel_bookings', id));
                    if (hotelSnap.exists()) data = hotelSnap.data();
                    normalizedType = 'Ride'; // Reuse ride layout
                }

                if (!data) throw new Error("Mission record not found in ecosystem cluster.");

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
