'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useUser, useFirestore } from '@/firebase';
import { doc, getDoc, collectionGroup, query, where, getDocs } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import InvoiceView, { type InvoiceData, type InvoiceItem } from '@/components/invoice-view';
import { Button } from '@/components/ui/button';
import { History } from 'lucide-react';
import { useAdmin } from '@/hooks/use-admin';

export default function MissionDetailPage() {
    const params = useParams();
    const router = useRouter();
    const { user, isUserLoading } = useUser();
    const { isAdmin, isLoading: isAdminLoading } = useAdmin();
    const firestore = useFirestore();
    
    const [invoiceData, setInvoiceData] = useState<InvoiceData | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const type = params.type as string;
    const id = params.id as string;

    useEffect(() => {
        if (!user || !firestore || !id || !type || isAdminLoading) return;

        const fetchData = async () => {
            setIsLoading(true);
            try {
                let data: any = null;
                let normalizedType: InvoiceData['type'] = 'Ride';

                // Unified Fetching Logic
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
                    if (busSnap.exists()) data = busSnap.data();
                    normalizedType = 'Bus';
                } else if (type === 'food') {
                    const q = query(collectionGroup(firestore, 'food_orders'), where('id', '==', id));
                    const foodSnap = await getDocs(q);
                    if (!foodSnap.empty) data = foodSnap.docs[0].data();
                    normalizedType = 'Food';
                } else if (type === 'support') {
                    const supportSnap = await getDoc(doc(firestore, 'support_tickets', id));
                    if (supportSnap.exists()) data = supportSnap.data();
                    normalizedType = 'Support';
                } else if (type === 'transaction') {
                    const txSnap = await getDoc(doc(firestore, 'users', user.uid, 'transactions', id));
                    if (txSnap.exists()) {
                        data = txSnap.data();
                    } else if (isAdmin) {
                        const q = query(collectionGroup(firestore, 'transactions'), where('id', '==', id));
                        const groupSnap = await getDocs(q);
                        if (!groupSnap.empty) data = groupSnap.docs[0].data();
                    }
                    normalizedType = 'Transaction';
                }

                if (!data) throw new Error("Mission record not found in the cluster.");

                // Security Check: Only owners or admins can view
                if (!isAdmin && data.userId && data.userId !== user.uid) {
                    throw new Error("Access denied to this mission ledger.");
                }

                // Enrichment: Fetch profile if missing
                if (data.userId && (!data.customerName || !data.userEmail)) {
                    const userSnap = await getDoc(doc(firestore, 'users', data.userId));
                    if (userSnap.exists()) {
                        const u = userSnap.data();
                        data.customerName = `${u.firstName} ${u.lastName}`;
                        data.userEmail = u.email;
                    }
                }

                // Normalize Items
                const items: InvoiceItem[] = [];
                if (data.items && Array.isArray(data.items)) {
                    data.items.forEach((i: any) => items.push({ 
                        description: i.name || 'Service Item', 
                        quantity: i.quantity || 1, 
                        price: i.price || (data.totalAmount / (data.items.length || 1)) 
                    }));
                } else {
                    items.push({ 
                        description: data.details || data.subject || `${normalizedType} Mission execution`, 
                        quantity: 1, 
                        price: data.fare || data.price || data.amount || data.totalAmount || 0 
                    });
                }

                const total = data.fare || data.price || data.amount || data.totalAmount || 0;
                
                // Robust Date Parsing
                const safeDate = (val: any): Date => {
                    if (!val) return new Date();
                    let d: Date;
                    if (typeof val.toDate === 'function') d = val.toDate();
                    else if (typeof val === 'object' && 'seconds' in val) d = new Date(val.seconds * 1000);
                    else d = new Date(val);
                    return isNaN(d.getTime()) ? new Date() : d;
                };

                setInvoiceData({
                    id: data.id || id,
                    date: safeDate(data.createdAt || data.orderDate || data.transactionDate || data.departureDate),
                    status: data.status || 'Verified',
                    type: normalizedType,
                    customer: {
                        name: data.customerName || 'Eatalyft User',
                        email: data.userEmail || '',
                        address: data.pickupLocation || data.pickupAddress || data.deliveryAddress || 'Verified Node'
                    },
                    provider: {
                        name: data.vendorId ? 'Eatz Partner' : (data.driverId ? 'Mobility Pilot' : 'Eatalyft Ecosystem'),
                        details: data.trackingId ? `Tracking ID: ${data.trackingId}` : (data.rideClass || 'Standard Service Tier')
                    },
                    items,
                    subtotal: total * 0.9,
                    tax: total * 0.05,
                    fees: total * 0.05,
                    total: total,
                    notes: data.message || `Securely processed via Node-AM-04. GPS Tracking enabled.`
                });

            } catch (err: any) {
                console.error("Fetch failed:", err);
                setError(err.message);
            } finally {
                setIsLoading(false);
            }
        };

        fetchData();
    }, [user, firestore, id, type, isAdmin, isAdminLoading]);

    if (isUserLoading || isLoading || isAdminLoading) return <LoadingSpinner />;
    
    if (error || !invoiceData) {
        return (
            <div className="flex flex-col items-center justify-center min-h-screen p-8 text-center bg-background">
                <div className="size-20 rounded-[2.5rem] bg-secondary flex items-center justify-center mb-6">
                    <History className="text-muted-foreground size-10" />
                </div>
                <h2 className="text-2xl font-black uppercase tracking-tighter text-foreground">Record Not Found</h2>
                <p className="text-muted-foreground mt-2 max-w-xs font-medium">The requested mission intelligence could not be retrieved from the ledger.</p>
                <Button onClick={() => router.back()} className="mt-8 rounded-xl h-12 px-8 font-black uppercase tracking-widest text-[10px] shadow-lg">
                    Return to Hub
                </Button>
            </div>
        );
    }

    return <InvoiceView data={invoiceData} />;
}
