'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useUser, useFirestore } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import InvoiceView, { type InvoiceData, type InvoiceItem } from '@/components/invoice-view';
import BusTicketView from '@/components/bus-ticket-view';
import { History } from 'lucide-react';
import { useAdmin } from '@/hooks/use-admin';
import { isValid } from 'date-fns';

/**
 * Universal Mission / Transaction Detail Page.
 * Supports: ride, food, parcel, bus, hotel, flight, handyman, nanny, delivery, transaction
 */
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
    const id   = params.id   as string;

    const safeDate = (val: any): Date => {
        if (!val) return new Date();
        let d: Date;
        if (typeof val.toDate === 'function') d = val.toDate();
        else if (typeof val === 'object' && 'seconds' in val) d = new Date(val.seconds * 1000);
        else d = new Date(val);
        return isValid(d) ? d : new Date();
    };

    useEffect(() => {
        if (!firestore || !id || !type || isAdminLoading) return;
        // Allow admin access without requiring user login, but require user for non-admin
        if (!user && !isAdmin) return;

        const fetchData = async () => {
            setIsLoading(true);
            try {
                // ── Support → redirect to chat ─────────────────────────────────
                if (type === 'support') {
                    router.replace(`/profile/support/${id}`);
                    return;
                }

                // ── Map type → collection & invoice label ──────────────────────
                const TYPE_MAP: Record<string, { col: string; label: InvoiceData['type'] }> = {
                    ride:        { col: 'rides',          label: 'Ride'        },
                    parcel:      { col: 'parcels',         label: 'Parcel'      },
                    delivery:    { col: 'parcels',         label: 'Parcel'      },
                    bus:         { col: 'bus',             label: 'Bus'         },
                    food:        { col: 'food_orders',     label: 'Food'        },
                    order:       { col: 'food_orders',     label: 'Food'        },
                    flight:      { col: 'flights',         label: 'Ride'        },
                    hotel:       { col: 'hotel_bookings',  label: 'Ride'        },
                    handyman:    { col: 'handyman_jobs',   label: 'Ride'        },
                    nanny:       { col: 'nanny_jobs',      label: 'Ride'        },
                    transaction: { col: 'transactions',    label: 'Transaction' },
                    payment:     { col: 'transactions',    label: 'Transaction' },
                    payments:    { col: 'transactions',    label: 'Transaction' },
                    wallet:      { col: 'transactions',    label: 'Transaction' },
                    payout:      { col: 'payout_requests', label: 'Transaction' },
                    payouts:     { col: 'payout_requests', label: 'Transaction' },
                };

                const mapping = TYPE_MAP[type];
                if (!mapping) throw new Error(`Unknown mission type: ${type}`);

                const { col: collectionName, label: normalizedType } = mapping;

                const snap = await getDoc(doc(firestore, collectionName, id));
                if (!snap.exists()) throw new Error('Mission record not found in ecosystem cluster.');
                const data = snap.data()!;

                // ── Active mission redirect (non-finalized) ────────────────────
                const status = (data.status || 'pending').toLowerCase();
                const isFinalized = ['completed', 'delivered', 'used', 'resolved', 'closed', 'cancelled', 'paid', 'success'].includes(status);

                if (!isFinalized && !isAdmin) {
                    const redirects: Record<string, string> = {
                        food:     `/food/track/${id}`,
                        order:    `/food/track/${id}`,
                        ride:     `/ride/${id}`,
                        parcel:   `/track/${id}`,
                        delivery: `/track/${id}`,
                    };
                    const dest = redirects[type];
                    if (dest) { router.replace(dest); return; }
                }

                // ── Bus: enrich with trip + agency + station data ──────────────
                if (type === 'bus' && data.tripId) {
                    const tripSnap = await getDoc(doc(firestore, 'trips', data.tripId));
                    if (tripSnap.exists()) {
                        const trip = tripSnap.data();
                        // Station
                        data.stationId       = data.stationId       || trip.stationId       || '';
                        data.stationName     = data.stationName     || trip.stationName     || '';
                        data.stationLocation = data.stationLocation || trip.stationLocation || '';
                        // Route & bus details — fall back to trip if not stored on booking
                        data.from      = data.from      || trip.origin      || '';
                        data.to        = data.to        || trip.destination || '';
                        data.busNumber = data.busNumber || trip.busNumber   || '';
                        data.busClass  = data.busClass  || trip.busClass    || 'classic';
                        // Normalise seatNumber (singular) from seatNumbers[] array if needed
                        if (!data.seatNumber && Array.isArray(data.seatNumbers) && data.seatNumbers.length > 0) {
                            data.seatNumber = data.seatNumbers.join(', ');
                        }
                        // Use trip departure time as the primary date shown on the e-ticket
                        if (trip.departureAt) {
                            data.departureAt = trip.departureAt;
                        }
                        if (trip.agencyId) {
                            data.agencyId = trip.agencyId;
                            const agSnap = await getDoc(doc(firestore, 'agencies', trip.agencyId));
                            if (agSnap.exists()) {
                                data.agencyLogo = agSnap.data().logoUrl;
                                data.agencyName = agSnap.data().name;
                            }
                        }
                    }
                }

                // ── Handyman: enrich with pro profile ─────────────────────────
                if (type === 'handyman' && data.handymanId) {
                    const proSnap = await getDoc(doc(firestore, 'handymen', data.handymanId));
                    if (proSnap.exists()) {
                        const pro = proSnap.data();
                        data.providerName = `${pro.firstName || ''} ${pro.lastName || ''}`.trim() || 'FixHub Pro';
                        data.providerDetail = pro.specialty || 'Professional Tradesperson';
                    }
                }

                // ── Nanny: enrich with caregiver profile ───────────────────────
                if (type === 'nanny' && data.nannyId) {
                    const proSnap = await getDoc(doc(firestore, 'nannies', data.nannyId));
                    if (proSnap.exists()) {
                        const pro = proSnap.data();
                        data.providerName = `${pro.firstName || ''} ${pro.lastName || ''}`.trim() || 'LyftCare Pro';
                        data.providerDetail = pro.specialty || 'Certified Caregiver';
                    }
                }

                // ── Build invoice items ────────────────────────────────────────
                const items: InvoiceItem[] = [];
                const total     = data.fare || data.totalAmount || data.price || data.totalCost || data.estimatedCost || data.amount || 0;
                const tax       = data.taxAmount || 0;
                const fees      = data.deliveryFee || data.fees || 0;
                const netAmount = total - tax - fees;

                if (data.items && Array.isArray(data.items)) {
                    data.items.forEach((i: any) => items.push({
                        description: i.name || i.description || 'Service Item',
                        quantity:    i.quantity || 1,
                        price:       i.price || (netAmount / (data.items.length || 1)),
                    }));
                } else {
                    const desc =
                        type === 'handyman'    ? `${data.category || 'Home Service'} — ${data.address || 'On-site'}` :
                        type === 'nanny'       ? `${data.serviceType || 'Childcare'} — ${data.address || 'On-site'}` :
                        type === 'transaction' ? `${data.type || 'Transaction'} — ${data.details || data.description || ''}` :
                        data.details || data.subject || data.serviceType || data.category || `${normalizedType} Mission`;
                    items.push({ description: desc, quantity: 1, price: netAmount });
                }

                // ── Resolve customer name ──────────────────────────────────────
                let customerName = data.customerName || data.userName || user?.displayName || 'Ecosystem User';
                if (data.userId && data.userId !== user?.uid) {
                    try {
                        const uSnap = await getDoc(doc(firestore, 'users', data.userId));
                        if (uSnap.exists()) {
                            const u = uSnap.data();
                            customerName = `${u.firstName || ''} ${u.lastName || ''}`.trim() || customerName;
                        }
                    } catch { /* non-fatal */ }
                }

                // ── Provider label ─────────────────────────────────────────────
                const providerName =
                    data.providerName ||
                    data.agencyName ||
                    (data.vendorId    ? 'Eatz Vendor Partner'  : '') ||
                    (data.driverId    ? 'Lyft Mobility Pilot'  : '') ||
                    (data.handymanId  ? 'FixHub Professional'  : '') ||
                    (data.nannyId     ? 'LyftCare Caregiver'   : '') ||
                    'EataLyft Ecosystem';

                const providerDetail =
                    data.providerDetail ||
                    (data.trackingId ? `Tracking: ${data.trackingId}` : '') ||
                    data.rideClass || data.category || 'Standard Service Tier';

                setInvoiceData({
                    ...data,
                    id:              data.id || id,
                    date:            safeDate(type === 'bus'
                        ? (data.departureAt || data.createdAt)
                        : (data.createdAt || data.orderDate || data.transactionDate || data.scheduledAt || data.departureDate || data.completedAt)),
                    status:          data.status || 'Verified',
                    type:            normalizedType,
                    customer: {
                        name:    customerName,
                        email:   data.userEmail || user?.email || '',
                        phone:   data.userPhone || '',
                        address: data.pickupLocation || data.pickupAddress || data.deliveryAddress || data.address || 'Ecosystem Corridor',
                    },
                    provider:        { name: providerName, details: providerDetail },
                    logoUrl:         data.agencyLogo || null,
                    agencyId:        data.agencyId || '',
                    stationId:       data.stationId || '',
                    stationName:     data.stationName || '',
                    stationLocation: data.stationLocation || '',
                    tripId:          data.tripId || '',
                    paymentStatus:   data.paymentStatus || '',
                    items,
                    subtotal: netAmount,
                    tax,
                    fees,
                    total,
                    taxRate: data.taxRate,
                    notes:   data.message || data.notes || 'Processed via EataLyft Horizon. All transactions are encrypted and audited.',
                });
            } catch (err: any) {
                console.error('[MissionDetail]', err);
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
                <p className="text-muted-foreground mt-2 max-w-xs font-medium leading-relaxed">
                    {error || 'Mission intelligence could not be retrieved from the cluster.'}
                </p>
                <button
                    onClick={() => router.back()}
                    className="mt-8 rounded-xl h-12 px-8 font-black uppercase tracking-widest text-[10px] bg-primary text-white shadow-lg"
                >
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
