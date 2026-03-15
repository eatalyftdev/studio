import type { Firestore, Transaction, QuerySnapshot } from 'firebase-admin/firestore';

/**
 * Syncs all driver_requests for a given ride to match the new ride status.
 * IMPORTANT: `requestsSnap` must be fetched via tx.get() BEFORE any writes
 * in the same transaction (Firestore read-before-write rule).
 *
 * The accepted driver's request gets the exact ride status; all others become 'expired'.
 */
export function syncDriverRequestsWrite(
    tx: Transaction,
    requestsSnap: QuerySnapshot,
    newStatus: string,
    acceptedDriverId?: string
): void {
    for (const reqDoc of requestsSnap.docs) {
        const isAccepted = reqDoc.data().driverId === acceptedDriverId;
        tx.update(reqDoc.ref, {
            status: isAccepted ? newStatus : 'expired',
            updatedAt: new Date(),
        });
    }
}

/**
 * Fetch driver_requests inside a transaction (must be called before any writes).
 */
export async function fetchDriverRequestsInTx(
    db: Firestore,
    tx: Transaction,
    rideId: string
): Promise<QuerySnapshot> {
    return tx.get(db.collection('driver_requests').where('rideId', '==', rideId)) as Promise<QuerySnapshot>;
}

/**
 * Convenience function for routes that don't use a full runTransaction
 * (e.g. arrived, start — simple single-doc updates).
 */
export async function syncDriverRequestsOutside(
    db: Firestore,
    rideId: string,
    newStatus: string,
    acceptedDriverId?: string
): Promise<void> {
    const requestsSnap = await db
        .collection('driver_requests')
        .where('rideId', '==', rideId)
        .get();

    if (requestsSnap.empty) return;

    const batch = db.batch();
    for (const reqDoc of requestsSnap.docs) {
        const isAccepted = reqDoc.data().driverId === acceptedDriverId;
        batch.update(reqDoc.ref, {
            status: isAccepted ? newStatus : 'expired',
            updatedAt: new Date(),
        });
    }
    await batch.commit();
}
