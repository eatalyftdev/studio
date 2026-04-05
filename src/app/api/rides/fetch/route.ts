import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { verifyToken } from '@/lib/api-auth';

/**
 * @fileOverview Privileged Rides Manifest Fetch Node.
 * Uses the Firebase Admin SDK to retrieve pilot-specific mission history.
 * Synchronized with the EataSync high-fidelity data taxonomy.
 */

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const authResult = await verifyToken(request);
  if ('error' in authResult) return authResult.error;

  try {
    const { searchParams } = new URL(request.url);
    const driverId = searchParams.get('driverId');

    if (!driverId) {
      return NextResponse.json({ error: 'MISSING_DRIVER_ID', message: 'driverId is required.' }, { status: 400 });
    }

    const db = getDb();

    // High-fidelity query: Filter by pilot and sort by temporal order
    const ridesSnap = await db.collection('rides')
        .where('driverId', '==', driverId)
        .orderBy('createdAt', 'desc')
        .limit(100)
        .get();

    const rides = ridesSnap.docs.map(doc => {
        const data = doc.data();
        return {
            id: doc.id,
            ...data,
            // Normalize timestamps for JSON serialization
            createdAt: data.createdAt?.toDate?.() || new Date(data.createdAt?._seconds * 1000) || new Date(),
            updatedAt: data.updatedAt?.toDate?.() || new Date(data.updatedAt?._seconds * 1000) || new Date(),
        };
    });

    return NextResponse.json({ 
        success: true, 
        count: rides.length,
        rides 
    });

  } catch {
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred. Please try again.' }, { status: 500 });
  }
}
